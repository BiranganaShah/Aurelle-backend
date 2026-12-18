
const mongoose = require("mongoose");

const supportSchema = new mongoose.Schema(
    {
        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        name: {
            type: String,
            required: true,
            trim: true,
        },

        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },

        subject: {
            type: String,
            required: true,
            trim: true,
        },

        message: {
            type: String,
            required: true,
            trim: true,
        },

        // the order the message is about (optional, chosen by the customer)
        order_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            default: null,
        },

        status: {
            type: String,
            enum: ["PENDING", "IN_PROGRESS", "RESOLVED"],
            default: "PENDING",
        },

        admin_reply: {
            type: String,
            default: "",
        },

        replied_at: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

const Support = mongoose.model("Support", supportSchema);

module.exports = Support;
