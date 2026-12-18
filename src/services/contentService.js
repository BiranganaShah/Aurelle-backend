const Campaign = require("../models/campaignModal");
const Story = require("../models/storyModal");
const couponService = require("./couponService");
const ServerError = require("../utils/serverError");
const uploadToCloudinary = require("../helpers/cloudinaryUpload");
const destroyImages = require("../helpers/destroyImages");
const copyToCloudinary = require("../helpers/cloudinaryCopy");

const toBool = (value) => value === true || value === "true";

// "2026-12-31" -> start / end of that day. Empty = null.
const parseDate = (value, endOfDay = false) => {
    if (!value) return null;
    const date = new Date(`${value}T${endOfDay ? "23:59:59" : "00:00:00"}`);
    if (Number.isNaN(date.getTime())) throw new ServerError("Invalid date.", 400);
    return date;
};

// Only a link inside the website or a normal web address is allowed for the banner button
const cleanLink = (value) => {
    const link = String(value || "/shop").trim();
    if (!/^(\/|https?:\/\/)/i.test(link)) throw new ServerError("Button link must start with / or https://", 400);
    return link;
};

// banners are shown in the order the admin arranged them (older banners without an order: newest first)
const CAMPAIGN_ORDER = { sort_order: 1, createdAt: -1 };

class ContentService {
    // ================= HERO BANNERS =================

    // Public. The banner to show right now, or null (the normal hero is used then).
    // A banner that has a coupon is skipped when the visitor cannot use that coupon any more.
    async getCurrentCampaign(userId) {
        const now = new Date();

        const campaigns = await Campaign.find({
            is_active: true,
            $and: [
                { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
                { $or: [{ ends_at: null }, { ends_at: { $gte: now } }] },
            ],
        }).sort(CAMPAIGN_ORDER);

        for (const campaign of campaigns) {
            let coupon = null;

            if (campaign.coupon_code) {
                coupon = await couponService.isUsableBy(campaign.coupon_code, userId);
                if (!coupon) continue;
            }

            return {
                _id: campaign._id,
                eyebrow: campaign.eyebrow,
                title: campaign.title,
                subtitle: campaign.subtitle,
                image: campaign.image?.url || "",
                mobile_image: campaign.mobile_image?.url || "",
                text_position: campaign.text_position,
                text_color: campaign.text_color,
                overlay: campaign.overlay,
                button_text: campaign.button_text,
                button_link: campaign.button_link,
                ends_at: campaign.ends_at,
                coupon,
            };
        }

        return null;
    }

    async listCampaigns() {
        return await Campaign.find().sort(CAMPAIGN_ORDER);
    }

    async _nextCampaignOrder() {
        const last = await Campaign.findOne().sort({ sort_order: -1 }).select("sort_order");
        return last ? last.sort_order + 1 : 0;
    }

    _cleanCampaign(body, isNew) {
        const data = {};
        const text = (key, max) => {
            if (body[key] !== undefined) data[key] = String(body[key]).trim().slice(0, max);
        };

        text("eyebrow", 60);
        text("title", 120);
        text("subtitle", 300);
        text("button_text", 30);

        if (isNew || body.title !== undefined) {
            if (!data.title) throw new ServerError("Title is required.", 400);
        }
        if (body.button_link !== undefined) data.button_link = cleanLink(body.button_link);
        if (body.coupon_code !== undefined) data.coupon_code = String(body.coupon_code).trim().toUpperCase();
        if (body.starts_at !== undefined) data.starts_at = parseDate(body.starts_at);
        if (body.ends_at !== undefined) data.ends_at = parseDate(body.ends_at, true);
        if (body.is_active !== undefined) data.is_active = toBool(body.is_active);

        if (body.text_position !== undefined) {
            if (!["left", "center", "right"].includes(body.text_position)) throw new ServerError("Text position must be left, center or right.", 400);
            data.text_position = body.text_position;
        }
        if (body.text_color !== undefined) {
            if (!["dark", "light"].includes(body.text_color)) throw new ServerError("Text color must be dark or light.", 400);
            data.text_color = body.text_color;
        }
        if (body.overlay !== undefined) data.overlay = Math.min(Math.max(parseInt(body.overlay, 10) || 0, 0), 80);

        const start = data.starts_at;
        const end = data.ends_at;
        if (start && end && end < start) throw new ServerError("End date must be after the start date.", 400);

        return data;
    }

    // files = { image: [file], mobile_image: [file] } from multer (each is optional)
    async _uploadCampaignFiles(files = {}, data) {
        const image = files.image?.[0];
        const mobile = files.mobile_image?.[0];

        if (image) data.image = await uploadToCloudinary(image.buffer, "aurelle/hero");
        if (mobile) data.mobile_image = await uploadToCloudinary(mobile.buffer, "aurelle/hero");

        return { image: Boolean(image), mobile: Boolean(mobile) };
    }

    async createCampaign(body, files) {
        const data = this._cleanCampaign(body, true);
        if (data.coupon_code) await couponService.assertPublic(data.coupon_code);
        await this._uploadCampaignFiles(files, data);
        data.sort_order = await this._nextCampaignOrder();

        return await Campaign.create(data);
    }

    async updateCampaign(id, body, files) {
        const campaign = await Campaign.findById(id);
        if (!campaign) throw new ServerError("Hero banner not found.", 404);

        const data = this._cleanCampaign(body, false);
        if (data.coupon_code) await couponService.assertPublic(data.coupon_code);

        const oldImage = campaign.image;
        const oldMobile = campaign.mobile_image;
        const uploaded = await this._uploadCampaignFiles(files, data);

        const dropMobile = !uploaded.mobile && toBool(body.remove_mobile_image);
        if (dropMobile) data.mobile_image = { url: "", public_id: "" };

        Object.assign(campaign, data);
        await campaign.save();

        if (uploaded.image) await destroyImages([oldImage]);
        if (uploaded.mobile || dropMobile) await destroyImages([oldMobile]);
        return campaign;
    }

    // A copy that is switched off and has no dates, so it never goes live by accident
    async duplicateCampaign(id) {
        const source = await Campaign.findById(id);
        if (!source) throw new ServerError("Hero banner not found.", 404);

        const copy = source.toObject();
        delete copy._id;
        delete copy.createdAt;
        delete copy.updatedAt;
        delete copy.__v;

        Object.assign(copy, {
            title: `${source.title} (Copy)`.slice(0, 120),
            is_active: false,
            starts_at: null,
            ends_at: null,
            sort_order: await this._nextCampaignOrder(),
            image: await copyToCloudinary(source.image, "aurelle/hero"),
            mobile_image: await copyToCloudinary(source.mobile_image, "aurelle/hero"),
        });

        return await Campaign.create(copy);
    }

    // ids = every banner id in the new order (drag and drop)
    async reorderCampaigns(ids) {
        if (!Array.isArray(ids) || ids.length === 0 || ids.some((id) => !/^[a-f\d]{24}$/i.test(String(id)))) {
            throw new ServerError("Invalid banner list.", 400);
        }

        await Campaign.bulkWrite(ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { sort_order: index } } } })));
        return await this.listCampaigns();
    }

    async removeCampaign(id) {
        const campaign = await Campaign.findById(id);
        if (!campaign) throw new ServerError("Hero banner not found.", 404);

        await campaign.deleteOne();
        await destroyImages([campaign.image, campaign.mobile_image]);
        return { deleted: true };
    }

    // ================= STORIES =================

    // Public: the stories shown in the "Watch our story" popup
    async listActiveStories() {
        const stories = await Story.find({ is_active: true }).sort({ sort_order: 1, createdAt: 1 });

        return stories.map((s) => ({
            _id: s._id,
            title: s.title,
            body: s.body,
            video_url: s.video?.url || s.video_url,
            image: s.image?.url || "",
        }));
    }

    async listStories() {
        return await Story.find().sort({ sort_order: 1, createdAt: 1 });
    }

    _cleanStory(body, isNew) {
        const data = {};

        if (isNew || body.title !== undefined) {
            data.title = String(body.title || "").trim().slice(0, 120);
            if (!data.title) throw new ServerError("Title is required.", 400);
        }
        if (body.body !== undefined) data.body = String(body.body).trim().slice(0, 2000);
        if (body.video_url !== undefined) {
            const url = String(body.video_url).trim();
            if (url && !/^(\/|https?:\/\/)/i.test(url)) throw new ServerError("Video link must start with / or https://", 400);
            data.video_url = url;
        }
        if (body.sort_order !== undefined) data.sort_order = parseInt(body.sort_order, 10) || 0;
        if (body.is_active !== undefined) data.is_active = toBool(body.is_active);

        return data;
    }

    // files = { image: [file], video: [file] } from multer (each is optional)
    async _uploadStoryFiles(files = {}, data) {
        const image = files.image?.[0];
        const video = files.video?.[0];

        if (image && image.size > 5 * 1024 * 1024) throw new ServerError("The photo must be 5 MB or smaller.", 400);

        if (image) data.image = await uploadToCloudinary(image.buffer, "aurelle/story");
        if (video) data.video = await uploadToCloudinary(video.buffer, "aurelle/story-video", "video");

        return { image: Boolean(image), video: Boolean(video) };
    }

    async createStory(body, files) {
        const data = this._cleanStory(body, true);
        await this._uploadStoryFiles(files, data);

        return await Story.create(data);
    }

    async updateStory(id, body, files) {
        const story = await Story.findById(id);
        if (!story) throw new ServerError("Story not found.", 404);

        const data = this._cleanStory(body, false);
        const oldImage = story.image;
        const oldVideo = story.video;

        const uploaded = await this._uploadStoryFiles(files, data);

        if (!uploaded.image && toBool(body.remove_image)) data.image = { url: "", public_id: "" };
        if (!uploaded.video && toBool(body.remove_video)) data.video = { url: "", public_id: "" };

        Object.assign(story, data);
        await story.save();

        if (uploaded.image || toBool(body.remove_image)) await destroyImages([oldImage]);
        if (uploaded.video || toBool(body.remove_video)) await destroyImages([oldVideo], "video");
        return story;
    }

    async removeStory(id) {
        const story = await Story.findById(id);
        if (!story) throw new ServerError("Story not found.", 404);

        await story.deleteOne();
        await destroyImages([story.image]);
        await destroyImages([story.video], "video");
        return { deleted: true };
    }
}

module.exports = new ContentService();
