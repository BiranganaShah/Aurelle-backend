const { updateProductSchema, createProductSchema,updateProductPriceSchema,updateVariantStockSchema,productVariantSchema } = require("../schema/product");
const productService = require("../services/productService");
const ServerError = require("../utils/serverError");
const uploadToCloudinary = require("../helpers/cloudinaryUpload");

class ProductController {

    // Create product
    createProduct = async (req, res, next) => {
        try {
            const payload = createProductSchema.parse(req.body);

            const files = req.files || [];

            if (files.length === 0) {
                throw new ServerError(
                    "At least one product image is required",
                    400
                );
            }

            const images = await Promise.all(
                files.map(file => uploadToCloudinary(file.buffer))
            );

            const product = await productService.create({
                ...payload,
                images
            });

            res.status(201).json({
                success: true,
                message: "Product created successfully",
                data: product
            });

        } catch (error) {
            next(error);
        }
    };

    // Get all products
    getAllProducts = async (req, res, next) => {
        try {
            const products = await productService.getAll(req.query);
            

            res.status(200).json({
                success: true,
                message: "Products fetched successfully",
                data: products
            });

        } catch (error) {
            next(error);
        }
    };
    // Get single product by ID
getProductById = async (req, res, next) => {
    try {
        const product = await productService.getById(req.params.id);

        res.status(200).json({
            success: true,
            message: "Product fetched successfully",
            data: product
        });

    } catch (error) {
        next(error);
    }
};
    // Update product (name, description, category, price, discount price, keywords, visible or hidden)
updateProduct = async (req, res, next) => {
    try {
        const fields = updateProductSchema.parse(req.body);

        const product = await productService.update(req.params.id, fields);

        res.status(200).json({
            success: true,
            message: "Product updated successfully",
            data: product
        });

    } catch (error) {
        next(error);
    }
};
// Add photos to an existing product
addImages = async (req, res, next) => {
    try {
        const files = req.files || [];
        if (files.length === 0) {
            throw new ServerError("Please choose at least one photo", 400);
        }
        const uploaded = await Promise.all(files.map((file) => uploadToCloudinary(file.buffer)));
        const product = await productService.addImages(req.params.id, uploaded);
        res.status(201).json({ success: true, message: "Photos added", data: product });
    } catch (error) {
        next(error);
    }
};
deleteProduct = async (req, res, next) => {
    try {
        const data = await productService.deleteProduct(req.params.id);
        res.status(200).json({ success: true, message: "Product deleted", data });
    } catch (error) {
        next(error);
    }
};
removeImage = async (req, res, next) => {
    try {
        const product = await productService.removeImage(req.params.id, req.params.imageId);
        res.status(200).json({ success: true, message: "Photo removed", data: product });
    } catch (error) {
        next(error);
    }
};
setMainImage = async (req, res, next) => {
    try {
        const product = await productService.setMainImage(req.params.id, req.params.imageId);
        res.status(200).json({ success: true, message: "Main photo changed", data: product });
    } catch (error) {
        next(error);
    }
};
// Update individual variant stock
updateVariantStock = async (req, res, next) => {
    try {
        const { stock_quantity } = updateVariantStockSchema.parse(req.body);

        const product = await productService.updateVariantStock(
            req.params.id,
            req.params.variantId,
            stock_quantity
        );

        res.status(200).json({
            success: true,
            message: "Variant stock updated successfully",
            data: product
        });

    } catch (error) {
        next(error);
    }
};
// Add a new product variant
addVariant = async (req, res, next) => {
    try {
        const variantData = productVariantSchema.parse(req.body);

        const product = await productService.addVariant(
            req.params.id,
            variantData
        );

        res.status(201).json({
            success: true,
            message: "Product variant added successfully",
            data: product
        });

    } catch (error) {
        next(error);
    }
};
// Remove a product variant
removeVariant = async (req, res, next) => {
    try {
        const product = await productService.removeVariant(
            req.params.id,
            req.params.variantId
        );

        res.status(200).json({
            success: true,
            message: "Product variant removed successfully",
            data: product
        });

    } catch (error) {
        next(error);
    }
};

}

const productController = new ProductController();

module.exports = productController;
