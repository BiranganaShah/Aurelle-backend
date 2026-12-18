const { Router } = require("express");
const supportController = require("../controller/supportController");
const authGuard = require("../middleware/authGuard");
const { isAdmin, isUser } = require("../middleware/rbac");

const supportRoutes = Router();

// Customer routes
supportRoutes.post(
    "/",
    authGuard,
    isUser,
    supportController.createSupport
);

supportRoutes.get(
    "/my-messages",
    authGuard,
    isUser,
    supportController.getMySupportMessages
);

// Admin routes
supportRoutes.get(
    "/admin",
    authGuard,
    isAdmin,
    supportController.getAllSupportMessages
);

supportRoutes.patch(
    "/admin/:id/reply",
    authGuard,
    isAdmin,
    supportController.replyToSupport
);

module.exports = supportRoutes;

