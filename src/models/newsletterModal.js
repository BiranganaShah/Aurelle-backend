const mongoose = require("mongoose");
const crypto = require("crypto");

const newsletterSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },
    is_active: {
        type: Boolean,
        default: true,
    },
    subscribed_at: {
        type: Date,
        default: Date.now,
    },
    unsubscribed_at: {
        type: Date,
        default: null,
    },
    // used in the "unsubscribe" link inside emails
    unsubscribe_token: {
        type: String,
        default: () => crypto.randomBytes(24).toString("hex"),
        index: true,
    },
});

module.exports = mongoose.model("Newsletter", newsletterSchema);