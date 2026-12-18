const { Router } = require("express");
const contentService = require("../services/contentService");
const optionalAuth = require("../middleware/optionalAuth");

const router = Router();

const send = (fn) => async (req, res, next) => {
    try {
        res.status(200).json({ success: true, data: await fn(req) });
    } catch (error) {
        next(error);
    }
};

// public: the hero banner to show now (null = show the normal hero)
router.get("/hero", optionalAuth, send((req) => contentService.getCurrentCampaign(req.currentUserId)));
// public: stories of the "Watch our story" popup
router.get("/stories", send(() => contentService.listActiveStories()));

module.exports = router;
