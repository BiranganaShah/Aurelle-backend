const supportService = require("../services/supportService");

const {
    createSupportSchema,
    replySupportSchema,
} = require("../schema/support");

// Customer sends a support message
const createSupport = async (req, res) => {
    try {
        const validation = createSupportSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: validation.error.issues[0].message,
            });
        }

        const support = await supportService.createSupport({
            ...validation.data,
            user_id: req.currentUserId,
        });

        return res.status(201).json({
            success: true,
            message: "Support message sent successfully",
            data: support,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Customer views own support messages
const getMySupportMessages = async (req, res) => {
    try {
        const messages = await supportService.getMySupportMessages(
            req.currentUserId
        );

        return res.status(200).json({
            success: true,
            data: messages,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Admin views all support messages
const getAllSupportMessages = async (req, res) => {
    try {
        const messages = await supportService.getAllSupportMessages();

        return res.status(200).json({
            success: true,
            data: messages,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Admin replies to customer
const replyToSupport = async (req, res) => {
    try {
        const validation = replySupportSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: validation.error.issues[0].message,
            });
        }

        const support = await supportService.replyToSupport(
            req.params.id,
            validation.data
        );

        if (!support) {
            return res.status(404).json({
                success: false,
                message: "Support message not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Reply sent successfully",
            data: support,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

module.exports = {
    createSupport,
    getMySupportMessages,
    getAllSupportMessages,
    replyToSupport,
};
