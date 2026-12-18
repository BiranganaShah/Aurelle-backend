const multer = require("multer");

const MAX_VIDEO_MB = 40;

const allowed = {
    image: ["image/jpeg", "image/png", "image/webp"],
    video: ["video/mp4", "video/webm"],
};

// one optional photo (image) and one optional video (video) for a story
const storyUploader = multer({
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
        if (allowed[file.fieldname]?.includes(file.mimetype)) return cb(null, true);

        cb(new Error(file.fieldname === "video" ? "Only MP4 or WebM videos are allowed" : "Only JPG, PNG, and WEBP images are allowed"), false);
    },
    limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024, files: 2 },
}).fields([
    { name: "image", maxCount: 1 },
    { name: "video", maxCount: 1 },
]);

module.exports = storyUploader;
