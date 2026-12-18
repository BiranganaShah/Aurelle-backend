const { Router } = require("express");
const couponController = require("../controller/couponController");
const authGuard = require("../middleware/authGuard");
const optionalAuth = require("../middleware/optionalAuth");

const router = Router();

// checkout page: check a code against the logged-in customer's cart
router.post("/validate", authGuard, couponController.validate);
// public: the code shown in the website banner
router.get("/promo", optionalAuth, couponController.promo);
// public: offers on selected products (shown on product cards and pages)
router.get("/offers", optionalAuth, couponController.offers);

module.exports = router;
