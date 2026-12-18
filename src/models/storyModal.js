const mongoose = require("mongoose");

// One story shown in the "Watch our story" popup
const storySchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 120 },
        body: { type: String, default: "", trim: true, maxlength: 2000 },

        // optional: a video (uploaded or a link) and/or a photo
        video_url: { type: String, default: "", trim: true },
        // a video uploaded by the admin (it is used before the link above)
        video: {
            url: { type: String, default: "" },
            public_id: { type: String, default: "" },
        },
        image: {
            url: { type: String, default: "" },
            public_id: { type: String, default: "" },
        },

        sort_order: { type: Number, default: 0 },
        is_active: { type: Boolean, default: true },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Story", storySchema);
