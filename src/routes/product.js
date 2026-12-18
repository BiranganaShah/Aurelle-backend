const { Router } = require('express');
const productController = require('../controller/productController');
const authGuard = require('../middleware/authGuard');
const { isAdmin } = require('../middleware/rbac');
const productUploader = require('../middleware/productUploader');

const productRoutes = Router();
// Get all active products (public)
productRoutes.get(
    '/',
    productController.getAllProducts
);
// Get single active product by ID
productRoutes.get(
    '/:id',
    productController.getProductById
);

productRoutes.post(
    '/',
    authGuard,
    isAdmin,
    productUploader.array('images', 5),
    productController.createProduct
);
productRoutes.put(
    '/:id',
    authGuard,
    isAdmin,
    productController.updateProduct
);
// Photos: add, remove, make main
productRoutes.post('/:id/images', authGuard, isAdmin, productUploader.array('images', 5), productController.addImages);
productRoutes.delete('/:id/images/:imageId', authGuard, isAdmin, productController.removeImage);
productRoutes.put('/:id/images/:imageId/main', authGuard, isAdmin, productController.setMainImage);
// Update individual variant stock
productRoutes.put(
    '/:id/variants/:variantId/stock',
    authGuard,
    isAdmin,
    productController.updateVariantStock
);
// Add a new product variant
productRoutes.post(
    '/:id/variants',
    authGuard,
    isAdmin,
    productController.addVariant
);
// Remove a product variant
productRoutes.delete(
    '/:id/variants/:variantId',
    authGuard,
    isAdmin,
    productController.removeVariant
);
productRoutes.delete(
    '/:id',
    authGuard,
    isAdmin,
    productController.deleteProduct
);

module.exports = productRoutes;
