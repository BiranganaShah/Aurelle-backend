const User = require("../models/userModal")
const RefreshToken = require("../models/refreshToken")
const PasswordResetOtp = require("../models/passwordResetOtp")
const ServerError = require('../utils/serverError')
const { generateAccessToken, generateVerificationToken, generateRefreshToken, verifyEmailVerificationToken,generatePasswordResetToken,verifyPasswordResetToken } = require("../utils/token")
const sendDynamicEmail = require('../helpers/mail/index')
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const pug = require('pug');
const environments = require("../config/environment");
const { parseExpireDays } = require('../utils/dateParser')
const hashToken = require('../utils/hashToken');

// Password reset OTP settings
const OTP_EXPIRY_MINUTES = 1;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;
const RESET_WINDOW_MINUTES = 2;

// userId is added so the same code for two users never gives the same hash
const hashOtp = (userId, otp) => hashToken(`${userId}:${otp}`);


// verifyAccessToken


// const cookies = new Cookies()
class AuthService {
    register = async (payload) => {
        const data = payload
        const existingUser = await User.findOne({
    email: payload.email
});

if (existingUser) {
    throw new ServerError("Email already exists", 409);
}

        const hashPassword = await bcrypt.hash(payload.password, 12);
        
        const newPayload = {
            ...payload, password: hashPassword
        }

        const newUser = await User.create(newPayload)

        // token
        
        const verificationToken = generateVerificationToken({
            id: newUser._id
        })

        const html = pug.renderFile('./src/helpers/template/verifyEmail.pug', {
            name: newUser.name,
            verificationUrl: `${environments.frontendVerifyUrl}?token=${verificationToken}`,
            expiryHours: 1
        });
        await sendDynamicEmail("", newUser.email, "Verify your AURELLE account", html);
       



        return {
           
            message: "user register successfully.plaese verify your email"
        }

    }
    verifyEmail = async (token) => {
    const decoded = verifyEmailVerificationToken(token);

    if (!decoded.id) {
        throw new ServerError("Invalid verification token", 401);
    }

    const user = await User.findById(decoded.id);

    if (!user) {
        throw new ServerError("User not found", 404);
    }

    if (user.isVerified) {
        throw new ServerError("Email is already verified", 409);
    }

    user.isVerified = true;
    await user.save();

    return true;
};
    
    login = async (payload) => {
        // 1. check user
        const user = await User.findOne({
            email: payload.email
        })
        if (!user) {
    throw new ServerError("Invalid email or password", 401);
}
       
        if (!user?.isVerified) {
            throw new ServerError("Please verify email", 401)
        }
        // 2. password verify
        const isVerifiedPassword =await bcrypt.compare(payload.password, user.password)
if (!isVerifiedPassword) {
    throw new ServerError("Invalid email or password", 401);
}
        
        if (user.isBlocked) {
            throw new ServerError("This account has been blocked. Please contact support.", 403)
        }

        /// token generate
        const accessToken = generateAccessToken({
            id: user._id
        })
        const refreshToken = generateRefreshToken({
            id: user._id
        })


        const tokenExp = parseExpireDays(environments.refreshTokenExpireTime)
        
        // [0]
        const expiresAt = new Date()
        expiresAt.setDate(
            expiresAt.getDate() + tokenExp
        )
        // save refresh token to db
        await RefreshToken.create({
            userId: user.id,
            tokenHash: hashToken(refreshToken),
            expiresAt
        })
        return {
    accessToken,
    refreshToken,
    user: {
        name: user.name,
        id: user?._id,
        email: user?.email,
        role: user.role
    }
}
     


    }

refresh = async (userId, token) => {
    const existingToken = await RefreshToken.findOneAndUpdate(
        {
            tokenHash: hashToken(token),
            userId,
            revokedAt: null,
            expiresAt: { $gt: new Date() }
        },
        {
            $set: { revokedAt: new Date() }
        },
        {
            new: false
        }
    );

    if (!existingToken) {
        throw new ServerError(
            "Invalid, expired, or already used refresh token",
            401
        );
    }

    const accessToken = generateAccessToken({
        id: userId
    });

    const refreshToken = generateRefreshToken({
        id: userId
    });

    const tokenExp = parseExpireDays(
        environments.refreshTokenExpireTime
    );

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + tokenExp);

    await RefreshToken.create({
        userId,
        tokenHash: hashToken(refreshToken),
        expiresAt
    });

    return {
        accessToken,
        refreshToken
    };
}

    logout = async (userId, token) => {
    if (!userId || !token) {
        return true;
    }

    await RefreshToken.updateOne(
        {
            userId,
            tokenHash: hashToken(token),
            revokedAt: null
        },
        {
            $set: { revokedAt: new Date() }
        }
    );

    return true;
};
    
me = async (userId) => {
    const user = await User.findById(userId)
        .select('-password -__v');

    if (!user) {
        throw new ServerError("User not found", 404);
    }

    return user;
};
    // Shared by changePassword and resetPassword
    #setNewPassword = async (user, newPassword) => {
        if (await bcrypt.compare(newPassword, user.password)) {
            throw new ServerError("New password must be different from current password", 400);
        }

        user.password = await bcrypt.hash(newPassword, 12);
        await user.save();

        // Log the user out of every device
        await RefreshToken.updateMany(
            { userId: user._id, revokedAt: null },
            { $set: { revokedAt: new Date() } }
        );
    };

forgotPassword = async (email) => {
    const user = await User.findOne({ email });

    // Same answer whether or not the email exists
    const genericResponse = {
        message: "a reset code has been sent."
    };

    if (!user) return genericResponse;

    // Do not send a new code if one was sent in the last minute
    const lastOtp = await PasswordResetOtp.findOne({ userId: user._id });
    if (lastOtp && Date.now() - lastOtp.createdAt.getTime() < OTP_RESEND_SECONDS * 1000) {
        return genericResponse;
    }

    // Only one active code per user
    await PasswordResetOtp.deleteMany({ userId: user._id });

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, "0");

    await PasswordResetOtp.create({
        userId: user._id,
        otpHash: hashOtp(user._id, otp),
        expiresAt: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000)
    });

    const html = pug.renderFile('./src/helpers/template/resetPassword.pug', {
        name: user.name,
        otp,
        expiryMinutes: OTP_EXPIRY_MINUTES
    });

    await sendDynamicEmail("", user.email, "Your AURELLE password reset code", html);

    return genericResponse;
};

// Step 2: customer enters the code from the email
verifyResetCode = async (email, code) => {
    const invalid = new ServerError("Invalid or expired code", 400);

    const user = await User.findOne({ email });
    if (!user) throw invalid;

    const otpDoc = await PasswordResetOtp.findOne({
        userId: user._id,
        expiresAt: { $gt: new Date() }
    });
    if (!otpDoc) throw invalid;

    if (otpDoc.attempts >= OTP_MAX_ATTEMPTS) {
        await otpDoc.deleteOne();
        throw new ServerError("Too many wrong attempts. Please request a new code.", 429);
    }

    if (otpDoc.otpHash !== hashOtp(user._id, code)) {
        otpDoc.attempts += 1;
        await otpDoc.save();
        throw invalid;
    }

    // Correct code: allow the password change for the next 15 minutes
    otpDoc.verifiedAt = new Date();
    otpDoc.expiresAt = new Date(Date.now() + RESET_WINDOW_MINUTES * 60 * 1000);
    await otpDoc.save();

    return {
        resetToken: generatePasswordResetToken({ id: user._id, purpose: "password-reset" })
    };
};

// Step 3: set the new password (needs the token returned by verifyResetCode)
resetPassword = async (token, newPassword) => {
    let decoded;

    try {
        decoded = verifyPasswordResetToken(token);
    } catch (error) {
        throw new ServerError("Reset session expired. Please start again.", 400);
    }

    if (!decoded.id || decoded.purpose !== "password-reset") {
        throw new ServerError("Invalid reset session", 400);
    }

    const otpDoc = await PasswordResetOtp.findOne({
        userId: decoded.id,
        verifiedAt: { $ne: null },
        expiresAt: { $gt: new Date() }
    });

    if (!otpDoc) {
        throw new ServerError("Reset session expired. Please start again.", 400);
    }

    const user = await User.findById(decoded.id);
    if (!user) {
        throw new ServerError("User not found", 404);
    }

    await this.#setNewPassword(user, newPassword);

    // Code is single use
    await PasswordResetOtp.deleteMany({ userId: user._id });

    return { message: "Password reset successfully" };
};

changePassword = async (userId, payload) => {
    const { currentPassword, newPassword } = payload;

    const user = await User.findById(userId);

    if (!user) {
        throw new ServerError("User not found", 404);
    }

    const isPasswordValid = await bcrypt.compare(
        currentPassword,
        user.password
    );

    if (!isPasswordValid) {
        throw new ServerError("Current password is incorrect", 400);
    }

    await this.#setNewPassword(user, newPassword);

    return {
        message: "Password changed successfully"
    };
};
    
}



const authService = new AuthService()


module.exports = authService
