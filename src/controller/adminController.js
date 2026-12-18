const adminService = require("../services/adminService");
const customerService = require("../services/customerService");
const couponService = require("../services/couponService");
const reportService = require("../services/reportService");
const contentService = require("../services/contentService");
const orderService = require("../services/orderService");

const wrap = (fn) => async (req, res, next) => {
    try {
        const data = await fn(req);
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getStats: wrap(() => adminService.getStats()),
    getDashboard: wrap((req) => adminService.getDashboard(req.query)),
    listOrders: wrap((req) => adminService.listOrders(req.query)),
    listCustomers: wrap((req) => customerService.list(req.query)),
    getCustomer: wrap((req) => customerService.getOne(req.params.id)),
    updateCustomer: wrap((req) => customerService.update(req.params.id, req.body)),

    // CSV file download, so it does not use the JSON wrapper
    exportCustomers: async (req, res, next) => {
        try {
            const csv = await customerService.exportCsv(req.query);
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", 'attachment; filename="aurelle-customers.csv"');
            res.status(200).send(csv);
        } catch (error) {
            next(error);
        }
    },
    listProducts: wrap((req) => adminService.listProducts(req.query)),
    listCategories: wrap(() => adminService.listCategories()),
    updateCategory: wrap((req) => adminService.updateCategory(req.params.id, req.body)),
    deleteCategory: wrap((req) => adminService.deleteCategory(req.params.id)),
    bulkDiscount: wrap((req) => adminService.bulkDiscount(req.body)),
    listSubscribers: wrap((req) => adminService.listSubscribers(req.query)),

    // CSV file download, so it does not use the JSON wrapper
    exportSubscribers: async (req, res, next) => {
        try {
            const csv = await adminService.exportSubscribers(req.query);
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", 'attachment; filename="aurelle-subscribers.csv"');
            res.status(200).send(csv);
        } catch (error) {
            next(error);
        }
    },
        deleteOrder: wrap((req) => adminService.deleteOrder(req.params.id)),
    clearCancelledOrders: wrap(() => adminService.clearCancelledOrders()),
        checkPayment: wrap((req) => adminService.checkPayment(req.params.id)),
    refundOrderItems: wrap((req) => orderService.refundItems(req.params.id, req.body?.items, Boolean(req.body?.restock))),
    listReviews: wrap((req) => adminService.listReviews(req.query)),
    setReviewHidden: wrap((req) => adminService.setReviewHidden(req.params.id, req.body?.hidden)),
    deleteReview: wrap((req) => adminService.deleteReview(req.params.id)),
    listCampaigns: wrap(() => contentService.listCampaigns()),
    createCampaign: wrap((req) => contentService.createCampaign(req.body, req.files)),
    updateCampaign: wrap((req) => contentService.updateCampaign(req.params.id, req.body, req.files)),
    duplicateCampaign: wrap((req) => contentService.duplicateCampaign(req.params.id)),
    reorderCampaigns: wrap((req) => contentService.reorderCampaigns(req.body?.ids)),
    deleteCampaign: wrap((req) => contentService.removeCampaign(req.params.id)),

    listStories: wrap(() => contentService.listStories()),
    createStory: wrap((req) => contentService.createStory(req.body, req.files)),
    updateStory: wrap((req) => contentService.updateStory(req.params.id, req.body, req.files)),
    deleteStory: wrap((req) => contentService.removeStory(req.params.id)),

    listCoupons: wrap(() => couponService.list()),
    couponSummary: wrap(() => couponService.summary()),
    createCoupon: wrap((req) => couponService.create(req.body)),
    updateCoupon: wrap((req) => couponService.update(req.params.id, req.body)),
    emailCoupon: wrap((req) => couponService.emailToSubscribers(req.params.id)),
    deleteCoupon: wrap((req) => couponService.remove(req.params.id)),
        getReport: wrap((req) => reportService.getReport(req.query)),

    // CSV file download, so it does not use the JSON wrapper
    exportReport: async (req, res, next) => {
        try {
            const { csv, from, to } = await reportService.exportOrders(req.query);
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", `attachment; filename="aurelle-orders-${from}-to-${to}.csv"`);
            res.status(200).send(csv);
        } catch (error) {
            next(error);
        }
    },
};
