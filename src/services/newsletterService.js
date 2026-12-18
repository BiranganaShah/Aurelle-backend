const crypto = require("crypto");
const { z } = require("zod");
const Newsletter = require("../models/newsletterModal");
const ServerError = require("../utils/serverError");
const { sendNewsletterWelcomeEmail, sendNewsletterUnsubscribeEmail } = require("./emailService");
const couponService = require("./couponService");


const emailSchema = z.string().trim().toLowerCase().email("Please enter a valid email address.");

class NewsletterService {
    async subscribe(rawEmail) {
        const parsed = emailSchema.safeParse(rawEmail);
        if (!parsed.success) {
            throw new ServerError(parsed.error.issues[0].message, 400);
        }
        const email = parsed.data;

        const existing = await Newsletter.findOne({ email });

        if (existing && existing.is_active) {
            return { message: "You are already subscribed. Thank you!", already_subscribed: true };
        }

        let subscriber;

        if (existing) {
            // came back after unsubscribing
            existing.is_active = true;
            existing.subscribed_at = new Date();
            existing.unsubscribed_at = null;
            existing.unsubscribe_token = crypto.randomBytes(24).toString("hex");
            subscriber = await existing.save();
        } else {
            subscriber = await Newsletter.create({ email });
        }
        // the subscriber coupon (or else the website coupon) is added to the welcome email
        const promo = await couponService.getWelcomeCoupon().catch(() => null);
        await sendNewsletterWelcomeEmail(subscriber, promo);
       

        return { message: "Thank you for subscribing to AURELLE!", already_subscribed: false };
    }

    async unsubscribe(token) {
        if (!token || typeof token !== "string") {
            throw new ServerError("Invalid unsubscribe link.", 400);
        }

        const subscriber = await Newsletter.findOne({ unsubscribe_token: token });

        if (!subscriber) {
            throw new ServerError("This unsubscribe link is not valid.", 404);
        }

        if (subscriber.is_active) {
            subscriber.is_active = false;
            subscriber.unsubscribed_at = new Date();
            await subscriber.save();
        }

        return { message: "You have been unsubscribed. We are sorry to see you go." };
    }
        // Footer "Unsubscribe": the link is sent to the email, so nobody can unsubscribe another person
    async requestUnsubscribe(rawEmail) {
        const parsed = emailSchema.safeParse(rawEmail);
        if (!parsed.success) {
            throw new ServerError(parsed.error.issues[0].message, 400);
        }

        const subscriber = await Newsletter.findOne({ email: parsed.data, is_active: true });

        if (subscriber) {
            await sendNewsletterUnsubscribeEmail(subscriber);
        }

        // same answer in every case, so nobody can check who is subscribed
        return { message: "If this email is subscribed, we have sent an unsubscribe link to it." };
    }
}


module.exports = new NewsletterService();