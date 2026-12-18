
const mongoose = require("mongoose");

const productVariantSchema = new mongoose.Schema({
    color_name: {
        type: String,
        required: true,
        trim: true
    },

    color_code: {
        type: String,
        default: "#000000"
    },

    size: {
        type: String,
        required: true,
        trim: true
    },

    stock_quantity: {
        type: Number,
        required: true,
        default: 0,
        min: 0,
        validate: {
            validator: Number.isInteger,
            message: "Variant stock must be a whole number"
        }
    },

    images: {
        type: [
            {
                url: {
                    type: String,
                    required: true
                },
                public_id: {
                    type: String,
                    required: true
                }
            }
        ],
        default: []
    }
});


const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
keywords: {
    type: [{
        type: String,
        trim: true,
        lowercase: true
    }],
    default: []
},
        description: {
            type: String,
            required: true
        },

        category_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Category",
            required: true
        },
        variants: {
    type: [productVariantSchema],
    default: []
},
        images: {
    type: [
        {
            url: {
                type: String,
                required: true
            },
            public_id: {
                type: String,
                required: true
            }
        }
    ],
    default: []
},

        

        price: {
            type: Number,
            required: true,
            min: 0
        },

        discount_price: {
            type: Number,
            default: null,
            validate: {
                validator: function (value) {
                    return value === null || value < this.price;
                },
                message: "Discount price must be lower than regular price"
            }
        },

        stock_quantity: {
            type: Number,
            required: true,
            default: 0,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "Stock quantity must be a whole number"
            }
        },

        sku: {
            type: String,
            unique: true,
            sparse: true,
            trim: true
        },

        is_active: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Product", productSchema);
