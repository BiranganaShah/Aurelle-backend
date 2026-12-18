const cloudinary = require('cloudinary').v2;
const environments = require('./environment');

cloudinary.config({
    cloud_name: environments.cloudinaryCloudName,
    api_key: environments.cloudinaryApiKey,
    api_secret: environments.cloudinaryApiSecret,
    secure: true
});

module.exports = cloudinary;