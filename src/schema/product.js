const z = require("zod");

const productVariantSchema = z.object({
    color_name: z.string().trim().min(1, "Color name is required"),

    color_code: z.string()
        .regex(/^#[0-9A-Fa-f]{6}$/, "Invalid color code"),

    size: z.string().trim().min(1, "Size is required"),

    stock_quantity: z.coerce.number().int().min(
        0,
        "Variant stock cannot be negative"
    )
});


const createProductSchema = z.object({
    name: z.string().trim().min(1, "Product name is required"),
    keywords: z.preprocess(
    (value) => {
        if (typeof value === "string") {
            return value
                .split(",")
                .map((keyword) => keyword.trim())
                .filter(Boolean);
        }

        return value;
    },
    z.array(
        z.string().trim().min(1, "Keyword cannot be empty")
    ).optional().default([])
),
   

    description: z.string().trim().min(1, "Product description is required"),

    category_id: z.string().regex(
        /^[0-9a-fA-F]{24}$/,
        "Invalid category ID"
    ),

    price: z.coerce.number().finite().positive(
        "Price must be greater than zero"
    ),

    discount_price: z.preprocess(
        (value) => value === "" || value === undefined
            ? null
            : Number(value),
        z.number().positive().nullable()
    ),

    stock_quantity: z.coerce.number().int().min(
        0,
        "Stock quantity cannot be negative"
    ),

    variants: z.preprocess(
    (value) => {
        if (typeof value === "string") {
            try {
                return JSON.parse(value);
            } catch {
                return value;
            }
        }
        return value;
    },
    z.array(productVariantSchema).optional()
),

    sku: z.string().trim().optional()
}).superRefine((data, ctx) => {
    if (
        data.discount_price !== null &&
        data.discount_price >= data.price
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["discount_price"],
            message: "Discount price must be lower than regular price"
        });
    }
    const combinations = new Set();

data.variants?.forEach((variant, index) => {
    const combination =
        `${variant.color_name.toLowerCase()}-${variant.size.toLowerCase()}`;

    if (combinations.has(combination)) {
        ctx.addIssue({
            code: "custom",
            path: ["variants", index],
            message: "Duplicate color and size combination"
        });
    }

    combinations.add(combination);
});
});
const updateProductPriceSchema = z.object({
    price: z.coerce.number().finite().positive(
        "Price must be greater than zero"
    )
});
// Edit a product: any of these fields can be sent (price only is fine too)
const updateProductSchema = z.object({
    name: z.string().trim().min(1, "Product name is required").optional(),
    description: z.string().trim().min(1, "Product description is required").optional(),
    category_id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid category ID").optional(),
    price: z.coerce.number().finite().positive("Price must be greater than zero").optional(),
    discount_price: z.preprocess(
        (value) => (value === "" || value === null ? null : value === undefined ? undefined : Number(value)),
        z.number().positive("Discount price must be greater than zero").nullable().optional()
    ),
    keywords: z.preprocess(
        (value) => (typeof value === "string" ? value.split(",").map((k) => k.trim()).filter(Boolean) : value),
        z.array(z.string().trim().min(1)).optional()
    ),
    is_active: z.boolean().optional(),
});
const updateVariantStockSchema = z.object({
    stock_quantity: z.coerce.number().int().min(
        0,
        "Variant stock cannot be negative"
    )
});

module.exports = { updateProductSchema, createProductSchema,updateProductPriceSchema,updateVariantStockSchema,productVariantSchema };

