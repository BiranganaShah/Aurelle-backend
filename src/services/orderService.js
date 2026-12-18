const ServerError = require("../utils/serverError");
const mongoose = require("mongoose");
const Order = require("../models/orderModal");
const Cart = require("../models/cartModal");
const Product = require("../models/productModal");
const paymentService = require("./paymentService");
const { sendOrderEmail } = require("./emailService");
const { COUNTRY_BY_CODE } = require("../constants/countries");
const { getShippingCharge, getDeliveryDays } = require("../config/shipping");
const { checkPostalCode } = require("../helpers/postalCode");
const Coupon = require("../models/couponModal");
const couponService = require("./couponService");

const round2 = (value) => Math.round(value * 100) / 100;

const CUSTOMER_CANCEL_STATUSES = ["PLACED", "CONFIRMED"];
const ADMIN_CANCEL_STATUSES = [
    "PLACED",
    "CONFIRMED",
    "PROCESSING",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
];

// an order can only move forward in this order
const STATUS_FLOW = [
    "PLACED",
    "CONFIRMED",
    "PROCESSING",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
];

class OrderService {
    // ---------------------------------------------------------------
    // CREATE ORDER
    // Stock is NOT reduced here. It is reduced only after the payment is done
    // (see markOrderPaid), so an unpaid order never blocks the stock.
    // ---------------------------------------------------------------
    async createOrder(userId, orderData) {
        const { shipping_address, payment_method, coupon_code } = orderData;

        if (
            !shipping_address?.full_name?.trim() ||
            !shipping_address?.phone?.trim() ||
            !shipping_address?.email?.trim() ||
            !shipping_address?.address?.trim() ||
            !shipping_address?.city?.trim()
        ) {
            throw new Error("Please provide complete shipping details.");
        }

        const countryCode = String(shipping_address.country || "").trim().toUpperCase();
        const countryName = COUNTRY_BY_CODE[countryCode];

        if (!countryName) {
            throw new Error("Please select a valid country.");
        }

        // postal code must be real for the chosen country (not needed where none exists)
        const postalError = checkPostalCode(countryCode, shipping_address.postal_code, countryName);

        if (postalError) {
            throw new Error(postalError);
        }

        // only online payment is supported 
        if (payment_method && payment_method !== "ONLINE") {
            throw new Error("Only online payment is available.");
        }

        const cart = await Cart.findOne({ user_id: userId }).populate("items.product_id");

        if (!cart || cart.items.length === 0) {
            throw new Error("Your shopping cart is empty.");
        }

        let subtotal = 0;
        const orderItems = [];

        for (const cartItem of cart.items) {
            const product = cartItem.product_id;

            if (!product || !product.is_active) {
                throw new Error("One or more products are unavailable.");
            }

            const hasVariants = product.variants && product.variants.length > 0;

            const variant = hasVariants
                ? product.variants.id(cartItem.variant_id)
                : null;

            if (hasVariants && !variant) {
                throw new Error(`Please select a valid variant for ${product.name}.`);
            }

            const availableStock = variant
                ? variant.stock_quantity
                : product.stock_quantity;

            // quick check only, the stock is reduced after payment
            if (cartItem.quantity > availableStock) {
                throw new Error(`Insufficient stock for ${product.name}.`);
            }

            const price = product.discount_price ?? product.price;

            subtotal += price * cartItem.quantity;

            orderItems.push({
                product_id: product._id,
                variant_id: variant ? variant._id : null,
                product_name: product.name,
                product_image: product.images?.[0]?.url || "",
                color: variant ? variant.color_name : null,
                size: variant ? variant.size : "One Size",
                price,
                quantity: cartItem.quantity,
            });
        }

        subtotal = round2(subtotal);

        const shipping_charge = getShippingCharge(countryCode);

        let total_amount = round2(subtotal + shipping_charge);
        let discount_amount = 0;
        let appliedCode = null;

        const estimated_delivery_date = new Date();
        estimated_delivery_date.setDate(
            estimated_delivery_date.getDate() + getDeliveryDays(countryCode)
        );

        // a new checkout replaces the customer's older unpaid checkout
        const oldUnpaid = await Order.find({
            user_id: userId,
            payment_method: "ONLINE",
            payment_status: "PENDING",
            order_status: "PLACED",
        });

        for (const old of oldUnpaid) {
            if (old.stripe_session_id) {
                await paymentService.expireSession(old.stripe_session_id);
            }

            await this.cancelUnpaidOrder(
                old._id,
                "Replaced by a new checkout.",
                null,
                { silent: true }
            );
        }

        // coupon is checked after the old unpaid checkout is cancelled
        if (coupon_code) {
            const result = await couponService.evaluate(coupon_code, userId, subtotal, orderItems);
            discount_amount = result.discount;
            appliedCode = result.code;
            total_amount = round2(subtotal - discount_amount + shipping_charge);
        }

        const order = await Order.create({
            user_id: userId,
            items: orderItems,
            shipping_address: {
                full_name: shipping_address.full_name,
                phone: shipping_address.phone,
                email: shipping_address.email,
                address: shipping_address.address,
                city: shipping_address.city,
                postal_code: String(shipping_address.postal_code || "").trim(),
                country: countryName,
                country_code: countryCode,
            },
            subtotal,
            shipping_charge,
            total_amount,
            discount_amount,
            coupon_code: appliedCode,
            payment_method: "ONLINE",
            payment_status: "PENDING",
            order_status: "PLACED",
            currency: "USD",
            estimated_delivery_date,
            status_history: [
                {
                    status: "PLACED",
                    note: "Your order has been placed. Waiting for payment.",
                    updated_at: new Date(),
                },
            ],
        });

        // Open the Stripe payment page
        try {
            const checkoutSession = await paymentService.createCheckoutSession(order);

            await Order.updateOne(
                { _id: order._id },
                { $set: { stripe_session_id: checkoutSession.id } }
            );
            order.stripe_session_id = checkoutSession.id;

            return { order, checkout_url: checkoutSession.url };
        } catch (error) {
            console.error("Stripe session failed:", error.message);

            await this.cancelUnpaidOrder(
                order._id,
                "Payment could not be started.",
                null,
                { silent: true }
            );

            throw new Error("We could not start the payment. Please try again.");
        }
    }

    async getMyOrders(userId) {
        const orders = await Order.find({ user_id: userId }).sort({ createdAt: -1 });

        // Unpaid orders: ask Stripe what happened
        const unpaid = orders.filter(
            (order) =>
                order.payment_status === "PENDING" &&
                order.order_status === "PLACED" &&
                order.stripe_session_id
        );

        if (unpaid.length === 0) {
            return orders;
        }

        await Promise.all(
            unpaid.map((order) =>
                this.syncPendingOrder(order).catch((error) =>
                    console.error("Order sync failed:", error.message)
                )
            )
        );

        return await Order.find({ user_id: userId }).sort({ createdAt: -1 });
    }

    // Check an unpaid order with Stripe: paid -> mark paid, expired -> cancel
    async syncPendingOrder(order) {
        const checkoutSession = await paymentService.getSession(order.stripe_session_id);

        if (checkoutSession.payment_status === "paid") {
            await this.markOrderPaid(order._id, checkoutSession.payment_intent);
        } else if (checkoutSession.status === "expired") {
            await this.cancelUnpaidOrder(
                order._id,
                "Payment was not completed in time.",
                checkoutSession.id
            );
        }
    }

    async getOrderById(orderId, userId) {
        return await Order.findOne({ _id: orderId, user_id: userId });
    }

    // ---------------------------------------------------------------
    // PAYMENT
    // ---------------------------------------------------------------

    // Customer clicked "Pay now" for an unpaid order
    async payOrder(orderId, userId) {
        const order = await Order.findOne({ _id: orderId, user_id: userId });

        if (
            !order ||
            order.payment_status !== "PENDING" ||
            order.order_status !== "PLACED" ||
            !order.stripe_session_id
        ) {
            throw new Error("This order cannot be paid.");
        }

        const checkoutSession = await paymentService.getSession(order.stripe_session_id);

        if (checkoutSession.status !== "open" || !checkoutSession.url) {
            throw new Error("The payment time for this order has ended.");
        }

        return { order, checkout_url: checkoutSession.url };
    }

    // The customer comes back from Stripe: confirm the payment with Stripe itself
    // (the payment is confirmed with Stripe directly)
    async verifyPayment(orderId, userId, sessionId) {
        const order = await Order.findOne({ _id: orderId, user_id: userId });

        if (!order) {
            throw new Error("Order not found.");
        }

        if (order.payment_status === "PENDING" && order.stripe_session_id) {
            // the session id from the url must be the one saved on this order
            if (sessionId && sessionId !== order.stripe_session_id) {
                throw new Error("Invalid payment session.");
            }

            const checkoutSession = await paymentService.getSession(order.stripe_session_id);

            if (checkoutSession.payment_status === "paid") {
                await this.markOrderPaid(order._id, checkoutSession.payment_intent);
            }
        }

        return await Order.findOne({ _id: orderId, user_id: userId });
    }

    // Payment received: mark the order paid AND reduce the stock (both together).
    // If somebody else bought the last piece meanwhile, the customer is refunded.
    async markOrderPaid(orderId, paymentIntentId) {
        const intentId = typeof paymentIntentId === "string" ? paymentIntentId : null;
        const session = await mongoose.startSession();
        let paidOrder = null;
        let soldOutProduct = null;

        try {
            await session.withTransaction(async () => {
                paidOrder = null;
                soldOutProduct = null;

                // only the first call can change PENDING -> PAID
                const order = await Order.findOneAndUpdate(
                    {
                        _id: orderId,
                        payment_status: "PENDING",
                        order_status: { $ne: "CANCELLED" },
                    },
                    {
                        $set: {
                            payment_status: "PAID",
                            paid_at: new Date(),
                            stripe_payment_intent_id: intentId,
                        },
                    },
                    { new: true, session }
                );

                if (!order) return;

                for (const item of order.items) {
                    const result = item.variant_id
                        ? await Product.updateOne(
                              {
                                  _id: item.product_id,
                                  variants: {
                                      $elemMatch: {
                                          _id: item.variant_id,
                                          stock_quantity: { $gte: item.quantity },
                                      },
                                  },
                              },
                              { $inc: { "variants.$.stock_quantity": -item.quantity } },
                              { session }
                          )
                        : await Product.updateOne(
                              {
                                  _id: item.product_id,
                                  stock_quantity: { $gte: item.quantity },
                              },
                              { $inc: { stock_quantity: -item.quantity } },
                              { session }
                          );

                    if (result.modifiedCount !== 1) {
                        soldOutProduct = item.product_name;
                        // undo everything in this transaction
                        throw new Error("OUT_OF_STOCK");
                    }
                }

                // the coupon is counted as used only after the payment is done
                if (order.coupon_code) {
                    await Coupon.updateOne(
                        { code: order.coupon_code },
                        { $inc: { used_count: 1 } },
                        { session }
                    );
                }

                // the bought products are removed from the customer's cart
                await Cart.updateOne(
                    { user_id: order.user_id },
                    {
                        $pull: {
                            items: {
                                product_id: { $in: order.items.map((item) => item.product_id) },
                            },
                        },
                    },
                    { session }
                );

                paidOrder = order;
            });
        } catch (error) {
            if (error.message !== "OUT_OF_STOCK" || !soldOutProduct) {
                throw error;
            }
        } finally {
            await session.endSession();
        }

        if (soldOutProduct) {
            return await this.refundSoldOutOrder(orderId, intentId, soldOutProduct);
        }

        // sent only once (only the first call reaches here with an order)
        if (paidOrder) {
            await sendOrderEmail(paidOrder, "PAID");
        }

        return paidOrder;
    }

    // Customer paid, but the product finished meanwhile: cancel and refund
    async refundSoldOutOrder(orderId, paymentIntentId, productName) {
        if (!paymentIntentId) {
            console.error("Sold out order without payment intent:", orderId);
            return null;
        }

        const refund = await paymentService.refundPayment(paymentIntentId, orderId);

        const order = await Order.findOneAndUpdate(
            { _id: orderId },
            {
                $set: {
                    order_status: "CANCELLED",
                    payment_status: "REFUNDED",
                    stripe_payment_intent_id: paymentIntentId,
                    stripe_refund_id: refund.id,
                },
                $push: {
                    status_history: {
                        status: "CANCELLED",
                        note: `${productName} just went out of stock. Your payment has been refunded.`,
                        updated_at: new Date(),
                    },
                },
            },
            { new: true }
        );

        if (order) {
            await sendOrderEmail(order, "CANCELLED", {
                refunded: true,
                reason: `Sorry, ${productName} just went out of stock before your order could be confirmed.`,
            });
        }

        return order;
    }

    // Order was not paid in time (or Stripe could not start). Nothing to give back:
    // stock is only reduced after payment.
    async cancelUnpaidOrder(orderId, note, sessionId = null, { silent = false } = {}) {
        const filter = {
            _id: orderId,
            payment_status: "PENDING",
            order_status: "PLACED",
        };

        // only the latest checkout session may cancel the order
        if (sessionId) filter.stripe_session_id = sessionId;

        const order = await Order.findOneAndUpdate(
            filter,
            {
                $set: { order_status: "CANCELLED", payment_status: "FAILED" },
                $push: {
                    status_history: {
                        status: "CANCELLED",
                        note,
                        updated_at: new Date(),
                    },
                },
            },
            { new: true }
        );

        if (order && !silent) {
            await sendOrderEmail(order, "CANCELLED", { reason: note });
        }

        return order;
    }

    // ---------------------------------------------------------------
    // CANCEL (customer or admin) - refunds paid orders through Stripe
    // ---------------------------------------------------------------
    async cancelMyOrder(orderId, userId) {
        const order = await Order.findOne({ _id: orderId, user_id: userId });

        if (!order || !CUSTOMER_CANCEL_STATUSES.includes(order.order_status)) {
            return null;
        }

        return await this.cancelOrder(order, {
            note: "Order cancelled by customer.",
            allowedStatuses: CUSTOMER_CANCEL_STATUSES,
        });
    }

    async cancelOrder(order, { note, allowedStatuses }) {
        // Stock is reduced only after payment, so stock goes back only for a paid order, never for an unpaid one.
        const stockWasReduced = order.payment_status === "PAID";

        let refunded = false;
        let refundId = null;

        if (order.payment_status === "PAID") {
            if (!order.stripe_payment_intent_id) {
                throw new Error("Payment details are missing, so the refund is not possible.");
            }

            // if some items were refunded before (partial refund), only the remaining money is given back
            const alreadyRefunded = order.refunded_amount || 0;
            const remaining = round2(order.total_amount - alreadyRefunded);

            const refund =
                alreadyRefunded > 0
                    ? await paymentService.partialRefund(
                          order.stripe_payment_intent_id,
                          remaining,
                          order._id,
                          `cancel_${order._id}_${Math.round(remaining * 100)}`
                      )
                    : await paymentService.refundPayment(
                          order.stripe_payment_intent_id,
                          order._id
                      );

            refunded = true;
            refundId = refund.id;
        } else if (order.payment_status === "PENDING" && order.stripe_session_id) {
            // close the payment page so the customer cannot pay a cancelled order
            await paymentService.expireSession(order.stripe_session_id);
        }

        const session = await mongoose.startSession();
        let updated;

        try {
            // cancel and stock restore happen together, or not at all
            await session.withTransaction(async () => {
                const set = { order_status: "CANCELLED" };

                if (refunded) {
                    set.payment_status = "REFUNDED";
                    set.stripe_refund_id = refundId;
                }

                updated = await Order.findOneAndUpdate(
                    {
                        _id: order._id,
                        order_status: { $in: allowedStatuses },
                        // the order must not have changed (for example paid) in the meantime
                        payment_status: order.payment_status,
                    },
                    {
                        $set: set,
                        $push: {
                            status_history: {
                                status: "CANCELLED",
                                note: refunded ? `${note} Your payment has been refunded.` : note,
                                updated_at: new Date(),
                            },
                        },
                    },
                    { new: true, session }
                );

                if (updated && stockWasReduced) {
                    // items that were already refunded and put back in stock are not added twice
                    const itemsToRestore = updated.items
                        .map((item) => ({
                            ...item.toObject(),
                            quantity: item.quantity - (item.refunded_quantity || 0),
                        }))
                        .filter((item) => item.quantity > 0);

                    await this.restoreStock(itemsToRestore, session);
                }
            });
        } finally {
            await session.endSession();
        }

        if (updated) {
            await sendOrderEmail(updated, "CANCELLED", { refunded });
        }

        return updated;
    }

    // ---------------------------------------------------------------
    // ADMIN
    // ---------------------------------------------------------------
    async updateOrderStatus(orderId, updateData) {
        const {
            order_status,
            note,
            estimated_delivery_date,
            courier_name,
            tracking_number,
            shipping_charge,
        } = updateData;

        const order = await Order.findById(orderId);

        if (!order) {
            throw new ServerError("Order not found.", 404);
        }

        const allowedStatuses = [
            "CONFIRMED",
            "PROCESSING",
            "SHIPPED",
            "OUT_FOR_DELIVERY",
            "DELIVERED",
            "CANCELLED",
        ];

        if (!allowedStatuses.includes(order_status)) {
            throw new ServerError("Invalid order status.", 400);
        }

        if (order.order_status === "DELIVERED" || order.order_status === "CANCELLED") {
            throw new ServerError("This order can no longer be updated.", 400);
        }

        // cancel: refund if paid, stock goes back
        if (order_status === "CANCELLED") {
            const cancelled = await this.cancelOrder(order, {
                note: note || "Order cancelled by admin.",
                allowedStatuses: ADMIN_CANCEL_STATUSES,
            });

            if (!cancelled) {
                throw new ServerError("This order can no longer be cancelled.", 400);
            }

            return cancelled;
        }

        // do not process an order that is not paid yet
        if (order.payment_status !== "PAID") {
            throw new ServerError("This order has not been paid yet.", 400);
        }

        // an order can only move forward: confirmed -> processing -> shipped -> out for delivery -> delivered
        if (STATUS_FLOW.indexOf(order_status) <= STATUS_FLOW.indexOf(order.order_status)) {
            throw new ServerError("This order is already past that step.", 400);
        }

        order.order_status = order_status;

        order.status_history.push({
            status: order_status,
            note: note || `Order status updated to ${order_status}.`,
            updated_at: new Date(),
        });

        if (estimated_delivery_date !== undefined) {
            order.estimated_delivery_date = estimated_delivery_date || null;
        }

        if (courier_name !== undefined) {
            order.courier_name = courier_name;
        }

        if (tracking_number !== undefined) {
            order.tracking_number = tracking_number;
        }

        if (shipping_charge !== undefined) {
            const charge = Number(shipping_charge);

            if (!Number.isFinite(charge) || charge < 0) {
                throw new ServerError("Invalid shipping charge.", 400);
            }

            // the customer already paid a fixed amount, so it cannot change after payment
            if (order.payment_status === "PAID" && charge !== order.shipping_charge) {
                throw new ServerError("Shipping charge cannot be changed after payment.", 400);
            }

            order.shipping_charge = charge;
            order.total_amount = round2(
                order.subtotal - (order.discount_amount || 0) + charge
            );
        }

        if (order_status === "SHIPPED") {
            order.shipped_at = new Date();
        }

        if (order_status === "DELIVERED") {
            order.delivered_at = new Date();
        }

        await order.save();

        await sendOrderEmail(order, order_status);

        return order;
    }

    // ---------------------------------------------------------------
    // PARTIAL REFUND (admin) - gives back the money of some products of a paid order
    // lines = [{ index, quantity }]  (index = position of the product in order.items)
    // ---------------------------------------------------------------
    async refundItems(orderId, lines, restock = false) {
        const order = await Order.findById(orderId);
        if (!order) throw new ServerError("Order not found.", 404);

        if (order.payment_status !== "PAID" || order.order_status === "CANCELLED") {
            throw new ServerError("Only a paid order that is not cancelled can be refunded.", 400);
        }
        if (!order.stripe_payment_intent_id) {
            throw new ServerError("Payment details are missing, so the refund is not possible.", 400);
        }

        // check what the admin sent
        if (!Array.isArray(lines) || lines.length === 0) throw new ServerError("Choose at least one product to refund.", 400);

        const seen = new Set();
        const picked = lines.map((line) => {
            const index = Number(line?.index);
            const quantity = Number(line?.quantity);
            const item = order.items[index];

            if (!Number.isInteger(index) || !item || seen.has(index)) throw new ServerError("Invalid product in the refund.", 400);
            if (!Number.isInteger(quantity) || quantity < 1) throw new ServerError("Invalid quantity in the refund.", 400);
            if (quantity > item.quantity - (item.refunded_quantity || 0)) {
                throw new ServerError(`Only ${item.quantity - (item.refunded_quantity || 0)} of ${item.product_name} can still be refunded.`, 400);
            }

            seen.add(index);
            return { index, quantity, item };
        });

        // a coupon is shared across the products, so the refund is reduced in the same way
        const ratio = order.subtotal > 0 ? (order.subtotal - (order.discount_amount || 0)) / order.subtotal : 1;
        const alreadyRefunded = order.refunded_amount || 0;
        const refundableLeft = round2(order.total_amount - (order.shipping_charge || 0) - alreadyRefunded); // delivery is never refunded

        const completesOrder = order.items.every((item, i) => (item.refunded_quantity || 0) + (picked.find((p) => p.index === i)?.quantity || 0) === item.quantity);
        let amount = round2(picked.reduce((sum, p) => sum + p.item.price * p.quantity, 0) * ratio);
        // the last refund takes the cents that rounding left over
        amount = completesOrder ? refundableLeft : Math.min(amount, refundableLeft);

        if (amount <= 0) throw new ServerError("There is no money left to refund for this order.", 400);

        const names = picked.map((p) => `${p.quantity} x ${p.item.product_name}`);
        const history = { status: order.order_status, note: `Refund of $${amount.toFixed(2)} for ${names.join(", ")}.`, updated_at: new Date() };

        // 1) save the refund first, so a double click can never refund twice
        const saved = await this._saveItemRefund(order, picked, round2(alreadyRefunded + amount), restock && order.payment_status === "PAID", history);
        if (!saved) throw new ServerError("The order was changed meanwhile. Please refresh and try again.", 409);

        // 2) send the money back; if Stripe says no, undo step 1
        try {
            const key = `items_${order._id}_${Math.round(alreadyRefunded * 100)}_${Math.round(amount * 100)}_${picked.map((p) => `${p.index}x${p.quantity}`).join("-")}`;
            await paymentService.partialRefund(order.stripe_payment_intent_id, amount, order._id, key);
        } catch (error) {
            await this._saveItemRefund(order, picked, alreadyRefunded, restock, null, true);
            throw new ServerError(error?.message || "The payment provider could not refund this payment.", 502);
        }

        await sendOrderEmail(saved, "ITEMS_REFUNDED", { amount, names });
        return saved;
    }

    // Writes (or undoes) a partial refund and, if asked, puts the products back in stock - all together or not at all
    async _saveItemRefund(order, picked, refundedAmount, restock, history, undo = false) {
        const sign = undo ? -1 : 1;
        const before = order.refunded_amount || 0;
        const session = await mongoose.startSession();
        let updated = null;

        try {
            await session.withTransaction(async () => {
                const inc = {};
                picked.forEach((p) => { inc[`items.${p.index}.refunded_quantity`] = sign * p.quantity; });

                const update = { $inc: inc, $set: { refunded_amount: refundedAmount } };
                if (history) update.$push = { status_history: history };

                // going forward, the order must still be exactly as it was read (nobody refunded or cancelled it meanwhile)
                const filter = undo
                    ? { _id: order._id }
                    : { _id: order._id, payment_status: "PAID", order_status: { $ne: "CANCELLED" }, refunded_amount: before > 0 ? before : { $in: [0, null] } };

                updated = await Order.findOneAndUpdate(filter, update, { new: true, session });

                if (updated && restock) {
                    await this.restoreStock(picked.map((p) => ({ product_id: p.item.product_id, variant_id: p.item.variant_id, quantity: sign * p.quantity })), session);
                }
            });
        } finally {
            await session.endSession();
        }

        return updated;
    }

    async restoreStock(items, session = null) {
        for (const item of items) {
            if (item.variant_id) {
                await Product.updateOne(
                    { _id: item.product_id, "variants._id": item.variant_id },
                    { $inc: { "variants.$.stock_quantity": item.quantity } },
                    { session }
                );
            } else {
                await Product.updateOne(
                    { _id: item.product_id },
                    { $inc: { stock_quantity: item.quantity } },
                    { session }
                );
            }
        }
    }
}

const orderService = new OrderService();
module.exports = orderService;
