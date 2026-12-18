const Wishlist = require("../models/wishlistModal");
const Product = require("../models/productModal");

class WishlistService {

    // Get customer wishlist
    getWishlist = async (userId) => {
        let wishlist = await Wishlist.findOne({
            user_id: userId
        }).populate("products");

        if (!wishlist) {
            wishlist = await Wishlist.create({
                user_id: userId,
                products: []
            });
        }

        return wishlist;
    };

    // Add product to wishlist
    addToWishlist = async (userId, productId) => {
        const product = await Product.findOne({
            _id: productId,
            is_active: true
        });

        if (!product) {
            throw new Error("Product not found");
        }

        let wishlist = await Wishlist.findOne({
            user_id: userId
        });

        if (!wishlist) {
            wishlist = await Wishlist.create({
                user_id: userId,
                products: []
            });
        }

        if (wishlist.products.some(
            (id) => id.toString() === productId
        )) {
            return wishlist;
        }

        wishlist.products.push(productId);

        await wishlist.save();

        return Wishlist.findById(wishlist._id)
            .populate("products");
    };

    // Remove product from wishlist
    removeFromWishlist = async (userId, productId) => {
        const wishlist = await Wishlist.findOne({
            user_id: userId
        });

        if (!wishlist) {
            throw new Error("Wishlist not found");
        }

        wishlist.products = wishlist.products.filter(
            (id) => id.toString() !== productId
        );

        await wishlist.save();

        return Wishlist.findById(wishlist._id)
            .populate("products");
    };
}

module.exports = new WishlistService();
