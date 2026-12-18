const mongoose = require("mongoose");

const cartSchema = new mongoose.Schema(
    {
        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true
        },
        items: [
    {
        product_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },

        variant_id: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        quantity: {
            type: Number,
            required: true,
            min: 1,
            default: 1
        }
    }
]

       
        
    },
    { timestamps: true }
);

module.exports = mongoose.model("Cart", cartSchema);
