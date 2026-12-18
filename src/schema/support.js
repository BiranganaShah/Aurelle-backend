
const z = require("zod");

const createSupportSchema = z.object({
    name: z.string()
        .min(2, "Name must be at least 2 characters"),

    email: z.string()
        .email("Please enter a valid email address"),

    subject: z.string()
        .min(3, "Subject must be at least 3 characters")
        .max(100, "Subject cannot exceed 100 characters"),

    message: z.string()
        .min(10, "Message must be at least 10 characters")
        .max(1000, "Message cannot exceed 1000 characters"),

    // optional: the order this message is about
    order_id: z.string()
        .regex(/^[a-f\d]{24}$/i, "Invalid order")
        .optional()
        .or(z.literal("").transform(() => undefined)),
});

const replySupportSchema = z.object({
    admin_reply: z.string()
        .min(1, "Reply is required")
        .max(1000, "Reply cannot exceed 1000 characters"),

    status: z.enum(["IN_PROGRESS", "RESOLVED"]),
});

module.exports = {
    createSupportSchema,
    replySupportSchema,
};
