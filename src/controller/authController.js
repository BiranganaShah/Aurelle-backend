const authService = require("../services/authService")
const { userSchema, loginSchema,changePasswordSchema,forgotPasswordSchema,verifyResetCodeSchema,resetPasswordSchema } = require("../schema/user")
const Cookies = require('cookies')

class AuthController {
    login = async (req, res, next) => {
        try {
            const payload = req.body
            loginSchema.parse(payload)
            const data = await authService.login(payload)
            const cookies = new Cookies(req, res);
            // cookies.set('accessToken', data.accessToken, {
            //     httpOnly: true,
            //     secure: process.env.NODE_ENV === 'production',
            //     sameSite: 'lax',
            //     maxAge: 24 * 60 * 60 * 1000, // 1 day
            //     path: '/',
            // });
            // cookies.set('refreshToken', data.accessToken, {
            //     httpOnly: true,
            //     secure: process.env.NODE_ENV === 'production',
            //     sameSite: 'lax',
            //     maxAge: 24 * 60 * 60 * 1000, // 1 day
            //     path: '/',
            // });
            res.json({
                data: data
            })
        } catch (error) {
            next(error)
        }

    }

register = async (req, res, next) => {
    try {
        const payload = req.body;

        userSchema.parse(payload);

        const data = await authService.register(payload);

        res.status(201).json({
            message: data.message
        });

    } catch (error) {
        next(error);
    }
}

    
          
    
    verifyEmail = async (req, res, next) => {
        try {
            const { token } = req.body
            await authService.verifyEmail(token)
            res.json({
                // data: response,
                message: "Email Verified Success"
            })

        } catch (error) {
            next(error)
        }

    }
    refresh = async (req, res, next) => {
        try {
            const token = req.refreshToken
            const userId = req.currentUserId
            const resp = await authService.refresh(userId, token)
            res.json({
                data: resp,
                message: "Access token Verified Success"
            })
        } catch (error) {
            next(error)
        }
    }

    me = async (req, res, next) => {
        try { 
            const userId = req.currentUserId
            const resp = await authService.me(userId)
            res.json({
                data: resp
            })

        } catch (error) {
            next(error)
        }
    }
    forgotPassword = async (req, res, next) => {
    try {
        const validatedData = forgotPasswordSchema.parse(req.body);

        const result = await authService.forgotPassword(
            validatedData.email
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};
verifyResetCode = async (req, res, next) => {
    try {
        const { email, code } = verifyResetCodeSchema.parse(req.body);
        const data = await authService.verifyResetCode(email, code);

        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};
resetPassword = async (req, res, next) => {
    try {
        const validatedData = resetPasswordSchema.parse(req.body);

        const result = await authService.resetPassword(
            validatedData.token,
            validatedData.newPassword
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};
    changePassword = async (req, res, next) => {
    try {
        const payload = req.body;

        changePasswordSchema.parse(payload);

        const userId = req.currentUserId;

        const data = await authService.changePassword(
            userId,
            payload
        );

        res.status(200).json({
            message: data.message
        });

    } catch (error) {
        next(error);
    }
};
logout = async (req, res, next) => {
    try {
        const token = req.refreshToken || null;
       

        await authService.logout(req.currentUserId, token);

        const cookies = new Cookies(req, res);

        const options = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            path: '/',
            expires: new Date(0)
        };

        cookies.set('accessToken', null, options);
        cookies.set('refreshToken', null, options);

        res.status(200).json({
            message: 'Logged out successfully'
        });
    } catch (error) {
        next(error);
    }
};
    
}



const authController = new AuthController()


module.exports = authController