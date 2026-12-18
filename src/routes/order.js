const { Router } = require("express");
const orderController = require("../controller/orderController");
const authGuard = require("../middleware/authGuard");
const { isAdmin } = require("../middleware/rbac");
const router = Router();

// Place order
router.post("/", authGuard, orderController.createOrder);
// Get logged-in customer's orders
router.get("/my-orders", authGuard, orderController.getMyOrders);
// Admin: Update order status and delivery details
router.patch(
    "/:orderId/status",
    authGuard,
    isAdmin,
    orderController.updateOrderStatus
);
router.get("/:orderId", authGuard, orderController.getOrderById);
// Open the Stripe page again for an unpaid order
router.post("/:orderId/pay", authGuard, orderController.payOrder);
// Check the payment with Stripe after the customer comes back
router.post("/:orderId/verify-payment", authGuard, orderController.verifyPayment);
router.patch("/:orderId/cancel", authGuard, orderController.cancelMyOrder);

module.exports = router;
