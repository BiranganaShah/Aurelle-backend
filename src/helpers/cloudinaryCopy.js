const cloudinary = require("../config/cloudinary");

// Make a separate copy of a photo that is already in Cloudinary (used when a hero banner is duplicated).
// Each copy has its own public_id, so deleting one banner never removes the photo of the other.
const copyToCloudinary = async (image, folder) => {
    if (!image?.url) return { url: "", public_id: "" };

    const result = await cloudinary.uploader.upload(image.url, { folder });
    return { url: result.secure_url, public_id: result.public_id };
};

module.exports = copyToCloudinary;
