const Order = require("../models/orderModal");
const User = require("../models/userModal");
const { userRoles } = require("../constants/role");
const ServerError = require("../utils/serverError");

// All dates are in Nepal time (the shop owner's day), Nepal has no daylight saving.
const TZ = "Asia/Kathmandu";
const OFFSET = "+05:45";
const DAY = 24 * 60 * 60 * 1000;
const MAX_DAYS = 366;

const keyOf = (date) => date.toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD
const isDateText = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
const round2 = (value) => Math.round(value * 100) / 100;

// Only paid orders that are not cancelled count as sales
const paidFilter = { payment_status: "PAID", order_status: { $ne: "CANCELLED" } };

// money of an order after the partial refunds were taken off
const net = { $subtract: ["$total_amount", { $ifNull: ["$refunded_amount", 0] }] };

// pieces of an item that were really sold (refunded pieces are taken off)
const keptQuantity = { $subtract: ["$items.quantity", { $ifNull: ["$items.refunded_quantity", 0] }] };
const itemMoney = { $multiply: ["$items.price", keptQuantity] };

// change compared with the period before (null when there is nothing to compare with)
const growth = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

// stops spreadsheet programs from running text that starts with = + - @ as a formula
const safeText = (value) => {
    const text = String(value ?? "");
    return /^[=+\-@]/.test(text) ? `'${text}` : text;
};
const csvCell = (value) => {
    const text = String(value ?? "");
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

class ReportService {
    // from / to are dates like 2026-12-01 (both days are included). Default: the last 30 days.
    _range(query = {}) {
        const to = isDateText(query.to) ? query.to : keyOf(new Date());
        const toDate = new Date(`${to}T00:00:00${OFFSET}`);

        if (Number.isNaN(toDate.getTime())) throw new ServerError("Invalid end date.", 400);

        const from = isDateText(query.from) ? query.from : keyOf(new Date(toDate.getTime() - 29 * DAY));
        const since = new Date(`${from}T00:00:00${OFFSET}`);

        if (Number.isNaN(since.getTime())) throw new ServerError("Invalid start date.", 400);
        if (toDate < since) throw new ServerError("The start date must be before the end date.", 400);

        const until = new Date(toDate.getTime() + DAY); // the end of the last day
        const days = Math.round((until - since) / DAY);

        if (days > MAX_DAYS) throw new ServerError("Please choose a period of up to 1 year.", 400);

        return { from, to, since, until, days, prevSince: new Date(since.getTime() - days * DAY) };
    }

    async _summary(since, until) {
        const paidAt = { $gte: since, $lt: until };

        const [sales, refunds, unpaid, newCustomers] = await Promise.all([
            Order.aggregate([
                { $match: { ...paidFilter, paid_at: paidAt } },
                {
                    $group: {
                        _id: null,
                        revenue: { $sum: net },
                        orders: { $sum: 1 },
                        discounts: { $sum: { $ifNull: ["$discount_amount", 0] } },
                        shipping: { $sum: "$shipping_charge" },
                    },
                },
            ]),
            // money given back on orders paid in this period (whole orders and part refunds)
            Order.aggregate([
                { $match: { paid_at: paidAt, $or: [{ payment_status: "REFUNDED" }, { refunded_amount: { $gt: 0 } }] } },
                {
                    $group: {
                        _id: null,
                        total: {
                            $sum: {
                                $cond: [{ $eq: ["$payment_status", "REFUNDED"] }, "$total_amount", { $ifNull: ["$refunded_amount", 0] }],
                            },
                        },
                    },
                },
            ]),
            // orders that were started but never paid
            Order.countDocuments({ createdAt: { $gte: since, $lt: until }, payment_status: { $in: ["PENDING", "FAILED"] } }),
            User.countDocuments({ role: userRoles.user, createdAt: { $gte: since, $lt: until } }),
        ]);

        const revenue = round2(sales[0]?.revenue ?? 0);
        const orders = sales[0]?.orders ?? 0;

        return {
            revenue,
            orders,
            average_order: orders > 0 ? round2(revenue / orders) : 0,
            discounts: round2(sales[0]?.discounts ?? 0),
            shipping: round2(sales[0]?.shipping ?? 0),
            refunds: round2(refunds[0]?.total ?? 0),
            unpaid,
            new_customers: newCustomers,
        };
    }

    // one point for each day (for a long period: each month), also the ones without sales
    async _series({ since, until, days }) {
        const byMonth = days > 92;
        const format = byMonth ? "%Y-%m" : "%Y-%m-%d";

        const rows = await Order.aggregate([
            { $match: { ...paidFilter, paid_at: { $gte: since, $lt: until } } },
            { $group: { _id: { $dateToString: { format, date: "$paid_at", timezone: TZ } }, total: { $sum: net }, orders: { $sum: 1 } } },
        ]);
        const byKey = new Map(rows.map((row) => [row._id, row]));

        const points = [];
        const seen = new Set();

        for (let i = 0; i < days; i++) {
            const day = keyOf(new Date(since.getTime() + i * DAY));
            const key = byMonth ? day.slice(0, 7) : day;
            if (seen.has(key)) continue;
            seen.add(key);

            points.push({ key, total: round2(byKey.get(key)?.total ?? 0), orders: byKey.get(key)?.orders ?? 0 });
        }

        return { group: byMonth ? "month" : "day", points };
    }

    async getReport(query) {
        const range = this._range(query);
        const { since, until, prevSince } = range;
        const paid = { ...paidFilter, paid_at: { $gte: since, $lt: until } };

        const [summary, previous, series, byStatus, byCountry, byCategory, topProducts, coupons, topCustomers] = await Promise.all([
            this._summary(since, until),
            this._summary(prevSince, since),
            this._series(range),
            Order.aggregate([
                { $match: { createdAt: { $gte: since, $lt: until } } },
                { $group: { _id: "$order_status", count: { $sum: 1 } } },
                { $sort: { count: -1 } },
            ]),
            Order.aggregate([
                { $match: paid },
                { $group: { _id: "$shipping_address.country", orders: { $sum: 1 }, total: { $sum: net } } },
                { $sort: { total: -1 } },
                { $limit: 8 },
            ]),
            Order.aggregate([
                { $match: paid },
                { $unwind: "$items" },
                { $lookup: { from: "products", localField: "items.product_id", foreignField: "_id", as: "product" } },
                { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
                { $group: { _id: "$product.category_id", total: { $sum: itemMoney } } },
                { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "category" } },
                { $project: { total: 1, name: { $ifNull: [{ $arrayElemAt: ["$category.name", 0] }, "Other"] } } },
                { $sort: { total: -1 } },
            ]),
            Order.aggregate([
                { $match: paid },
                { $unwind: "$items" },
                {
                    $group: {
                        _id: "$items.product_id",
                        name: { $first: "$items.product_name" },
                        image: { $first: "$items.product_image" },
                        sold: { $sum: keptQuantity },
                        revenue: { $sum: itemMoney },
                    },
                },
                { $match: { sold: { $gt: 0 } } },
                { $sort: { revenue: -1 } },
                { $limit: 6 },
            ]),
            Order.aggregate([
                { $match: { ...paid, coupon_code: { $ne: null } } },
                {
                    $group: {
                        _id: "$coupon_code",
                        uses: { $sum: 1 },
                        discount: { $sum: { $ifNull: ["$discount_amount", 0] } },
                        revenue: { $sum: net },
                    },
                },
                { $sort: { uses: -1 } },
                { $limit: 10 },
            ]),
            Order.aggregate([
                { $match: paid },
                { $group: { _id: "$user_id", orders: { $sum: 1 }, spent: { $sum: net } } },
                { $sort: { spent: -1 } },
                { $limit: 5 },
                { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "user" } },
                {
                    $project: {
                        orders: 1,
                        spent: 1,
                        name: { $ifNull: [{ $arrayElemAt: ["$user.name", 0] }, "Deleted customer"] },
                        email: { $ifNull: [{ $arrayElemAt: ["$user.email", 0] }, ""] },
                    },
                },
            ]),
        ]);

        // the 4 biggest categories, all the others together as "Other"
        const categories = byCategory.slice(0, 4).map((c) => ({ name: c.name, total: round2(c.total) }));
        const rest = byCategory.slice(4).reduce((sum, c) => sum + c.total, 0);
        if (rest > 0) categories.push({ name: "Other", total: round2(rest) });

        return {
            range: { from: range.from, to: range.to, days: range.days, group: series.group },
            summary,
            growth: {
                revenue: growth(summary.revenue, previous.revenue),
                orders: growth(summary.orders, previous.orders),
                average_order: growth(summary.average_order, previous.average_order),
                new_customers: growth(summary.new_customers, previous.new_customers),
            },
            series: series.points,
            by_status: byStatus.map((s) => ({ status: s._id, count: s.count })),
            by_country: byCountry.map((c) => ({ country: c._id || "Unknown", orders: c.orders, total: round2(c.total) })),
            by_category: categories,
            top_products: topProducts.map((p) => ({ ...p, revenue: round2(p.revenue) })),
            coupons: coupons.map((c) => ({ code: c._id, uses: c.uses, discount: round2(c.discount), revenue: round2(c.revenue) })),
            top_customers: topCustomers.map((c) => ({ ...c, spent: round2(c.spent) })),
        };
    }

    // CSV of all orders placed in the period (opens in Excel / Google Sheets)
    async exportOrders(query) {
        const range = this._range(query);

        const orders = await Order.find({ createdAt: { $gte: range.since, $lt: range.until } })
            .sort({ createdAt: -1 })
            .limit(5000)
            .lean();

        const header = [
            "order_id", "placed_at", "customer", "email", "country", "order_status", "payment_status",
            "items", "subtotal", "coupon", "discount", "shipping", "total", "refunded", "paid_at",
        ];

        const when = (date) => (date ? new Date(date).toLocaleString("en-CA", { timeZone: TZ, hour12: false }) : "");

        const lines = orders.map((o) =>
            [
                String(o._id),
                when(o.createdAt),
                safeText(o.shipping_address?.full_name),
                safeText(o.shipping_address?.email),
                safeText(o.shipping_address?.country),
                o.order_status,
                o.payment_status,
                o.items.reduce((sum, item) => sum + item.quantity, 0),
                (o.subtotal ?? 0).toFixed(2),
                safeText(o.coupon_code),
                (o.discount_amount ?? 0).toFixed(2),
                (o.shipping_charge ?? 0).toFixed(2),
                (o.total_amount ?? 0).toFixed(2),
                (o.refunded_amount ?? 0).toFixed(2),
                when(o.paid_at),
            ]
                .map(csvCell)
                .join(",")
        );

        // the first character helps Excel to read the file as UTF-8
        return { csv: `\uFEFF${[header.join(","), ...lines].join("\n")}`, from: range.from, to: range.to };
    }
}

module.exports = new ReportService();
