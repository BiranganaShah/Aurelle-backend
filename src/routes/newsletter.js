const { Router } = require("express");
const newsletterController = require("../controller/newsletterController");

const router = Router();

// public: no login needed
router.post("/subscribe", newsletterController.subscribe);
router.post("/unsubscribe", newsletterController.unsubscribe);
router.post("/unsubscribe-request", newsletterController.requestUnsubscribe);

module.exports = router;