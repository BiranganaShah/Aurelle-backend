const ServerError = require("../utils/serverError")
const extractBearerToken = require("../utils/extractBearerToken")
const { verifyAccessToken } = require('../utils/token')
const User = require('../models/userModal')
const Cookies = require('cookies')

const authGuard = async (req, res, next) => {
    const bearerToken = req.headers.authorization
    const cookies = new Cookies(req, res);

    const cookieToken = cookies.get('accessToken')
     let token

    if (bearerToken) {
        token = extractBearerToken(bearerToken)
    }
if (!token && !cookieToken) {
        throw new ServerError("Token not available", 401)
    }
// validate 
    const decoded = verifyAccessToken(token || cookieToken)

    const { id: userId } = decoded
const user = await User.findById(userId).select('_id role isBlocked')
     if (!user) {
        throw new ServerError('User does not exists', 401)
    }
    if (user.isBlocked) {
        throw new ServerError('This account has been blocked', 403)
    }
    //append user to request
    req.currentUserId = user.id
    req.userRole = user.role
    next()
}
module.exports = authGuard
