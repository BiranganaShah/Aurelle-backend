const Cart = require("../models/cartModal");
const Product = require("../models/productModal");

class CartService {

    // Get user's cart
    getCart = async (userId) => {
        let cart = await Cart.findOne({ user_id: userId })
            .populate("items.product_id");

        if (!cart) {
            cart = await Cart.create({
                user_id: userId,
                items: []
            });
        }

        return cart;
    };

    // Add product to cart
    addToCart = async (userId, productId, variantId, quantity = 1) => {

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Quantity must be at least 1");
        }

        const product = await Product.findOne({
            _id: productId,
            is_active: true
        });

        if (!product) {
            throw new Error("Product not found");
        }

        const hasVariants = product.variants && product.variants.length > 0;

        let variant = null;
        let availableStock = product.stock_quantity;

        if (hasVariants) {
            if (!variantId) {
                throw new Error("Please select a product variant");
            }

            variant = product.variants.id(variantId);

            if (!variant) {
                throw new Error("Product variant not found");
            }

            availableStock = variant.stock_quantity;
        } else if (variantId) {
            throw new Error("This product does not have variants");
        }

        if (availableStock < quantity) {
            throw new Error("Insufficient stock available");
        }

        let cart = await Cart.findOne({ user_id: userId });

        if (!cart) {
            cart = await Cart.create({
                user_id: userId,
                items: []
            });
        }

        const existingItem = cart.items.find((item) => {
            const sameProduct =
                item.product_id.toString() === productId.toString();

            const sameVariant = variant
                ? item.variant_id?.toString() === variantId.toString()
                : !item.variant_id;

            return sameProduct && sameVariant;
        });

        if (existingItem) {
            const newQuantity = existingItem.quantity + quantity;

            if (newQuantity > availableStock) {
                throw new Error("Insufficient stock available");
            }

            existingItem.quantity = newQuantity;
        } else {
            cart.items.push({
                product_id: productId,
                variant_id: variant ? variant._id : null,
                quantity
            });
        }

        await cart.save();

        return Cart.findById(cart._id)
            .populate("items.product_id");
    };

    // Update cart item quantity
    updateQuantity = async (userId, productId, variantId, quantity) => {

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Quantity must be at least 1");
        }

        const cart = await Cart.findOne({ user_id: userId });

        if (!cart) {
            throw new Error("Cart not found");
        }

        const item = cart.items.find((item) => {
            const sameProduct =
                item.product_id.toString() === productId.toString();

            const sameVariant = variantId
                ? item.variant_id?.toString() === variantId.toString()
                : !item.variant_id;

            return sameProduct && sameVariant;
        });

        if (!item) {
            throw new Error("Cart item not found");
        }

        const product = await Product.findOne({
            _id: productId,
            is_active: true
        });

        if (!product) {
            throw new Error("Product not found");
        }

        const hasVariants = product.variants && product.variants.length > 0;

        let availableStock = product.stock_quantity;

        if (hasVariants) {
            if (!variantId) {
                throw new Error("Product variant not found");
            }

            const variant = product.variants.id(variantId);

            if (!variant) {
                throw new Error("Product variant not found");
            }

            availableStock = variant.stock_quantity;
        } else if (variantId) {
            throw new Error("This product does not have variants");
        }

        if (quantity > availableStock) {
            throw new Error("Insufficient stock available");
        }

        item.quantity = quantity;

        await cart.save();

        return Cart.findById(cart._id)
            .populate("items.product_id");
    };

    // Remove item from cart
    removeFromCart = async (userId, productId, variantId) => {

        const cart = await Cart.findOne({ user_id: userId });

        if (!cart) {
            throw new Error("Cart not found");
        }

        const sameItem = (item) => {
            const sameProduct =
                item.product_id.toString() === productId.toString();

            const sameVariant = variantId
                ? item.variant_id?.toString() === variantId.toString()
                : !item.variant_id;

            return sameProduct && sameVariant;
        };

        const itemExists = cart.items.some(sameItem);

        if (!itemExists) {
            throw new Error("Cart item not found");
        }

        cart.items = cart.items.filter((item) => !sameItem(item));

        await cart.save();

        return Cart.findById(cart._id)
            .populate("items.product_id");
    };
}

module.exports = new CartService();
