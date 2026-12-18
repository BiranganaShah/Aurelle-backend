const Support = require("../models/supportModal");
const User = require("../models/userModal");
const Order = require("../models/orderModal");
const { sendSupportEmail } = require("./emailService");
const createSupport = async (data) => {
    // the order must belong to the customer who sends the message
    if (data.order_id && !(await Order.exists({ _id: data.order_id, user_id: data.user_id }))) {
        data = { ...data, order_id: undefined };
    }

    const support = await Support.create(data);

    const user = await User.findById(support.user_id).select("name email");

    if (user) {
        await sendSupportEmail({
            to: user.email,
            name: user.name,
            heading: "We received your support request",
            paragraphs: [
                "Thank you for contacting AURELLE. Your message has been received and our team will get back to you soon.",
            ],
        });
    }

    return support;
};


const getMySupportMessages = async (userId) => {
    const messages = await Support.find({
        user_id: userId,
    }).sort({ createdAt: -1 });

    return messages;
};

const getAllSupportMessages = async () => {
    const messages = await Support.find()
        .populate("user_id", "name email phoneNumber")
        .populate("order_id", "createdAt total_amount")
        .sort({ createdAt: -1 });

    return messages;
};
const replyToSupport = async (supportId, data) => {
    const support = await Support.findByIdAndUpdate(
        supportId,
        {
            admin_reply: data.admin_reply,
            status: data.status,
            replied_at: new Date(),
        },
        { new: true, runValidators: true }
    );

    if (support) {
        const user = await User.findById(support.user_id).select("name email");

        if (user) {
            await sendSupportEmail({
                to: user.email,
                name: user.name,
                heading: "Our team has replied to your request",
                paragraphs: [
                    "Our support team has replied to your message:",
                    `"${support.admin_reply}"`,
                    "You can also see this reply in your support requests.",
                ],
            });
        }
    }

    return support;
};



module.exports = {
    createSupport,
    getMySupportMessages,
    getAllSupportMessages,
    replyToSupport,
};

