const { Router } = require("express");
const adminController = require("../controller/adminController");
const authGuard = require("../middleware/authGuard");
const { isAdmin } = require("../middleware/rbac");
const imageUploader = require("../middleware/productUploader");
const storyUploader = require("../middleware/storyUploader");

const router = Router();

// a hero banner has a desktop photo and an optional phone photo
const campaignFiles = imageUploader.fields([
    { name: "image", maxCount: 1 },
    { name: "mobile_image", maxCount: 1 },
]);

// everything here is for the admin only
router.use(authGuard, isAdmin);

router.get("/stats", adminController.getStats);
router.get("/dashboard", adminController.getDashboard);
router.get("/orders", adminController.listOrders);
router.get("/customers", adminController.listCustomers);
router.get("/customers/export", adminController.exportCustomers);
router.get("/customers/:id", adminController.getCustomer);
router.patch("/customers/:id", adminController.updateCustomer);
router.get("/products", adminController.listProducts);

router.get("/categories", adminController.listCategories);
router.patch("/categories/:id", adminController.updateCategory);
router.delete("/categories/:id", adminController.deleteCategory);

router.post("/discounts", adminController.bulkDiscount);

router.get("/newsletter", adminController.listSubscribers);
router.get("/newsletter/export", adminController.exportSubscribers);
router.delete("/orders/cancelled", adminController.clearCancelledOrders);
router.delete("/orders/:id", adminController.deleteOrder);
router.post("/orders/:id/check-payment", adminController.checkPayment);
router.post("/orders/:id/refund-items", adminController.refundOrderItems);

router.get("/reviews", adminController.listReviews);
router.patch("/reviews/:id/hidden", adminController.setReviewHidden);
router.delete("/reviews/:id", adminController.deleteReview);

// hero banners (one optional photo) and stories (optional photo and video)
router.get("/campaigns", adminController.listCampaigns);
router.post("/campaigns", campaignFiles, adminController.createCampaign);
router.patch("/campaigns/reorder", adminController.reorderCampaigns);
router.post("/campaigns/:id/duplicate", adminController.duplicateCampaign);
router.patch("/campaigns/:id", campaignFiles, adminController.updateCampaign);
router.delete("/campaigns/:id", adminController.deleteCampaign);

router.get("/stories", adminController.listStories);
router.post("/stories", storyUploader, adminController.createStory);
router.patch("/stories/:id", storyUploader, adminController.updateStory);
router.delete("/stories/:id", adminController.deleteStory);

router.get("/coupons", adminController.listCoupons);
router.get("/coupons/summary", adminController.couponSummary);
router.post("/coupons", adminController.createCoupon);
router.patch("/coupons/:id", adminController.updateCoupon);
router.post("/coupons/:id/email", adminController.emailCoupon);
router.delete("/coupons/:id", adminController.deleteCoupon);
router.get("/reports", adminController.getReport);
router.get("/reports/export", adminController.exportReport);
module.exports = router;
