const { Router } = require('express')
const authRoutes = require('./auth')
const userRoutes = require('./user')
const categoryRoutes = require('./category')
const productRoutes = require('./product');
const wishlistRoutes = require('./wishlist')
const cartRoutes = require("./cart");
const orderRoutes=require('./order');
const reviewRoutes=require('./review')
const supportRoutes = require("./support");
const newsletterRoutes = require("./newsletter");
const couponRoutes = require("./coupon");
const homeRoutes = require("./home");
const contentRoutes = require("./content");
const adminRoutes = require("./admin");
const router = Router()



// all routes 
router.use("/auth", authRoutes)
router.use("/user", userRoutes)
router.use("/category", categoryRoutes)
router.use("/product",productRoutes)
router.use("/wishlist",wishlistRoutes)
router.use("/cart",cartRoutes)
router.use("/order", orderRoutes)
router.use("/review",reviewRoutes)
router.use("/support",supportRoutes)
router.use("/newsletter",newsletterRoutes)

router.use("/coupon", couponRoutes);
router.use("/content", contentRoutes);
router.use("/home", homeRoutes);
router.use("/admin", adminRoutes)






module.exports = router
