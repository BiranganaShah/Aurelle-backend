const ServerError = require("../utils/serverError")
const { verifyRefreshToken } = require('../utils/token')
const Cookies = require('cookies')

const refreshGuard = async (req, res, next) => {
    const cookies = new Cookies(req, res)
    const cookieToken = cookies.get('refreshToken')
    const bodyToken = req.body?.token

    const token = bodyToken || cookieToken

    if (!token) {
        throw new ServerError("Refresh token not provided", 401)
    }

    const decoded = verifyRefreshToken(token)

    req.currentUserId = decoded.id
    req.refreshToken = token
    next()
}

module.exports = refreshGuard
