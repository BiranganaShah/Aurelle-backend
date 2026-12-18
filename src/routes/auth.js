const { Router } = require('express')
const authController = require('../controller/authController')
const refreshGuard = require('../middleware/refreshGuard')
const authGuard = require("../middleware/authGuard")

const authRoutes = Router()




authRoutes.post('/register', authController.register)

authRoutes.post('/verify-email', authController.verifyEmail)

authRoutes.post('/login', authController.login)

authRoutes.post('/logout', refreshGuard, authController.logout)


authRoutes.post('/refresh', refreshGuard, authController.refresh)


authRoutes.get('/me', authGuard, authController.me)
authRoutes.patch(
    '/change-password',
    authGuard,
    authController.changePassword
);
authRoutes.post('/forgot-password', authController.forgotPassword);
authRoutes.post('/verify-reset-code', authController.verifyResetCode);
authRoutes.post('/reset-password', authController.resetPassword);




module.exports = authRoutes