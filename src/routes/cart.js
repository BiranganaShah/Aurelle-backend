const { Router } = require("express");
const cartController = require("../controller/cartController");
const authGuard = require("../middleware/authGuard");

const router = Router();

// Get cart
router.get("/", authGuard, cartController.getCart);

// Add product to cart
router.post("/", authGuard, cartController.addToCart);

// Update quantity
router.patch("/quantity", authGuard, cartController.updateQuantity);

// Remove product from cart
router.delete("/remove", authGuard, cartController.removeFromCart);

module.exports = router;
