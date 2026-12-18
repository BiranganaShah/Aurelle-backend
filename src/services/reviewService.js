const mongoose = require("mongoose");
const Review = require("../models/reviewModal");
const Order = require("../models/orderModal");
const ServerError = require("../utils/serverError");
const uploadToCloudinary = require("../helpers/cloudinaryUpload");
const destroyImages = require("../helpers/destroyImages");

const MAX_PHOTOS = 3;

class ReviewService {
    async canReviewProduct(userId, productId) {
        const deliveredOrder = await Order.findOne({
            user_id: userId,
            order_status: "DELIVERED",
            "items.product_id": productId,
        });

        return !!deliveredOrder;
    }

    // files: the photos of the review (from the upload), at most 3
    async createReview(userId, reviewData, files = []) {
        const { product_id, rating, comment } = reviewData;

        if (files.length > MAX_PHOTOS) {
            throw new ServerError(`You can add up to ${MAX_PHOTOS} photos.`, 400);
        }

        // Check whether the customer has received this product
        const deliveredOrder = await Order.findOne({
            user_id: userId,
            order_status: "DELIVERED",
            "items.product_id": product_id,
        });

        if (!deliveredOrder) {
            throw new Error("You can review only products you have received.");
        }

        // the photos are uploaded only after the customer is known to be allowed to review
        const results = await Promise.allSettled(
            files.map((file) => uploadToCloudinary(file.buffer, "aurelle/reviews"))
        );
        const images = results.filter((r) => r.status === "fulfilled").map((r) => r.value);

        if (images.length !== files.length) {
            await destroyImages(images); // do not leave half of the photos in Cloudinary
            throw new ServerError("We could not upload your photos. Please try again.", 502);
        }

        try {
            return await Review.create({
                user_id: userId,
                product_id,
                rating,
                comment,
                images,
            });
        } catch (error) {
            await destroyImages(images);
            throw error;
        }
    }

    async getProductReviews(productId) {
        const reviews = await Review.find({ product_id: productId, is_hidden: { $ne: true } })
            .populate("user_id", "name")
            .sort({ createdAt: -1 });

        return reviews;
    }

    async getProductRatingSummary(productId) {
        const summary = await Review.aggregate([
            {
                $match: {
                    product_id: new mongoose.Types.ObjectId(productId),
                    is_hidden: { $ne: true },
                },
            },
            {
                $group: {
                    _id: "$product_id",
                    averageRating: { $avg: "$rating" },
                    totalReviews: { $sum: 1 },
                },
            },
        ]);

        return summary[0] || {
            averageRating: 0,
            totalReviews: 0,
        };
    }
}

const reviewService = new ReviewService();

module.exports = reviewService;
