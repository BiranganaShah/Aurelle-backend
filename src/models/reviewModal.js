const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
    {
        product_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },

        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 5,
        },

        comment: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 1000,
        },
                // hidden reviews are not shown in the shop
        is_hidden: {
            type: Boolean,
            default: false,
        },
                // photos added by the customer (up to 3)
        images: {
            type: [
                new mongoose.Schema(
                    {
                        url: { type: String, required: true },
                        public_id: { type: String, required: true },
                    },
                    { _id: false }
                ),
            ],
            default: [],
        },
    },
    {
        timestamps: true,
    }
);



module.exports = mongoose.model("Review", reviewSchema);