
const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
    {
        product_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },

        variant_id: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },

        product_name: {
            type: String,
            required: true,
        },

        product_image: {
            type: String,
            default: "",
        },

        color: {
            type: String,
            default: null,
        },

        size: {
            type: String,
            default: "One Size",
        },

        price: {
            type: Number,
            required: true,
            min: 0,
        },

        quantity: {
            type: Number,
            required: true,
            min: 1,
        },
                // how many pieces of this item were refunded (partial refund)
        refunded_quantity: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: false }
);

const orderStatusHistorySchema = new mongoose.Schema(
    {
        status: {
            type: String,
            enum: [
                "PLACED",
                "CONFIRMED",
                "PROCESSING",
                "SHIPPED",
                "OUT_FOR_DELIVERY",
                "DELIVERED",
                "CANCELLED",
            ],
            required: true,
        },

        note: {
            type: String,
            default: "",
            trim: true,
        },

        updated_at: {
            type: Date,
            default: Date.now,
        },
    },
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        items: {
            type: [orderItemSchema],
            required: true,
            validate: {
                validator: (items) => items.length > 0,
                message: "An order must contain at least one product.",
            },
        },

        shipping_address: {
            full_name: {
                type: String,
                required: true,
                trim: true,
            },

            phone: {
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

            address: {
                type: String,
                required: true,
                trim: true,
            },

            city: {
                type: String,
                required: true,
                trim: true,
            },

            postal_code: {
                type: String,
                default: "",
                trim: true,
            },

            // country name (e.g. "Nepal") and ISO code (e.g. "NP")
            country: {
                type: String,
                default: "",
                trim: true,
            },

            country_code: {
                type: String,
                default: "",
                trim: true,
                uppercase: true,
            },
        },

        subtotal: {
            type: Number,
            required: true,
            min: 0,
        },

        shipping_charge: {
            type: Number,
            default: 0,
            min: 0,
        },

        total_amount: {
            type: Number,
            required: true,
            min: 0,
        },
                discount_amount: {
            type: Number,
            default: 0,
            min: 0,
        },

        coupon_code: {
            type: String,
            default: null,
        },

        // money given back for part of the order (partial refund)
        refunded_amount: {
            type: Number,
            default: 0,
            min: 0,
        },

        // only online (card) payment is supported
        payment_method: {
            type: String,
            enum: ["ONLINE"],
            default: "ONLINE",
            required: true,
        },

        payment_status: {
            type: String,
            enum: ["PENDING", "PAID", "FAILED", "REFUNDED"],
            default: "PENDING",
        },

        currency: {
            type: String,
            default: "USD",
        },

        // STRIPE
        stripe_session_id: {
            type: String,
            default: null,
        },

        stripe_payment_intent_id: {
            type: String,
            default: null,
        },

        stripe_refund_id: {
            type: String,
            default: null,
        },

        paid_at: {
            type: Date,
            default: null,
        },
order_status: {
    type: String,
    enum: [
        "PLACED",
        "CONFIRMED",
        "PROCESSING",
        "SHIPPED",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
    ],
    default: "PLACED",
},

        // DELIVERY INFORMATION
        estimated_delivery_date: {
            type: Date,
            default: null,
        },

        shipped_at: {
            type: Date,
            default: null,
        },

        delivered_at: {
            type: Date,
            default: null,
        },

        courier_name: {
            type: String,
            default: "",
            trim: true,
        },
        status_history: {
            type: [orderStatusHistorySchema],
            default: [],
        },


        tracking_number: {
            type: String,
            default: "",
            trim: true,
        },


    },
    { timestamps: true }
);

const Order = mongoose.model("Order", orderSchema);

module.exports = Order;

