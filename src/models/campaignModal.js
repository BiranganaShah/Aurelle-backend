const mongoose = require("mongoose");

// A hero banner on the home page, for example "New Year Sale" or a festival offer.
// It is shown only between starts_at and ends_at.
const campaignSchema = new mongoose.Schema(
    {
        eyebrow: { type: String, default: "", trim: true, maxlength: 60 }, // small text above the title
        title: { type: String, required: true, trim: true, maxlength: 120 },
        subtitle: { type: String, default: "", trim: true, maxlength: 300 },

        image: {
            url: { type: String, default: "" },
            public_id: { type: String, default: "" },
        },

        // optional photo made for phones (shown under 768px wide)
        mobile_image: {
            url: { type: String, default: "" },
            public_id: { type: String, default: "" },
        },

        // how the text sits on the photo
        text_position: { type: String, enum: ["left", "center", "right"], default: "left" },
        text_color: { type: String, enum: ["dark", "light"], default: "light" },
        // black layer on top of the photo, 0-80 (%)
        overlay: { type: Number, default: 30, min: 0, max: 80 },
        // the banner with the smallest number is shown first (drag and drop in the admin)
        sort_order: { type: Number, default: 0 },

        button_text: { type: String, default: "Shop Now", trim: true, maxlength: 30 },
        button_link: { type: String, default: "/shop", trim: true },

        // Optional. When set, the banner is shown only while this coupon can still be used by the visitor.
        coupon_code: { type: String, default: "", trim: true, uppercase: true },

        starts_at: { type: Date, default: null }, // null = already started
        ends_at: { type: Date, default: null }, // null = never ends
        is_active: { type: Boolean, default: true },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Campaign", campaignSchema);
