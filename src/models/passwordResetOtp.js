const mongoose = require("mongoose");

const passwordResetOtpSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        // Only the hash of the 6 digit code is stored, never the code itself
        otpHash: {
            type: String,
            required: true,
        },

        // Wrong guesses so far (code is deleted after too many)
        attempts: {
            type: Number,
            default: 0,
        },

        // Set when the customer enters the correct code
        verifiedAt: {
            type: Date,
            default: null,
        },

        expiresAt: {
            type: Date,
            required: true,
        },
    },
    { timestamps: true }
);

// MongoDB removes expired documents automatically
passwordResetOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("PasswordResetOtp", passwordResetOtpSchema);
