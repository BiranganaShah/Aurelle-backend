const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const environments = require("../config/environment");

// Generate access token
const generateAccessToken = (payload) => {
    return jwt.sign(
        payload,
        environments.jwtAccessSecret,
        {
            expiresIn: environments.accessTokenExpireTime,
            algorithm: "HS256"
        }
    );
};

// Generate refresh token
const generateRefreshToken = (payload) => {
    return jwt.sign(payload, environments.jwtRefreshSecret, {
        expiresIn: environments.refreshTokenExpireTime,
        algorithm: "HS256",
        jwtid: crypto.randomUUID()
    });
};


// Generate email verification token
const generateVerificationToken = (payload) => {
    return jwt.sign(
        payload,
        environments.jwtVerificationSecret,
        {
            expiresIn: environments.verificationTokenExpireTime,
            algorithm: "HS256"
        }
    );
};
const generatePasswordResetToken = (payload) => {
    return jwt.sign(
        payload,
        environments.jwtVerificationSecret,
        {
            expiresIn: "15m",
            algorithm: "HS256"
        }
    );
};

// Verify access token
const verifyAccessToken = (token) => {
    return jwt.verify(
        token,
        environments.jwtAccessSecret,
        { algorithms: ["HS256"] }
    );
};

// Verify refresh token
const verifyRefreshToken = (token) => {
    return jwt.verify(
        token,
        environments.jwtRefreshSecret,
        { algorithms: ["HS256"] }
    );
};

// Verify email verification token
const verifyEmailVerificationToken = (token) => {
    return jwt.verify(
        token,
        environments.jwtVerificationSecret,
        { algorithms: ["HS256"] }
    );
};
const verifyPasswordResetToken = (token) => {
    return jwt.verify(
        token,
        environments.jwtVerificationSecret,
        { algorithms: ["HS256"] }
    );
};

module.exports = {
    generateAccessToken,
    generateRefreshToken,
    generateVerificationToken,
    verifyEmailVerificationToken,
    verifyAccessToken,
    verifyRefreshToken,
    generatePasswordResetToken,
verifyPasswordResetToken
};

