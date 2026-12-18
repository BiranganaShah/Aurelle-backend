const multer = require("multer");
const ServerError = require("../utils/serverError");

const fileFilter = (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new ServerError("Only JPG, PNG and WEBP photos are allowed", 400), false);
    }
};

// photos of a review are kept in memory and then sent to Cloudinary: 3 photos, 5 MB each
const reviewUploader = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 3,
    },
});

module.exports = reviewUploader;