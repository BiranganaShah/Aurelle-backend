
const wishlistService = require("../services/wishlistService");
const ServerError = require("../utils/serverError");

class WishlistController {

    // Get customer wishlist
    getWishlist = async (req, res, next) => {
        try {
            const userId = req.currentUserId;

            const wishlist = await wishlistService.getWishlist(userId);

            res.status(200).json({
                success: true,
                message: "Wishlist fetched successfully",
                data: wishlist
            });

        } catch (error) {
            next(error);
        }
    };

    // Add product to wishlist
    addToWishlist = async (req, res, next) => {
        try {
            const userId = req.currentUserId;
            const { productId } = req.body;

            if (!productId) {
                throw new ServerError("Product ID is required", 400);
            }

            const wishlist = await wishlistService.addToWishlist(
                userId,
                productId
            );

            res.status(200).json({
                success: true,
                message: "Product added to wishlist successfully",
                data: wishlist
            });

        } catch (error) {
            next(error);
        }
    };

    // Remove product from wishlist
    removeFromWishlist = async (req, res, next) => {
        try {
            const userId = req.currentUserId;
            const { productId } = req.params;

            const wishlist = await wishlistService.removeFromWishlist(
                userId,
                productId
            );

            res.status(200).json({
                success: true,
                message: "Product removed from wishlist successfully",
                data: wishlist
            });

        } catch (error) {
            next(error);
        }
    };

}

module.exports = new WishlistController();
