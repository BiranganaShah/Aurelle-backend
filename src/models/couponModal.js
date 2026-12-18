const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
    {
        code: { type: String, required: true, unique: true, trim: true, uppercase: true },
        description: { type: String, default: "", trim: true },
        discount_type: { type: String, enum: ["PERCENT", "FIXED"], required: true },
        // PERCENT: 1-90 (%), FIXED: dollars
        discount_value: { type: Number, required: true, min: 0.01 },
        min_order_amount: { type: Number, default: 0, min: 0 },
        // null = unlimited
        max_uses: { type: Number, default: null, min: 1 },
        used_count: { type: Number, default: 0, min: 0 },
        // null = valid from the day it is created
        starts_at: { type: Date, default: null },
        expires_at: { type: Date, default: null },
        is_active: { type: Boolean, default: true },
                // shown on the website (banner) and in the newsletter welcome email
        show_on_site: { type: Boolean, default: false },
        // only people subscribed to the newsletter can use it. It is sent in the welcome email and never shown on the website.
        subscribers_only: { type: Boolean, default: false },
        // PERCENT only: the most money one order can get off. null = no cap
        max_discount: { type: Number, default: null, min: 0.01 },
        // how many times ONE customer can use the code. null = no limit
        per_customer_limit: { type: Number, default: 1, min: 1 },
        // empty = the whole order. Otherwise the discount is given only on these products.
        product_ids: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
        // last time the admin emailed this coupon to all subscribers
        emailed_at: { type: Date, default: null },
        emailed_count: { type: Number, default: 0 },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Coupon", couponSchema);
