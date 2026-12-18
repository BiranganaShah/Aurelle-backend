const { ZodError } = require("zod");
const multer = require("multer");

const {
    JsonWebTokenError,
    TokenExpiredError,
    NotBeforeError,
} = require("jsonwebtoken");
const ServerError = require("./serverError");

const errorHandler = (err, req, res, next) => {
    console.log("Error:", err);

    // 1. Multer errors
    if (err instanceof multer.MulterError) {
        const messages = {
            LIMIT_FILE_SIZE: 'File is too large',
            LIMIT_FILE_COUNT: 'Too many files uploaded',
            LIMIT_UNEXPECTED_FILE: 'Unexpected file field',
        }
        return res.status(400).json({
            success: false,
            message: messages[err.code] || err.message,
        })
    }

    if (err.message === 'Only JPG and PNG files are allowed') {
        return res.status(400).json({
            success: false,
            message: err.message,
        })
    }

    // 2. Zod validation error
    if (err instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: err.issues?.[0]?.message || "Validation failed",
            errors: err.issues,
        });
    }


    // 2. JWT token expired
    if (err instanceof TokenExpiredError) {
        return res.status(401).json({
            success: false,
            message: "Authentication token has expired",
status_message: "TOKEN_EXPIRED"
           
        });
    }

    // 3. JWT token not active yet
    if (err instanceof NotBeforeError) {
        return res.status(401).json({
            success: false,
            message: "Authentication token is not active yet"
           
        });
    }

    // 4. Invalid JWT
    if (err instanceof JsonWebTokenError) {
        return res.status(401).json({
            success: false,
            message: "Invalid authentication token"
           
        });
    }

    // MongoDB duplicate key
    if (err.code === 11000) {
        const field = Object.keys(err.keyValue || {})[0] || 'field'
        return res.status(409).json({
            success: false,
            message: `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`,
        })
    }

    // 2. Your custom server/application error
    if (err instanceof ServerError) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
        });
    }

    // 3. Other errors - handle later
    return res.status(500).json({
        success: false,
        message: "Internal server error",
    });

    // 
};

module.exports = errorHandler;
