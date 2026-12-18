
const orderService = require("./orderService");
const Order = require("../models/orderModal");
const Product = require("../models/productModal");
const Review = require("../models/reviewModal");

const User = require("../models/userModal");
const Category = require("../models/categoryModal");
const Newsletter = require("../models/newsletterModal");
const mongoose = require("mongoose");
const Support = require("../models/supportModal");
const { userRoles } = require("../constants/role");
const ServerError = require("../utils/serverError");
const destroyImages = require("../helpers/destroyImages");

const LOW_STOCK = 4;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

class AdminService {
    // Numbers for the dashboard. Only paid, not cancelled orders count as sales.
        async getStats() {
        const paidFilter = { payment_status: "PAID", order_status: { $ne: "CANCELLED" } };

        const since = new Date();
        since.setHours(0, 0, 0, 0);
        since.setDate(since.getDate() - 6); // today + 6 days back = 7 days

        const [
            revenueAgg,
            statusAgg,
            dailyAgg,
            countryAgg,
            customers,
            products,
            openSupport,
            toProcess,
            lowStock,
            recentOrders,
            topProducts,
        ] = await Promise.all([
            // revenue minus the money given back in partial refunds
            Order.aggregate([
                { $match: paidFilter },
                {
                    $group: {
                        _id: null,
                        total: { $sum: { $subtract: ["$total_amount", { $ifNull: ["$refunded_amount", 0] }] } },
                        count: { $sum: 1 },
                    },
                },
            ]),
            Order.aggregate([{ $group: { _id: "$order_status", count: { $sum: 1 } } }]),
            Order.aggregate([
                { $match: { ...paidFilter, paid_at: { $gte: since } } },
                { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$paid_at" } }, total: { $sum: "$total_amount" }, orders: { $sum: 1 } } },
            ]),
            Order.aggregate([
                { $match: paidFilter },
                { $group: { _id: "$shipping_address.country", orders: { $sum: 1 }, total: { $sum: "$total_amount" } } },
                { $sort: { orders: -1 } },
                { $limit: 5 },
            ]),
            User.countDocuments({ role: userRoles.user }),
            Product.countDocuments({ is_active: true }),
            Support.countDocuments({ status: "PENDING" }),
            Order.countDocuments({ payment_status: "PAID", order_status: "PLACED" }),
            Product.find({ is_active: true, stock_quantity: { $lte: LOW_STOCK } })
                .select("name stock_quantity images")
                .sort({ stock_quantity: 1 })
                .limit(6),
            Order.find().populate("user_id", "name email").sort({ createdAt: -1 }).limit(13),
            // best selling products (from paid orders that are not cancelled)
            Order.aggregate([
                { $match: paidFilter },
                { $unwind: "$items" },
                {
                    $group: {
                        _id: "$items.product_id",
                        name: { $first: "$items.product_name" },
                        image: { $first: "$items.product_image" },
                        sold: { $sum: "$items.quantity" },
                        revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } },
                    },
                },
                { $sort: { sold: -1 } },
                { $limit: 5 },
            ]),
        ]);

        // fill the 7 days, also the ones without sales
        const byDay = new Map(dailyAgg.map((d) => [d._id, d]));
        const daily = [];
        for (let i = 0; i < 7; i++) {
            const day = new Date(since);
            day.setDate(since.getDate() + i);
            const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
            daily.push({ date: key, total: byDay.get(key)?.total ?? 0, orders: byDay.get(key)?.orders ?? 0 });
        }

        return {
            revenue: revenueAgg[0]?.total ?? 0,
            paid_orders: revenueAgg[0]?.count ?? 0,
            orders_by_status: Object.fromEntries(statusAgg.map((s) => [s._id, s.count])),
            daily_sales: daily,
            top_countries: countryAgg.map((c) => ({ country: c._id || "Unknown", orders: c.orders, total: c.total })),
            customers,
            products,
            open_support: openSupport,
            orders_to_process: toProcess,
            low_stock: lowStock,
            recent_orders: recentOrders,
            top_products: topProducts,
        };
    }
    

    // Numbers of the dashboard for the last 7, 30 or 90 days, compared with the same number of days before.
    // Only paid, not cancelled orders count as sales (money of partial refunds is taken off).
    async getDashboard(query = {}) {
        const days = [7, 30, 90].includes(Number(query.days)) ? Number(query.days) : 30;
        const paidFilter = { payment_status: "PAID", order_status: { $ne: "CANCELLED" } };
        const net = { $subtract: ["$total_amount", { $ifNull: ["$refunded_amount", 0] }] };

        // all dates are UTC days, the same as the daily numbers of the other reports
        const tomorrow = new Date();
        tomorrow.setUTCHours(0, 0, 0, 0);
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
        const start = new Date(tomorrow);
        start.setUTCDate(start.getUTCDate() - days);
        const previousStart = new Date(start);
        previousStart.setUTCDate(previousStart.getUTCDate() - days);

        const perDay = (from, to) => [
            { $match: { ...paidFilter, paid_at: { $gte: from, $lt: to } } },
            { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$paid_at" } }, total: { $sum: net }, orders: { $sum: 1 } } },
        ];
        const customersBetween = (from, to) => User.countDocuments({ role: userRoles.user, createdAt: { $gte: from, $lt: to } });
        const ratingBetween = (from, to) =>
            Review.aggregate([
                { $match: { is_hidden: { $ne: true }, ...(from ? { createdAt: { $gte: from, $lt: to } } : {}) } },
                { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
            ]);

        const [current, previous, customers, newCustomers, previousNewCustomers, ratingAll, ratingNow, ratingBefore, topProducts, recentOrders, lowStock] = await Promise.all([
            Order.aggregate(perDay(start, tomorrow)),
            Order.aggregate(perDay(previousStart, start)),
            User.countDocuments({ role: userRoles.user }),
            customersBetween(start, tomorrow),
            customersBetween(previousStart, start),
            ratingBetween(null, null),
            ratingBetween(start, tomorrow),
            ratingBetween(previousStart, start),
            Order.aggregate([
                { $match: { ...paidFilter, paid_at: { $gte: start, $lt: tomorrow } } },
                { $unwind: "$items" },
                {
                    $group: {
                        _id: "$items.product_id",
                        name: { $first: "$items.product_name" },
                        image: { $first: "$items.product_image" },
                        sold: { $sum: { $subtract: ["$items.quantity", { $ifNull: ["$items.refunded_quantity", 0] }] } },
                        revenue: { $sum: { $multiply: ["$items.price", { $subtract: ["$items.quantity", { $ifNull: ["$items.refunded_quantity", 0] }] }] } },
                    },
                },
                { $match: { sold: { $gt: 0 } } },
                { $sort: { sold: -1 } },
                { $limit: 4 },
            ]),
            Order.find().populate("user_id", "name email").sort({ createdAt: -1 }).limit(5),
            Product.find({ is_active: true, stock_quantity: { $lte: LOW_STOCK } }).select("name stock_quantity images").sort({ stock_quantity: 1 }).limit(6),
        ]);

        // one entry for every day, also the days without sales (the days before are lined up with the current ones)
        const series = (rows, from) => {
            const byDay = new Map(rows.map((d) => [d._id, d]));
            return Array.from({ length: days }, (_, i) => {
                const day = new Date(from);
                day.setUTCDate(day.getUTCDate() + i);
                const key = day.toISOString().slice(0, 10);
                return { date: key, total: byDay.get(key)?.total ?? 0, orders: byDay.get(key)?.orders ?? 0 };
            });
        };
        const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);

        return {
            days,
            sales: { total: sum(current, "total"), previous: sum(previous, "total"), orders: sum(current, "orders"), previous_orders: sum(previous, "orders") },
            customers: { total: customers, new: newCustomers, previous_new: previousNewCustomers },
            rating: {
                average: ratingAll[0]?.average ?? null,
                count: ratingAll[0]?.count ?? 0,
                range_average: ratingNow[0]?.average ?? null,
                previous_range_average: ratingBefore[0]?.average ?? null,
            },
            daily: series(current, start),
            previous_daily: series(previous, previousStart),
            top_products: topProducts,
            recent_orders: recentOrders,
            low_stock: lowStock,
        };
    }

    // All orders with filters and pages
    async listOrders(query) {
        const page = Math.max(parseInt(query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);

        const filter = {};
        if (query.status) filter.order_status = query.status;
        if (query.payment) filter.payment_status = query.payment;
        if (query.country) filter["shipping_address.country_code"] = query.country;

        if (query.search) {
            const text = query.search.trim();
            const regex = new RegExp(escapeRegex(text), "i");
            const or = [
                { "shipping_address.full_name": regex },
                { "shipping_address.email": regex },
                { tracking_number: regex },
            ];
            // search by the end of the order id, e.g. the last 6 letters the customer sees
            if (/^[0-9a-fA-F]{24}$/.test(text)) or.push({ _id: text });
            else if (/^[0-9a-fA-F]{4,23}$/.test(text)) {
                const ids = await Order.aggregate([
                    { $addFields: { idText: { $toString: "$_id" } } },
                    { $match: { idText: new RegExp(`${escapeRegex(text)}$`, "i") } },
                    { $project: { _id: 1 } },
                    { $limit: 20 },
                ]);
                if (ids.length) or.push({ _id: { $in: ids.map((i) => i._id) } });
            }
            filter.$or = or;
        }

        const [orders, total] = await Promise.all([
            Order.find(filter)
                .populate("user_id", "name email")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Order.countDocuments(filter),
        ]);

        return { orders, total, page, pages: Math.max(Math.ceil(total / limit), 1) };
    }

    // Customers with how many orders they made and how much they spent
    async listCustomers(query) {
        const page = Math.max(parseInt(query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);

        const filter = { role: userRoles.user };
        if (query.search) {
            const regex = new RegExp(escapeRegex(query.search.trim()), "i");
            filter.$or = [{ name: regex }, { email: regex }, { phoneNumber: regex }];
        }

        const [users, total] = await Promise.all([
            User.find(filter).select("-password").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            User.countDocuments(filter),
        ]);

        const stats = await this.orderStatsFor(users.map((u) => u._id));

        return {
            customers: users.map((u) => ({ ...u, ...(stats.get(String(u._id)) || { orders: 0, spent: 0, last_order_at: null }) })),
            total,
            page,
            pages: Math.max(Math.ceil(total / limit), 1),
        };
    }

    // one customer with their latest orders
    async getCustomer(id) {
        const user = await User.findOne({ _id: id, role: userRoles.user }).select("-password").lean();
        if (!user) throw new ServerError("Customer not found", 404);

        const [stats, orders] = await Promise.all([
            this.orderStatsFor([user._id]),
            Order.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(20),
        ]);

        return { customer: { ...user, ...(stats.get(String(user._id)) || { orders: 0, spent: 0, last_order_at: null }) }, orders };
    }

    // orders = all orders, spent = money from paid orders that were not cancelled
    async orderStatsFor(userIds) {
        const rows = await Order.aggregate([
            { $match: { user_id: { $in: userIds } } },
            {
                $group: {
                    _id: "$user_id",
                    orders: { $sum: 1 },
                    spent: { $sum: { $cond: [{ $and: [{ $eq: ["$payment_status", "PAID"] }, { $ne: ["$order_status", "CANCELLED"] }] }, "$total_amount", 0] } },
                    last_order_at: { $max: "$createdAt" },
                },
            },
        ]);
        return new Map(rows.map((r) => [String(r._id), { orders: r.orders, spent: r.spent, last_order_at: r.last_order_at }]));
    }

    // All products, also the hidden ones
    async listProducts(query) {
        const filter = {};
        if (query.status === "active") filter.is_active = true;
        if (query.status === "hidden") filter.is_active = false;
        if (query.search) {
            const regex = new RegExp(escapeRegex(query.search.trim()), "i");
            filter.$or = [{ name: regex }, { sku: regex }, { keywords: regex }];
        }
        return await Product.find(filter).populate("category_id", "name").sort({ createdAt: -1 });
    }

    // ---------- Categories ----------

    // All categories (also hidden ones) with the number of products in each
    async listCategories() {
        const [categories, counts] = await Promise.all([
            Category.find().sort({ name: 1 }).lean(),
            Product.aggregate([{ $group: { _id: "$category_id", count: { $sum: 1 } } }]),
        ]);
        const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
        return categories.map((c) => ({ ...c, product_count: countMap.get(String(c._id)) || 0 }));
    }

    async updateCategory(id, payload) {
        const category = await Category.findById(id);
        if (!category) throw new ServerError("Category not found", 404);

        if (payload.name !== undefined) {
            const name = String(payload.name).trim();
            if (!name) throw new ServerError("Category name is required", 400);
            const clash = await Category.findOne({ name, _id: { $ne: id } });
            if (clash) throw new ServerError("Another category already has this name", 409);
            category.name = name;
        }
        if (payload.description !== undefined) category.description = String(payload.description).trim();
        if (payload.is_active !== undefined) category.is_active = payload.is_active === true || payload.is_active === "true";

        return await category.save();
    }

    async deleteCategory(id) {
        const category = await Category.findById(id);
        if (!category) throw new ServerError("Category not found", 404);

        const used = await Product.countDocuments({ category_id: id });
        if (used > 0) {
            throw new ServerError(
                `This category has ${used} product${used === 1 ? "" : "s"}. Move or delete them first, or hide the category instead.`,
                400
            );
        }
        await category.deleteOne();
        return { deleted: true };
    }

    // ---------- Bulk discount ----------

    // scope: "all" or a category_id. action: "apply" (percent off) or "remove".
    // dry_run only counts the products, nothing is changed.
    async bulkDiscount({ scope, category_id, percent, action = "apply", dry_run = false }) {
        const filter = {};
        if (scope === "category") {
            if (!mongoose.isValidObjectId(category_id)) throw new ServerError("Please choose a category", 400);
            filter.category_id = category_id;
        } else if (scope !== "all") {
            throw new ServerError("Please choose where to apply the discount", 400);
        }

        if (action === "remove") {
            filter.discount_price = { $ne: null };
            const matched = await Product.countDocuments(filter);
            if (dry_run) return { matched, modified: 0 };
            const res = await Product.updateMany(filter, [{ $set: { discount_price: salePrice } }], { updatePipeline: true });
            
            return { matched, modified: res.modifiedCount };
        }

        const pct = Number(percent);
        if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
            throw new ServerError("Discount must be between 1% and 90%", 400);
        }
        filter.price = { $gt: 0 };

const matched = await Product.countDocuments(filter);
if (dry_run) return { matched, modified: 0 };

// The sale price is worked out here for each product and saved with a normal bulk update.
// (This avoids "update pipelines", which newer Mongoose versions block.)
const products = await Product.find(filter).select("price discount_price");

const operations = [];
for (const product of products) {
    // rounded to cents, and it must stay below the regular price
    const salePrice = Math.round(product.price * (1 - pct / 100) * 100) / 100;
    if (salePrice <= 0 || salePrice >= product.price) continue;

    operations.push({
        updateOne: {
            filter: { _id: product._id },
            update: { $set: { discount_price: salePrice } },
        },
    });
}

const res = operations.length > 0 ? await Product.bulkWrite(operations) : { modifiedCount: 0 };
return { matched, modified: res.modifiedCount };

}
        // Only cancelled orders that were never paid can be deleted.
    // Paid / refunded orders stay because they are money records.
    async deleteOrder(orderId) {
        const order = await Order.findById(orderId);
        if (!order) throw new ServerError("Order not found.", 404);

        if (order.order_status !== "CANCELLED") {
            throw new ServerError("Only cancelled orders can be deleted.", 400);
        }

        if (!["PENDING", "FAILED"].includes(order.payment_status)) {
            throw new ServerError("This order has a payment record, so it cannot be deleted.", 400);
        }

        await order.deleteOne();
        return { deleted: true };
    }

    // Removes every cancelled order that was never paid
    async clearCancelledOrders() {
        const result = await Order.deleteMany({
            order_status: "CANCELLED",
            payment_status: { $in: ["PENDING", "FAILED"] },
        });
        return { deleted: result.deletedCount };
    }
        // Admin asks Stripe if the customer really paid (no webhook needed)
    async checkPayment(orderId) {
        const order = await Order.findById(orderId);
        if (!order) throw new ServerError("Order not found.", 404);

        if (order.payment_status === "PENDING" && order.stripe_session_id) {
            await orderService.syncPendingOrder(order);
        }

        return await Order.findById(orderId);
    }

    // ---------- Newsletter ----------

    _subscriberFilter(query) {
        const filter = {};
        if (query.status === "active") filter.is_active = true;
        if (query.status === "unsubscribed") filter.is_active = false;
        if (query.search) filter.email = new RegExp(escapeRegex(String(query.search).trim()), "i");
        return filter;
    }

    async listSubscribers(query) {
        const page = Math.max(parseInt(query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(query.limit, 10) || 15, 1), 50);
        const filter = this._subscriberFilter(query);

        const [items, total, active, all] = await Promise.all([
            Newsletter.find(filter).select("-unsubscribe_token").sort({ subscribed_at: -1 }).skip((page - 1) * limit).limit(limit),
            Newsletter.countDocuments(filter),
            Newsletter.countDocuments({ is_active: true }),
            Newsletter.countDocuments(),
        ]);

        return {
            items,
            total,
            page,
            pages: Math.max(Math.ceil(total / limit), 1),
            counts: { active, unsubscribed: all - active, all },
        };
    }

    // CSV text of the subscribers (active ones unless status says otherwise)
    async exportSubscribers(query) {
        const filter = this._subscriberFilter({ status: "active", ...query });
        if (query.status === "all") delete filter.is_active;
        const rows = await Newsletter.find(filter).sort({ subscribed_at: -1 }).lean();
        const lines = ["email,status,subscribed_at"];
        for (const r of rows) {
            lines.push(`${r.email},${r.is_active ? "active" : "unsubscribed"},${new Date(r.subscribed_at).toISOString()}`);
        }
        return lines.join("\n");
    }

    // ---------- Reviews ----------

    async listReviews(query) {
        const page = Math.max(parseInt(query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);

        const filter = {};
        if (query.status === "hidden") filter.is_hidden = true;
        if (query.status === "visible") filter.is_hidden = { $ne: true };
        if (query.rating) filter.rating = Number(query.rating);

        const [reviews, total] = await Promise.all([
            Review.find(filter)
                .populate("user_id", "name email")
                .populate("product_id", "name images")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Review.countDocuments(filter),
        ]);

        return { reviews, total, page, pages: Math.max(Math.ceil(total / limit), 1) };
    }

    async setReviewHidden(id, hidden) {
        const review = await Review.findByIdAndUpdate(id, { is_hidden: hidden === true || hidden === "true" }, { new: true });
        if (!review) throw new ServerError("Review not found", 404);
        return review;
    }
    async deleteReview(id) {
        const review = await Review.findByIdAndDelete(id);
        if (!review) throw new ServerError("Review not found", 404);

        // the photos of the review are deleted from Cloudinary too
        await destroyImages(review.images);
        return { deleted: true };
    }
    
}

module.exports = new AdminService();
