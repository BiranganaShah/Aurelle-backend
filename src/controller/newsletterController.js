const newsletterService = require("../services/newsletterService");

class NewsletterController {
    async subscribe(req, res, next) {
        try {
            const result = await newsletterService.subscribe(req.body?.email);

            return res.status(200).json({
                success: true,
                message: result.message,
                data: { already_subscribed: result.already_subscribed },
            });
        } catch (error) {
            next(error);
        }
    }

    async unsubscribe(req, res, next) {
        try {
            const result = await newsletterService.unsubscribe(req.body?.token);

            return res.status(200).json({
                success: true,
                message: result.message,
            });
        } catch (error) {
            next(error);
        }
    }
        async requestUnsubscribe(req, res, next) {
        try {
            const result = await newsletterService.requestUnsubscribe(req.body?.email);

            return res.status(200).json({
                success: true,
                message: result.message,
            });
        } catch (error) {
            next(error);
        }
    }
}

module.exports = new NewsletterController();