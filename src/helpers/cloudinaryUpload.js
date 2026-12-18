const cloudinary = require('../config/cloudinary');

// folder: where the file is kept in Cloudinary (products by default)
// resourceType: 'image' (default) or 'video'
const uploadToCloudinary = (fileBuffer, folder = 'aurelle/products', resourceType = 'image') => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: resourceType,
                timeout: 180000 // big videos need time
            },
            (error, result) => {
                if (error) {
                    return reject(error);
                }

                resolve({
                    url: result.secure_url,
                    public_id: result.public_id
                });
            }
        );

        uploadStream.end(fileBuffer);
    });
};

module.exports = uploadToCloudinary;
