const couponService = require("../services/couponService");

class CouponController {
    async validate(req, res, next) {
        try {
            const result = await couponService.previewForCart(req.currentUserId, req.body?.code);

            return res.status(200).json({
                success: true,
                message: "Coupon applied.",
                data: result,
            });
        } catch (error) {
            next(error);
        }
    }
        // public: no login needed
    async promo(req, res, next) {
        try {
            const data = await couponService.getPromo(req.currentUserId);

            return res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    }

    async offers(req, res, next) {
        try {
            const data = await couponService.getProductOffers(req.currentUserId);

            return res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    }
}

module.exports = new CouponController();
