const { Router } = require("express");
const homeService = require("../services/homeService");

const router = Router();

const send = (fn) => async (req, res, next) => {
    try {
        res.status(200).json({ success: true, data: await fn(req) });
    } catch (error) {
        next(error);
    }
};

// public: numbers for the home and about pages
router.get("/stats", send(() => homeService.getStats()));
// public: a few good reviews for the home page
router.get("/reviews", send((req) => homeService.getReviews(req.query.limit)));

module.exports = router;
