const Product = require("../models/productModal");
const Category = require("../models/categoryModal");
const ServerError = require("../utils/serverError");
const cloudinary = require("../config/cloudinary");
const Order = require("../models/orderModal");
const Cart = require("../models/cartModal");
const Wishlist = require("../models/wishlistModal");
const Review = require("../models/reviewModal");
const destroyImages = require("../helpers/destroyImages");

const MAX_IMAGES = 5;

class ProductService {

    // Create product
    create = async (payload) => {

        const category = await Category.findById(payload.category_id);

        if (!category || !category.is_active) {
            throw new ServerError("Invalid or inactive category", 400);
        }

        // Check SKU if provided
        if (payload.sku) {
            const existingProduct = await Product.findOne({
                sku: payload.sku
            });

            if (existingProduct) {
                throw new ServerError("Product SKU already exists", 409);
            }
        }

        // Calculate total stock from variants
if (payload.variants && payload.variants.length > 0) {
    payload.stock_quantity = payload.variants.reduce(
        (total, variant) => total + variant.stock_quantity,
        0
    );
}

const product = await Product.create(payload);

        return product;
    };
    

getAll = async (filters) => {

    const query = {
        is_active: true
    };

    // Search by product name
    if (filters.search) {
    const searchTerms = filters.search.trim().split(/\s+/);

    query.$and = searchTerms.map((term) => {
        const escapedTerm = term.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
        );

        const regex = new RegExp(escapedTerm, "i");

        return {
            $or: [
                { name: regex },
                { description: regex },
                { keywords: regex }
            ]
        };
    });
}
   

    // Filter by category
    if (filters.category) {
        query.category_id = filters.category;
    }

    // Sorting
    let sortOption = { createdAt: -1 };

    if (filters.sort === "price_low") {
        sortOption = { price: 1 };
    } else if (filters.sort === "price_high") {
        sortOption = { price: -1 };
    }

    let finder = Product.find(query)
        .populate("category_id", "name")
        .sort(sortOption);

    // optional: only the first N products (for example the 4 newest on the home page)
    const limit = Number(filters.limit);
    if (Number.isInteger(limit) && limit > 0) {
        finder = finder.limit(Math.min(limit, 50));
    }

    return await finder;
};
// Get single product by ID
getById = async (id) => {
    const product = await Product.findOne({
        _id: id,
        is_active: true
    }).populate("category_id", "name");

    if (!product) {
        throw new ServerError("Product not found", 404);
    }

    return product;
};
// ---- photos ----
// add new photos (already uploaded to cloudinary); a product can have 5 photos at most
addImages = async (id, uploaded) => {
    const product = await Product.findById(id);
    if (!product) {
        throw new ServerError("Product not found", 404);
    }
    if (product.images.length + uploaded.length > MAX_IMAGES) {
        throw new ServerError(`A product can have ${MAX_IMAGES} photos at most`, 400);
    }
    product.images.push(...uploaded);
    await product.save();
    return await product.populate("category_id", "name");
};
   // Delete a product for good. (Hide it instead when you may want it back.)
    deleteProduct = async (id) => {
        const product = await Product.findById(id);
        if (!product) {
            throw new ServerError("Product not found", 404);
        }

        // paid orders that are not finished yet still need this product
        const open = await Order.countDocuments({
            "items.product_id": product._id,
            payment_status: "PAID",
            order_status: { $nin: ["DELIVERED", "CANCELLED"] },
        });
        if (open > 0) {
            throw new ServerError(
                `${open} paid order${open === 1 ? " is" : "s are"} still waiting to be delivered with this product. Finish or cancel ${open === 1 ? "it" : "them"} first, or hide the product instead.`,
                400
            );
        }

        const everOrdered = await Order.exists({ "items.product_id": product._id });
        const publicIds = product.images.map((image) => image.public_id).filter(Boolean);
        // the photos customers added to the reviews of this product
        const reviewPhotos = (await Review.find({ product_id: product._id }).select("images")).flatMap((r) => r.images);
        // the product leaves the carts, wishlists and reviews of the customers
        await Promise.all([
            Cart.updateMany({ "items.product_id": product._id }, { $pull: { items: { product_id: product._id } } }),
            Wishlist.updateMany({ products: product._id }, { $pull: { products: product._id } }),
            Review.deleteMany({ product_id: product._id }),
        ]);

        await product.deleteOne();
                await destroyImages(reviewPhotos);

        // old orders still show the photo of the product, so the photos stay when it was ever ordered
        if (!everOrdered) {
            for (const publicId of publicIds) {
                try {
                    await cloudinary.uploader.destroy(publicId);
                } catch (error) {
                    console.log("Could not delete photo from cloudinary:", error.message);
                }
            }
        }

        return { deleted: true, photos_kept: Boolean(everOrdered) };
    };

// remove a photo (a product must always keep at least one)
removeImage = async (id, imageId) => {
    const product = await Product.findById(id);
    if (!product) {
        throw new ServerError("Product not found", 404);
    }
    const image = product.images.id(imageId);
    if (!image) {
        throw new ServerError("Photo not found", 404);
    }
    if (product.images.length <= 1) {
        throw new ServerError("A product must keep at least one photo", 400);
    }
    const publicId = image.public_id;
    image.deleteOne();
    await product.save();

    // delete the file from cloudinary too (if it fails the product is still fine)
    try {
        await cloudinary.uploader.destroy(publicId);
    } catch (error) {
        console.log("Could not delete photo from cloudinary:", error.message);
    }
    return await product.populate("category_id", "name");
};

// make a photo the main (first) photo
setMainImage = async (id, imageId) => {
    const product = await Product.findById(id);
    if (!product) {
        throw new ServerError("Product not found", 404);
    }
    const index = product.images.findIndex((img) => String(img._id) === String(imageId));
    if (index === -1) {
        throw new ServerError("Photo not found", 404);
    }
    if (index > 0) {
        const [picked] = product.images.splice(index, 1);
        product.images.unshift(picked);
        await product.save();
    }
    return await product.populate("category_id", "name");
};

// Update product details (only the fields that are sent)
update = async (id, fields) => {
    const product = await Product.findById(id);
    if (!product) {
        throw new ServerError("Product not found", 404);
    }

    if (fields.category_id) {
        const category = await Category.findById(fields.category_id);
        if (!category || !category.is_active) {
            throw new ServerError("Invalid or inactive category", 400);
        }
    }

    // the discount must always be lower than the price, also when only one of them changes
    const price = fields.price ?? product.price;
    const discount = fields.discount_price !== undefined ? fields.discount_price : product.discount_price;
    if (discount !== null && discount !== undefined && discount >= price) {
        throw new ServerError("Discount price must be lower than regular price", 400);
    }

    Object.assign(product, fields);
    await product.save();
    return await product.populate("category_id", "name");
};
// Update product price
updatePrice = async (id, price) => {

    const product = await Product.findByIdAndUpdate(
        id,
        { price },
        {
            new: true,
            runValidators: true
        }
    );

    if (!product) {
        throw new ServerError("Product not found", 404);
    }

    return product;
};
// Update individual variant stock
updateVariantStock = async (productId, variantId, stock_quantity) => {

    const product = await Product.findById(productId);

    if (!product) {
        throw new ServerError("Product not found", 404);
    }

    const variant = product.variants.id(variantId);

    if (!variant) {
        throw new ServerError("Product variant not found", 404);
    }

    // Update selected variant stock
    variant.stock_quantity = stock_quantity;

    // Recalculate total product stock
    product.stock_quantity = product.variants.reduce(
        (total, item) => total + item.stock_quantity,
        0
    );

    await product.save();

    return product;
};
// Add a new product variant
addVariant = async (productId, variantData) => {

    const product = await Product.findById(productId);

    if (!product) {
        throw new ServerError("Product not found", 404);
    }

    // Check duplicate colour-size combination
    const exists = product.variants.some(variant =>
        variant.color_name.toLowerCase() === variantData.color_name.toLowerCase() &&
        variant.size.toLowerCase() === variantData.size.toLowerCase()
    );

    if (exists) {
        throw new ServerError(
            "This color and size combination already exists",
            409
        );
    }

    // Add new variant
    product.variants.push(variantData);

    // Recalculate total stock
    product.stock_quantity = product.variants.reduce(
        (total, variant) => total + variant.stock_quantity,
        0
    );

    await product.save();

    return product;
};
// Remove a product variant
removeVariant = async (productId, variantId) => {

    const product = await Product.findById(productId);

    if (!product) {
        throw new ServerError("Product not found", 404);
    }

    const variant = product.variants.id(variantId);

    if (!variant) {
        throw new ServerError("Product variant not found", 404);
    }

    // Remove selected variant
    variant.deleteOne();

    // Recalculate total stock
    product.stock_quantity = product.variants.reduce(
        (total, item) => total + item.stock_quantity,
        0
    );

    await product.save();

    return product;
};

    

}

const productService = new ProductService();

module.exports = productService;
