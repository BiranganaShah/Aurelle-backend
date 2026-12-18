const Product = require("../models/productModal");
const User = require("../models/userModal");
const Order = require("../models/orderModal");
const Review = require("../models/reviewModal");
const { COUNTRIES } = require("../constants/countries");

// Numbers and reviews shown on the home and about pages. Public, so only safe data is returned.
class HomeService {
    async getStats() {
        const [products, customers, reviews, countryCodes] = await Promise.all([
            Product.countDocuments({ is_active: true }),
            User.countDocuments({ role: "USER", isVerified: true }),
            Review.countDocuments({ is_hidden: { $ne: true } }),
            // countries that really received an order
            Order.distinct("shipping_address.country_code", { payment_status: "PAID", order_status: { $ne: "CANCELLED" } }),
        ]);

        const served = countryCodes.filter(Boolean).length;

        return {
            products,
            customers,
            // before the first order, show how many countries the shop delivers to
            countries: served > 0 ? served : COUNTRIES.length,
            reviews,
        };
    }

    // the best recent reviews (4 and 5 stars). The customer name is shortened: "Aarav S."
    async getReviews(limit) {
        const size = Math.min(Math.max(parseInt(limit, 10) || 3, 1), 12);

        const reviews = await Review.find({ is_hidden: { $ne: true }, rating: { $gte: 4 } })
            .sort({ createdAt: -1 })
            .limit(size)
            .populate("user_id", "name")
            .populate("product_id", "name");

        return reviews
            .filter((r) => r.product_id)
            .map((r) => {
                const [first = "Customer", second] = String(r.user_id?.name ?? "").trim().split(/\s+/);
                return {
                    _id: r._id,
                    name: second ? `${first} ${second.charAt(0).toUpperCase()}.` : first,
                    rating: r.rating,
                    comment: r.comment,
                    product_name: r.product_id.name,
                };
            });
    }
}

module.exports = new HomeService();
