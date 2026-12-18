const path = require("path");
const pug = require("pug");
const sendDynamicEmail = require("../helpers/mail/index");
const environments = require("../config/environment");

const TEMPLATE = path.join(__dirname, "../helpers/template/orderEmail.pug");

const money = (value) => `$${Number(value || 0).toFixed(2)}`;

const formatDate = (value) =>
    new Date(value).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
    });

// Plain data for the template (no mongoose objects inside pug)
const buildOrderView = (order) => ({
    shortId: `#${String(order._id).slice(-8).toUpperCase()}`,
    date: formatDate(order.createdAt),
    estimatedDelivery: order.estimated_delivery_date
        ? formatDate(order.estimated_delivery_date)
        : "",
    items: order.items.map((item) => ({
        name: item.product_name,
        variant: [item.color, item.size && item.size !== "One Size" ? item.size : null]
            .filter(Boolean)
            .join(" / ")
            .concat(item.color || (item.size && item.size !== "One Size") ? " · " : ""),
        quantity: item.quantity,
        lineTotal: money(item.price * item.quantity),
    })),
    subtotal: money(order.subtotal),
    // empty text when no coupon was used
    discount: order.discount_amount > 0 ? money(order.discount_amount) : "",
    couponCode: order.coupon_code || "",
    shipping: money(order.shipping_charge),
    total: money(order.total_amount),
    address: {
        name: order.shipping_address.full_name,
        line: order.shipping_address.address,
        cityLine: [order.shipping_address.city, order.shipping_address.postal_code]
            .filter(Boolean)
            .join(", "),
        country: order.shipping_address.country || "",
    },
});

// Email content for each order event
const ORDER_EMAILS = {
    PAID: {
        subject: "Your AURELLE order has been placed",
        eyebrow: "Order placed",
        heading: "Thank you for your order!",
        paragraphs: () => [
            "Your order has been placed and we have received your payment.",
            "We will let you know as soon as your order is confirmed and shipped.",
        ],
    },
    CONFIRMED: {
        subject: "Your AURELLE order is confirmed",
        eyebrow: "Order update",
        heading: "Your order is confirmed",
        paragraphs: () => ["Good news! Your order has been confirmed and will be prepared soon."],
    },
    PROCESSING: {
        subject: "We are preparing your AURELLE order",
        eyebrow: "Order update",
        heading: "Your order is being prepared",
        paragraphs: () => ["Our team is now carefully preparing your order for shipping."],
    },
    SHIPPED: {
        subject: "Your AURELLE order has been shipped",
        eyebrow: "Order update",
        heading: "Your order is on its way",
        paragraphs: () => ["Your order has been shipped. You can use the courier details below to track your package."],
        tracking: true,
    },
    OUT_FOR_DELIVERY: {
        subject: "Your AURELLE order is out for delivery",
        eyebrow: "Order update",
        heading: "Out for delivery",
        paragraphs: () => ["Your package is out for delivery and should reach you very soon."],
        tracking: true,
    },
    DELIVERED: {
        subject: "Your AURELLE order has been delivered",
        eyebrow: "Order update",
        heading: "Your order has been delivered",
        paragraphs: () => [
            "Your order has been delivered. We hope you love your new pieces!",
            "You can now write a review for the products you bought.",
        ],
    },
    ITEMS_REFUNDED: {
        subject: "Part of your AURELLE order has been refunded",
        eyebrow: "Refund",
        heading: "Your refund is on its way",
        paragraphs: (order, extra) => [
            `We have refunded ${money(extra?.amount)} for: ${(extra?.names || []).join(", ")}.`,
            "The money goes back to your original payment method. It usually appears within 5-10 business days.",
        ],
    },
    CANCELLED: {
        subject: "Your AURELLE order has been cancelled",
        eyebrow: "Order update",
        heading: "Your order has been cancelled",
        paragraphs: (order, extra) => {
            const lines = ["Your order has been cancelled."];
            if (extra?.refunded) {
                // if some items were refunded before, only the money that is left is refunded now
                const refundNow = Number(order.total_amount || 0) - Number(order.refunded_amount || 0);
                lines.push(
                    `A refund of ${money(refundNow)} has been issued to your original payment method. It usually appears within 5-10 business days.`
                );
            }
            if (extra?.reason) lines.push(extra.reason);
            return lines;
        },
    },
};

const send = async (to, subject, locals) => {
    try {
        const html = pug.renderFile(TEMPLATE, {
            ...locals,
            currentYear: new Date().getFullYear(),
        });
        await sendDynamicEmail("", to, subject, html);
    } catch (error) {
        // an email problem must never break an order
        console.error("Email failed:", error.message);
    }
};

// type: PAID | CONFIRMED | PROCESSING | SHIPPED | OUT_FOR_DELIVERY | DELIVERED | ITEMS_REFUNDED | CANCELLED
const sendOrderEmail = async (order, type, extra = {}) => {
    const config = ORDER_EMAILS[type];
    const to = order?.shipping_address?.email;

    if (!config || !to) return;

    const view = buildOrderView(order);

    await send(to, config.subject, {
        eyebrow: config.eyebrow,
        heading: config.heading,
        name: order.shipping_address.full_name,
        paragraphs: config.paragraphs(order, extra),
        order: view,
        tracking: config.tracking
            ? { courier: order.courier_name, number: order.tracking_number }
            : null,
        ctaUrl: `${environments.frontendUrl}/orders`,
        ctaLabel: "View my orders",
    });
};

// Support emails (replaces the old notifications)
const sendSupportEmail = async ({ to, name, heading, paragraphs }) => {
    if (!to) return;

    await send(to, heading, {
        eyebrow: "Help & support",
        heading,
        name: name || "there",
        paragraphs,
        order: null,
        tracking: null,
        ctaUrl: `${environments.frontendUrl}/help-support`,
        ctaLabel: "View my requests",
    });
};
// "10% off" or "$5.00 off on orders over $50.00"
const describePromo = (promo) => {
    const offer =
        promo.discount_type === "PERCENT"
            ? `${promo.discount_value}% off`
            : `$${Number(promo.discount_value).toFixed(2)} off`;
    const scope = promo.product_scoped ? " on selected products" : "";
    const min = promo.min_order_amount > 0 ? ` on orders over $${Number(promo.min_order_amount).toFixed(2)}` : "";

    return `${offer}${scope}${min}`;
};
const sendNewsletterWelcomeEmail = async (subscriber, promo = null) => {
    if (!subscriber?.email) return;

    await send(subscriber.email, "Welcome to AURELLE", {
        eyebrow: "Newsletter",
        heading: "Welcome to AURELLE",
        name: "there",
        paragraphs: [
            "Thank you for subscribing. You will be the first to know about new arrivals, exclusive updates and special offers.",
            ...(promo
                ? [`As a thank you, enjoy ${describePromo(promo)} with the code ${promo.code} at checkout.`]
                : []),
        ],
        order: null,
        tracking: null,
        ctaUrl: `${environments.frontendUrl}/shop`,
        ctaLabel: "Start shopping",
        secondaryUrl: `${environments.frontendUrl}/unsubscribe?token=${subscriber.unsubscribe_token}`,
        secondaryLabel: "Unsubscribe from these emails",
        footerNote: "You received this email because you subscribed to the AURELLE newsletter.",
    });
};


// Footer "Unsubscribe": the link is sent to the email, so nobody can unsubscribe another person
// A coupon sent by the admin to the subscribers
const sendCouponEmail = async (subscriber, promo) => {
    if (!subscriber?.email) return;

    const until = promo.expires_at ? ` It is valid until ${new Date(promo.expires_at).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}.` : "";

    await send(subscriber.email, `A special offer for you: ${describePromo(promo)}`, {
        eyebrow: "Special offer",
        heading: describePromo(promo).replace(/^./, (c) => c.toUpperCase()),
        name: "there",
        paragraphs: [`As one of our subscribers, enjoy ${describePromo(promo)} with the code ${promo.code} at checkout.${until}`],
        order: null,
        tracking: null,
        ctaUrl: `${environments.frontendUrl}/shop`,
        ctaLabel: "Shop now",
        secondaryUrl: `${environments.frontendUrl}/unsubscribe?token=${subscriber.unsubscribe_token}`,
        secondaryLabel: "Unsubscribe from these emails",
        footerNote: "You received this email because you subscribed to the AURELLE newsletter.",
    });
};

const sendNewsletterUnsubscribeEmail = async (subscriber) => {
    if (!subscriber?.email) return;

    await send(subscriber.email, "Unsubscribe from AURELLE emails", {
        eyebrow: "Newsletter",
        heading: "Unsubscribe request",
        name: "there",
        paragraphs: [
            "We received a request to unsubscribe this email from the AURELLE newsletter.",
            "Click the button below to confirm. If you did not ask for this, you can ignore this email and nothing will change.",
        ],
        order: null,
        tracking: null,
        ctaUrl: `${environments.frontendUrl}/unsubscribe?token=${subscriber.unsubscribe_token}`,
        ctaLabel: "Unsubscribe",
        footerNote: "You received this email because someone asked to unsubscribe this address from the AURELLE newsletter.",
    });
};

module.exports = {
    sendOrderEmail,
    sendSupportEmail,
    describePromo,
    sendNewsletterWelcomeEmail,
    sendCouponEmail,
    sendNewsletterUnsubscribeEmail,
};
