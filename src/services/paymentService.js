const stripe = require("../config/stripe");
const environments = require("../config/environment");

// Only talks to Stripe. Order/database logic stays in orderService.

const toCents = (amount) => Math.round(Number(amount) * 100);

class PaymentService {
    // Stripe "Customer" (name, email, phone, address) so it is visible in the Stripe dashboard.
    // The same email always uses the same Stripe customer.
    async getOrCreateCustomer(order) {
        const address = order.shipping_address;

        const details = {
            name: address.full_name,
            email: address.email,
            phone: address.phone,
            address: {
                line1: address.address,
                city: address.city,
                postal_code: address.postal_code || undefined,
                country: address.country_code || undefined,
            },
            metadata: { user_id: String(order.user_id) },
        };

        const existing = await stripe.customers.list({ email: address.email, limit: 1 });

        if (existing.data.length > 0) {
            return await stripe.customers.update(existing.data[0].id, details);
        }

        return await stripe.customers.create(details);
    }

    // Create a Stripe hosted checkout page for an order
    async createCheckoutSession(order) {
        const lineItems = order.items.map((item) => {
            const details = [item.color, item.size && item.size !== "One Size" ? item.size : null]
                .filter(Boolean)
                .join(" / ");

            const productData = { name: item.product_name };
            if (details) productData.description = details;
            // Stripe can only show images that have a public https url
            if (item.product_image && item.product_image.startsWith("https://")) {
                productData.images = [item.product_image];
            }

            return {
                quantity: item.quantity,
                price_data: {
                    currency: "usd",
                    unit_amount: toCents(item.price),
                    product_data: productData,
                },
            };
        });

        if (order.shipping_charge > 0) {
            lineItems.push({
                quantity: 1,
                price_data: {
                    currency: "usd",
                    unit_amount: toCents(order.shipping_charge),
                    product_data: { name: "Shipping" },
                },
            });
        }

        const orderId = String(order._id);
        const address = order.shipping_address;
        const customer = await this.getOrCreateCustomer(order);
                // coupon: Stripe takes the discount off the total
        const discounts = [];
        if (order.discount_amount > 0) {
            const stripeCoupon = await stripe.coupons.create({
                amount_off: toCents(order.discount_amount),
                currency: "usd",
                duration: "once",
                max_redemptions: 1,
                name: order.coupon_code ? `Coupon ${order.coupon_code}` : "Discount",
            });
            discounts.push({ coupon: stripeCoupon.id });
        }

        return await stripe.checkout.sessions.create({
            mode: "payment",
            customer: customer.id,
            client_reference_id: orderId,
            line_items: lineItems,
            ...(discounts.length ? { discounts } : {}),
            metadata: { order_id: orderId },
            payment_intent_data: {
                metadata: { order_id: orderId },
                // shows "Shipping" details on the payment in the Stripe dashboard
                shipping: {
                    name: address.full_name,
                    phone: address.phone,
                    address: {
                        line1: address.address,
                        city: address.city,
                        postal_code: address.postal_code || undefined,
                        country: address.country_code || undefined,
                    },
                },
            },
            // the customer has 30 minutes to pay (Stripe minimum)
            expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
            success_url: `${environments.frontendUrl}/order-confirmation?order_id=${orderId}&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${environments.frontendUrl}/orders?payment=cancelled`,
        });
    }

    async getSession(sessionId) {
        return await stripe.checkout.sessions.retrieve(sessionId);
    }

    async expireSession(sessionId) {
        try {
            await stripe.checkout.sessions.expire(sessionId);
        } catch (error) {
            // already expired / completed - nothing to do
            console.error("Stripe expire session:", error.message);
        }
    }

    // Idempotency key means a retry never refunds twice
    async refundPayment(paymentIntentId, orderId) {
        return await stripe.refunds.create(
            { payment_intent: paymentIntentId, metadata: { order_id: String(orderId) } },
            { idempotencyKey: `refund_${orderId}` }
        );
           
    }
          // Refund only a part of the payment. The key is different for each refund amount.
    async partialRefund(paymentIntentId, amount, orderId, key) {
        return await stripe.refunds.create(
            { payment_intent: paymentIntentId, amount: toCents(amount), metadata: { order_id: String(orderId), type: "partial" } },
            { idempotencyKey: key }
        );
    }
}

module.exports = new PaymentService();

