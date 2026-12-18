const { z } = require("zod");

const createReviewSchema = z.object({
    product_id: z.string().min(1, "Product ID is required"),

    rating: z.coerce
        .number()
        .int("Rating must be a whole number")
        .min(1, "Rating must be at least 1")
        .max(5, "Rating cannot exceed 5"),

    comment: z.string()
        .trim()
        .min(3, "Review must be at least 3 characters")
        .max(1000, "Review cannot exceed 1000 characters"),
});

module.exports = {
    createReviewSchema,
};