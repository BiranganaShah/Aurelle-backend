
const cartService = require("../services/cartService");

class CartController {

    // Get cart
    getCart = async (req, res, next) => {
        try {
            const cart = await cartService.getCart(req.currentUserId);

            res.status(200).json({
                success: true,
                message: "Cart fetched successfully",
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };

    // Add to cart
    addToCart = async (req, res, next) => {
        try {
            const { productId, variantId, quantity } = req.body;

            const cart = await cartService.addToCart(
                req.currentUserId,
                productId,
                variantId,
                quantity
            );

            res.status(200).json({
                success: true,
                message: "Product added to cart successfully",
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };

    // Update cart quantity
    updateQuantity = async (req, res, next) => {
        try {
            const { productId, variantId, quantity } = req.body;

            const cart = await cartService.updateQuantity(
                req.currentUserId,
                productId,
                variantId,
                quantity
            );

            res.status(200).json({
                success: true,
                message: "Cart quantity updated successfully",
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };

    // Remove item from cart
    removeFromCart = async (req, res, next) => {
        try {
            const { productId, variantId } = req.body;

            const cart = await cartService.removeFromCart(
                req.currentUserId,
                productId,
                variantId
            );

            res.status(200).json({
                success: true,
                message: "Product removed from cart successfully",
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };


}

module.exports = new CartController();
