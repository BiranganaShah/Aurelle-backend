const mongoose = require("mongoose");
const User = require("../models/userModal");
const Order = require("../models/orderModal");
const RefreshToken = require("../models/refreshToken");
const { userRoles } = require("../constants/role");
const ServerError = require("../utils/serverError");

// Customers for the admin panel: search, status tabs, sorting, joined dates, block / unblock and notes.
// Dates are in Nepal time, like the reports.
const TZ = "Asia/Kathmandu";
const OFFSET = "+05:45";
const DAY = 24 * 60 * 60 * 1000;
const ACTIVE_DAYS = 90; // active = joined or ordered in the last 90 days

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isDateText = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
const dayStart = (text) => new Date(`${text}T00:00:00${OFFSET}`);

const SORTS = {
    newest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    orders: { orders: -1, createdAt: -1, _id: -1 },
    spent: { spent: -1, createdAt: -1, _id: -1 },
};
const STATUSES = ["ACTIVE", "INACTIVE", "BLOCKED"];

// stops spreadsheet programs from running text that starts with = + - @ as a formula
const safeText = (value) => {
    const text = String(value ?? "");
    return /^[=+\-@]/.test(text) ? `'${text}` : text;
};
const csvCell = (value) => {
    const text = String(value ?? "");
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

// adds orders, spent, last order, city and the status to every user
const withStats = (activeSince) => {
    const paid = { $and: [{ $eq: ["$payment_status", "PAID"] }, { $ne: ["$order_status", "CANCELLED"] }] };

    return [
        {
            $lookup: {
                from: "orders",
                let: { uid: "$_id" },
                pipeline: [
                    { $match: { $expr: { $eq: ["$user_id", "$$uid"] } } },
                    { $sort: { createdAt: -1 } },
                    {
                        $group: {
                            _id: null,
                            orders: { $sum: 1 },
                            paid_orders: { $sum: { $cond: [paid, 1, 0] } },
                            spent: { $sum: { $cond: [paid, "$total_amount", 0] } },
                            last_order_at: { $max: "$createdAt" },
                            city: { $first: "$shipping_address.city" },
                        },
                    },
                ],
                as: "stats",
            },
        },
        {
            $addFields: {
                orders: { $ifNull: [{ $arrayElemAt: ["$stats.orders", 0] }, 0] },
                paid_orders: { $ifNull: [{ $arrayElemAt: ["$stats.paid_orders", 0] }, 0] },
                spent: { $ifNull: [{ $arrayElemAt: ["$stats.spent", 0] }, 0] },
                last_order_at: { $arrayElemAt: ["$stats.last_order_at", 0] },
                city: { $arrayElemAt: ["$stats.city", 0] },
            },
        },
        {
            $addFields: {
                status: {
                    $cond: [
                        { $eq: ["$isBlocked", true] },
                        "BLOCKED",
                        {
                            $cond: [
                                { $gte: [{ $max: ["$createdAt", { $ifNull: ["$last_order_at", "$createdAt"] }] }, activeSince] },
                                "ACTIVE",
                                "INACTIVE",
                            ],
                        },
                    ],
                },
            },
        },
        { $project: { password: 0, stats: 0 } },
    ];
};

class CustomerService {
    // the filters of the list, also used by the CSV file
    _filters(query = {}) {
        const match = { role: userRoles.user };

        if (query.search) {
            const regex = new RegExp(escapeRegex(String(query.search).trim()), "i");
            match.$or = [{ name: regex }, { email: regex }, { phoneNumber: regex }];
        }

        const joined = {};
        if (isDateText(query.from)) joined.$gte = dayStart(query.from);
        if (isDateText(query.to)) joined.$lt = new Date(dayStart(query.to).getTime() + DAY);
        if (joined.$gte || joined.$lt) match.createdAt = joined;

        const status = String(query.status || "").toUpperCase();

        return {
            match,
            statusStage: STATUSES.includes(status) ? [{ $match: { status } }] : [],
            sort: SORTS[query.sort] || SORTS.newest,
            activeSince: new Date(Date.now() - ACTIVE_DAYS * DAY),
        };
    }

    async list(query = {}) {
        const page = Math.max(parseInt(query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);
        const { match, statusStage, sort, activeSince } = this._filters(query);

        const everyone = { role: userRoles.user };
        const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
        const [year, month] = today.split("-").map(Number);
        const thisMonth = dayStart(`${today.slice(0, 7)}-01`);
        const lastMonth = dayStart(month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, "0")}-01`);

        const [result, grouped, newThisMonth, newLastMonth, before] = await Promise.all([
            User.aggregate([
                { $match: match },
                ...withStats(activeSince),
                ...statusStage,
                { $sort: sort },
                { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "n" }] } },
            ]),
            User.aggregate([{ $match: everyone }, ...withStats(activeSince), { $group: { _id: "$status", n: { $sum: 1 } } }]),
            User.countDocuments({ ...everyone, createdAt: { $gte: thisMonth } }),
            User.countDocuments({ ...everyone, createdAt: { $gte: lastMonth, $lt: thisMonth } }),
            User.countDocuments({ ...everyone, createdAt: { $lt: thisMonth } }),
        ]);

        const total = result[0]?.total[0]?.n ?? 0;
        const count = (status) => grouped.find((g) => g._id === status)?.n ?? 0;
        const counts = { active: count("ACTIVE"), inactive: count("INACTIVE"), blocked: count("BLOCKED") };

        return {
            customers: result[0]?.rows ?? [],
            total,
            page,
            pages: Math.max(Math.ceil(total / limit), 1),
            counts: { all: counts.active + counts.inactive + counts.blocked, ...counts },
            summary: { new_this_month: newThisMonth, new_last_month: newLastMonth, before_this_month: before },
        };
    }

    // one customer with the latest orders
    async getOne(id) {
        if (!mongoose.isValidObjectId(id)) throw new ServerError("Customer not found", 404);

        const [customer] = await User.aggregate([
            { $match: { _id: new mongoose.Types.ObjectId(id), role: userRoles.user } },
            ...withStats(new Date(Date.now() - ACTIVE_DAYS * DAY)),
        ]);
        if (!customer) throw new ServerError("Customer not found", 404);

        const orders = await Order.find({ user_id: customer._id }).sort({ createdAt: -1 }).limit(20);
        return { customer, orders };
    }

    // the admin can change the name, phone, notes and block or unblock
    async update(id, body = {}) {
        if (!mongoose.isValidObjectId(id)) throw new ServerError("Customer not found", 404);

        const changes = {};

        if (body.name !== undefined) {
            const name = String(body.name).trim();
            if (name.length < 2 || name.length > 100) throw new ServerError("Name must be 2 to 100 characters.", 400);
            changes.name = name;
        }
        if (body.phoneNumber !== undefined) {
            const phone = String(body.phoneNumber).trim();
            if (phone.length > 20) throw new ServerError("Phone number is too long.", 400);
            changes.phoneNumber = phone;
        }
        if (body.adminNotes !== undefined) {
            const notes = String(body.adminNotes).trim();
            if (notes.length > 1000) throw new ServerError("Notes can be up to 1000 characters.", 400);
            changes.adminNotes = notes;
        }
        if (body.isBlocked !== undefined) {
            if (typeof body.isBlocked !== "boolean") throw new ServerError("isBlocked must be true or false.", 400);
            changes.isBlocked = body.isBlocked;
        }
        if (Object.keys(changes).length === 0) throw new ServerError("Nothing to update.", 400);

        const user = await User.findOneAndUpdate({ _id: id, role: userRoles.user }, { $set: changes }, { new: true });
        if (!user) throw new ServerError("Customer not found", 404);

        // a blocked customer is logged out everywhere
        if (changes.isBlocked === true) await RefreshToken.deleteMany({ userId: user._id });

        return (await this.getOne(id)).customer;
    }

    // CSV of the customers that match the filters (opens in Excel / Google Sheets)
    async exportCsv(query = {}) {
        const { match, statusStage, sort, activeSince } = this._filters(query);
        const rows = await User.aggregate([{ $match: match }, ...withStats(activeSince), ...statusStage, { $sort: sort }, { $limit: 5000 }]);

        const when = (date) => (date ? new Date(date).toLocaleDateString("en-CA", { timeZone: TZ }) : "");
        const header = ["name", "email", "phone", "city", "orders", "total_spent", "joined", "last_order", "status", "email_verified"];

        const lines = rows.map((u) =>
            [safeText(u.name), safeText(u.email), safeText(u.phoneNumber), safeText(u.city), u.orders, (u.spent ?? 0).toFixed(2), when(u.createdAt), when(u.last_order_at), u.status, u.isVerified ? "yes" : "no"]
                .map(csvCell)
                .join(",")
        );

        return `\uFEFF${[header.join(","), ...lines].join("\n")}`;
    }
}

module.exports = new CustomerService();