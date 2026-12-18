
const z = require("zod");

const passwordRule = z.string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "At least one uppercase letter is required")
    .regex(/[a-z]/, "At least one lowercase letter is required")
    .regex(/[0-9]/, "At least one number is required")
    .regex(/[^A-Za-z0-9\s]/, "At least one special character is required")
    .regex(/^\S+$/, "Password must not contain spaces");

const userSchema = z.object({
    name: z.string(),
    email: z.string(),
    password: z.string()
});

const loginSchema = z.object({
    email: z.string(),
    password: z.string()
});

const changePasswordSchema = z.object({
    currentPassword: z.string()
        .min(1, "Current password is required"),

    newPassword: passwordRule,
});

const emailRule = z.string().trim().email("Please enter a valid email address");

const forgotPasswordSchema = z.object({
    email: emailRule
});

const verifyResetCodeSchema = z.object({
    email: emailRule,
    code: z.string().regex(/^\d{6}$/, "Code must be 6 digits")
});

const resetPasswordSchema = z.object({
    token: z.string().min(1, "Reset token is required"),
    newPassword: passwordRule
});

module.exports = {
    userSchema,
    loginSchema,
    changePasswordSchema,
    forgotPasswordSchema,
    verifyResetCodeSchema,
    resetPasswordSchema
};

