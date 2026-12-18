const Coupon = require("../models/couponModal");
const Order = require("../models/orderModal");
const Cart = require("../models/cartModal");
const Newsletter = require("../models/newsletterModal");
const User = require("../models/userModal");
const { sendCouponEmail } = require("./emailService");
const ServerError = require("../utils/serverError");

const round2 = (value) => Math.round(value * 100) / 100;

class CouponService {
    // ---------- customer side ----------

    // How many paid orders this customer has already made with the code
    async _customerUses(userId, code) {
        if (!userId) return 0;
        return await Order.countDocuments({ user_id: userId, coupon_code: code, payment_status: "PAID", order_status: { $ne: "CANCELLED" } });
    }

    // Has this customer reached the "per customer" limit of the coupon? (guests are never blocked here)
    async _limitReached(coupon, userId) {
        const limit = coupon.per_customer_limit === undefined ? 1 : coupon.per_customer_limit;
        if (limit === null || !userId) return false;
        return (await this._customerUses(userId, coupon.code)) >= limit;
    }

    // Checks the code and returns the discount for this subtotal. Throws a clear message when it cannot be used.
    // items: [{ product_id, price, quantity }] of the order. Needed for coupons that work on selected products only.
    async evaluate(rawCode, userId, subtotal, items = []) {
        const code = String(rawCode || "").trim().toUpperCase();
        if (!code) throw new ServerError("Please enter a coupon code.", 400);

        const coupon = await Coupon.findOne({ code });

        if (!coupon || !coupon.is_active) throw new ServerError("This coupon code is not valid.", 400);
        if (coupon.starts_at && coupon.starts_at > new Date()) throw new ServerError("This coupon is not active yet.", 400);
        if (coupon.expires_at && coupon.expires_at < new Date()) throw new ServerError("This coupon has expired.", 400);
        if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
            throw new ServerError("This coupon has been fully used.", 400);
        }

        if (coupon.subscribers_only && !(await this._isSubscriber(userId))) {
            throw new ServerError("This coupon is only for AURELLE newsletter subscribers. Subscribe with your account email to get it.", 400);
        }

        // the part of the order that gets the discount
        let base = subtotal;
        if (coupon.product_ids.length > 0) {
            const allowed = new Set(coupon.product_ids.map(String));
            base = round2(
                items.filter((i) => allowed.has(String(i.product_id))).reduce((sum, i) => sum + i.price * i.quantity, 0)
            );
            if (base <= 0) throw new ServerError("This coupon works only on selected products, and none of them are in your bag.", 400);
        }

        if (base < coupon.min_order_amount) {
            throw new ServerError(`Add at least $${coupon.min_order_amount.toFixed(2)} of eligible products to use this coupon.`, 400);
        }

        // only paid orders count for the per customer limit
        if (await this._limitReached(coupon, userId)) {
            throw new ServerError(coupon.per_customer_limit === 1 ? "You have already used this coupon." : "You have reached the usage limit of this coupon.", 400);
        }

        let discount = coupon.discount_type === "PERCENT" ? (base * coupon.discount_value) / 100 : Math.min(coupon.discount_value, base);

        // a percent coupon can have a maximum amount
        if (coupon.discount_type === "PERCENT" && coupon.max_discount) discount = Math.min(discount, coupon.max_discount);

        // at least $1 must stay to pay (Stripe does not take a free checkout)
        discount = round2(Math.min(discount, subtotal - 1));

        if (discount <= 0) throw new ServerError("This coupon cannot be used for this order.", 400);

        return { coupon, code, discount };
    }

    // is the logged-in customer's account email on the active newsletter list?
    async _isSubscriber(userId) {
        if (!userId) return false;
        const user = await User.findById(userId).select("email");
        if (!user) return false;
        return Boolean(await Newsletter.exists({ email: String(user.email).toLowerCase(), is_active: true }));
    }

    // Used by the checkout page "Apply" button
    async previewForCart(userId, rawCode) {
        const cart = await Cart.findOne({ user_id: userId }).populate("items.product_id");

        if (!cart || cart.items.length === 0) throw new ServerError("Your shopping cart is empty.", 400);

        const subtotal = round2(
            cart.items.reduce((sum, item) => {
                const product = item.product_id;
                if (!product) return sum;
                return sum + (product.discount_price ?? product.price) * item.quantity;
            }, 0)
        );

        const items = cart.items
            .filter((item) => item.product_id)
            .map((item) => ({
                product_id: item.product_id._id,
                price: item.product_id.discount_price ?? item.product_id.price,
                quantity: item.quantity,
            }));

        const { code, discount } = await this.evaluate(rawCode, userId, subtotal, items);

        return { code, discount, subtotal };
    }
    // The code that is shown to every visitor (banner and welcome email).
    // Returns null when there is none, or when it is expired / fully used.
    async getPromo(userId) {
        const now = new Date();

        const coupons = await Coupon.find({
            show_on_site: true,
            subscribers_only: false,
            is_active: true,
            $and: [
                { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
                { $or: [{ expires_at: null }, { expires_at: { $gt: now } }] },
            ],
        })
            .sort({ createdAt: -1 })
            .limit(10);

        // skip codes that are fully used or that this customer has already used
        let coupon = null;
        for (const c of coupons) {
            if (c.max_uses !== null && c.used_count >= c.max_uses) continue;
            if (await this._limitReached(c, userId)) continue;
            coupon = c;
            break;
        }
        if (!coupon) return null;

        return {
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value,
            min_order_amount: coupon.min_order_amount,
            expires_at: coupon.expires_at,
            product_scoped: coupon.product_ids.length > 0,
        };
    }

    // Can this visitor use this coupon right now? Used by the hero banner, so it never throws.
    // userId may be null for visitors who are not logged in.
    async isUsableBy(rawCode, userId) {
        const code = String(rawCode || "").trim().toUpperCase();
        if (!code) return null;

        const coupon = await Coupon.findOne({ code });
        const now = new Date();

        if (!coupon || !coupon.is_active || coupon.subscribers_only) return null;
        if (coupon.starts_at && coupon.starts_at > now) return null;
        if (coupon.expires_at && coupon.expires_at < now) return null;
        if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) return null;

        if (await this._limitReached(coupon, userId)) return null;

        return {
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value,
            min_order_amount: coupon.min_order_amount,
        };
    }

    async exists(code) {
        return Boolean(await Coupon.exists({ code: String(code).trim().toUpperCase() }));
    }

    // Offers on selected products, shown on the product cards and pages.
    // Only coupons that are running now, are not for subscribers only, and that this visitor has not used yet.
    async getProductOffers(userId) {
        const now = new Date();

        const coupons = await Coupon.find({
            is_active: true,
            subscribers_only: false,
            "product_ids.0": { $exists: true },
            $and: [
                { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
                { $or: [{ expires_at: null }, { expires_at: { $gt: now } }] },
            ],
        }).sort({ createdAt: -1 });

        const offers = [];
        for (const c of coupons) {
            if (c.max_uses !== null && c.used_count >= c.max_uses) continue;
            if (await this._limitReached(c, userId)) continue;

            offers.push({
                code: c.code,
                discount_type: c.discount_type,
                discount_value: c.discount_value,
                min_order_amount: c.min_order_amount,
                expires_at: c.expires_at,
                product_ids: c.product_ids.map(String),
            });
        }
        return offers;
    }

    // The coupon put in the welcome email of a new subscriber:
    // the newest running "subscribers only" coupon, or else the coupon shown on the website.
    async getWelcomeCoupon() {
        const now = new Date();

        const coupons = await Coupon.find({
            is_active: true,
            subscribers_only: true,
            $and: [
                { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
                { $or: [{ expires_at: null }, { expires_at: { $gt: now } }] },
            ],
        }).sort({ createdAt: -1 });

        const coupon = coupons.find((c) => c.max_uses === null || c.used_count < c.max_uses);

        if (!coupon) return await this.getPromo(null);

        return {
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value,
            min_order_amount: coupon.min_order_amount,
            expires_at: coupon.expires_at,
            product_scoped: coupon.product_ids.length > 0,
        };
    }

    // Admin: email one coupon to everyone who is subscribed right now
    async emailToSubscribers(id) {
        const coupon = await Coupon.findById(id);
        if (!coupon) throw new ServerError("Coupon not found.", 404);

        const now = new Date();
        if (!coupon.is_active) throw new ServerError("Turn the coupon on before emailing it.", 400);
        if (coupon.expires_at && coupon.expires_at < now) throw new ServerError("This coupon has expired.", 400);

        const subscribers = await Newsletter.find({ is_active: true });
        if (subscribers.length === 0) throw new ServerError("There are no subscribers yet.", 400);

        const promo = {
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value,
            min_order_amount: coupon.min_order_amount,
            expires_at: coupon.expires_at,
            product_scoped: coupon.product_ids.length > 0,
        };

        let sent = 0;
        for (const subscriber of subscribers) {
            try {
                await sendCouponEmail(subscriber, promo);
                sent += 1;
            } catch (error) {
                console.error("Coupon email failed:", error.message);
            }
        }

        coupon.emailed_at = new Date();
        coupon.emailed_count = sent;
        await coupon.save();

        return { sent, failed: subscribers.length - sent };
    }

    // A banner may only show a code that everyone can use
    async assertPublic(code) {
        const coupon = await Coupon.findOne({ code: String(code).trim().toUpperCase() });
        if (!coupon) throw new ServerError(`Coupon ${String(code).toUpperCase()} does not exist. Create it first in Coupons.`, 400);
        if (coupon.subscribers_only) throw new ServerError("A subscribers-only coupon cannot be shown on a public banner.", 400);
    }

    // ---------- admin side ----------

    async list() {
        return await Coupon.find().populate("product_ids", "name").sort({ createdAt: -1 });
    }

    // Money customers saved with coupons (paid orders that were not cancelled)
    async summary() {
        const [row] = await Order.aggregate([
            { $match: { coupon_code: { $nin: [null, ""] }, payment_status: "PAID", order_status: { $ne: "CANCELLED" } } },
            { $group: { _id: null, saved: { $sum: "$discount_amount" }, orders: { $sum: 1 } } },
        ]);
        return { saved: row?.saved ?? 0, orders: row?.orders ?? 0 };
    }

    _clean(payload, isNew) {
        const data = {};

        if (isNew || payload.code !== undefined) {
            const code = String(payload.code || "").trim().toUpperCase();
            if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
                throw new ServerError("Code must be 3-20 letters or numbers.", 400);
            }
            data.code = code;
        }

        if (isNew || payload.discount_type !== undefined) {
            if (!["PERCENT", "FIXED"].includes(payload.discount_type)) {
                throw new ServerError("Choose percent or fixed amount.", 400);
            }
            data.discount_type = payload.discount_type;
        }

        if (isNew || payload.discount_value !== undefined) {
            const value = Number(payload.discount_value);
            if (!Number.isFinite(value) || value <= 0) throw new ServerError("Discount value must be more than 0.", 400);
            data.discount_value = value;
        }

        const type = data.discount_type || payload.discount_type;
        if (type === "PERCENT" && data.discount_value !== undefined && data.discount_value > 90) {
            throw new ServerError("Percent discount cannot be more than 90.", 400);
        }

        if (payload.description !== undefined) data.description = String(payload.description).trim();

        if (payload.min_order_amount !== undefined) {
            const min = Number(payload.min_order_amount) || 0;
            if (min < 0) throw new ServerError("Minimum order cannot be negative.", 400);
            data.min_order_amount = min;
        }

        if (payload.max_discount !== undefined) {
            const cap = payload.max_discount === "" || payload.max_discount === null ? null : Number(payload.max_discount);
            if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) throw new ServerError("Maximum discount must be more than 0.", 400);
            data.max_discount = cap;
        }

        if (payload.per_customer_limit !== undefined) {
            data.per_customer_limit = payload.per_customer_limit === "" || payload.per_customer_limit === null ? null : Math.max(parseInt(payload.per_customer_limit, 10) || 1, 1);
        }

        if (payload.max_uses !== undefined) {
            data.max_uses = payload.max_uses === "" || payload.max_uses === null ? null : Math.max(parseInt(payload.max_uses, 10) || 1, 1);
        }

        if (payload.starts_at !== undefined) {
            data.starts_at = payload.starts_at ? new Date(`${payload.starts_at}T00:00:00`) : null;
        }

        if (payload.expires_at !== undefined) {
            data.expires_at = payload.expires_at ? new Date(`${payload.expires_at}T23:59:59`) : null;
        }

        if (payload.is_active !== undefined) data.is_active = payload.is_active === true || payload.is_active === "true";
                if (payload.subscribers_only !== undefined) data.subscribers_only = payload.subscribers_only === true || payload.subscribers_only === "true";

        if (payload.product_ids !== undefined) {
            const ids = Array.isArray(payload.product_ids) ? payload.product_ids : [];
            if (ids.some((id) => !/^[a-f\d]{24}$/i.test(String(id)))) throw new ServerError("Invalid product selected.", 400);
            data.product_ids = ids;
        }

        if (payload.show_on_site !== undefined) data.show_on_site = payload.show_on_site === true || payload.show_on_site === "true";

        if (data.subscribers_only) data.show_on_site = false;

        return data;
    }

    async create(payload) {
        const data = this._clean(payload, true);

        const clash = await Coupon.findOne({ code: data.code });
        if (clash) throw new ServerError("A coupon with this code already exists.", 409);

        return await Coupon.create(data);
    }

    async update(id, payload) {
        const coupon = await Coupon.findById(id);
        if (!coupon) throw new ServerError("Coupon not found.", 404);

        const data = this._clean({ ...payload, discount_type: payload.discount_type ?? coupon.discount_type }, false);
        Object.assign(coupon, data);

        return await coupon.save();
    }

    async remove(id) {
        const coupon = await Coupon.findById(id);
        if (!coupon) throw new ServerError("Coupon not found.", 404);

        await coupon.deleteOne();
        return { deleted: true };
    }
}

module.exports = new CouponService();
