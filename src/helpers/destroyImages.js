const cloudinary = require("../config/cloudinary");

// Delete photos from Cloudinary. A failure is only logged, it must never break the main work.
// resourceType: "image" (default) or "video"
const destroyImages = async (images = [], resourceType = "image") => {
    for (const image of images) {
        if (!image?.public_id) continue;

        try {
            await cloudinary.uploader.destroy(image.public_id, { resource_type: resourceType });
        } catch (error) {
            console.log("Could not delete photo from cloudinary:", error.message);
        }
    }
};

module.exports = destroyImages;