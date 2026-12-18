const reviewService = require("../services/reviewService");
const { createReviewSchema } = require("../schema/review");

class ReviewController {

    createReview = async (req, res, next) => {
        try {
            const payload = req.body;

            const validatedData = createReviewSchema.parse(payload);

            const userId = req.currentUserId;
            const review = await reviewService.createReview(
                userId,
                validatedData,
                req.files || []
            );
           

            res.status(201).json({
                success: true,
                message: "Review submitted successfully.",
                data: review,
            });

        } catch (error) {
            next(error);
        }
    };
    getProductReviews = async (req, res, next) => {
    try {
        const { productId } = req.params;

        const reviews = await reviewService.getProductReviews(productId);

        res.json({
            success: true,
            message: "Product reviews fetched successfully.",
            data: reviews,
        });

    } catch (error) {
        next(error);
    }
};
getProductRatingSummary = async (req, res, next) => {
    try {
        const { productId } = req.params;

        const summary = await reviewService.getProductRatingSummary(
            productId
        );

        res.json({
            success: true,
            message: "Product rating summary fetched successfully.",
            data: summary,
        });

    } catch (error) {
        next(error);
    }
};
canReviewProduct = async (req, res, next) => {
    try {
        const { productId } = req.params;
        const userId = req.currentUserId;

        const canReview = await reviewService.canReviewProduct(
            userId,
            productId
        );

        res.json({
            success: true,
            message: "Review eligibility checked successfully.",
            data: { canReview },
        });

    } catch (error) {
        next(error);
    }
};

}

module.exports = new ReviewController();