
const { Router } = require("express");
const wishlistController = require("../controller/wishlistController");
const authGuard = require("../middleware/authGuard");

const router = Router();

// Get customer wishlist
router.get("/", authGuard, wishlistController.getWishlist);

// Add product to wishlist
router.post("/", authGuard, wishlistController.addToWishlist);

// Remove product from wishlist
router.delete("/:productId", authGuard, wishlistController.removeFromWishlist);

module.exports = router;
