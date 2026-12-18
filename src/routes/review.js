const { Router } = require("express");
const reviewController = require("../controller/reviewController");
const authGuard = require("../middleware/authGuard");
const reviewUploader = require("../middleware/reviewUploader");

const reviewRoutes = Router();
reviewRoutes.post("/", authGuard, reviewUploader.array("images", 3), reviewController.createReview);

// Check whether logged-in customer can review
reviewRoutes.get(
    "/eligibility/:productId",
    authGuard,
    reviewController.canReviewProduct
);

// Product reviews
reviewRoutes.get(
    "/summary/:productId",
    reviewController.getProductRatingSummary
);

reviewRoutes.get(
    "/:productId",
    reviewController.getProductReviews
);

module.exports = reviewRoutes;

