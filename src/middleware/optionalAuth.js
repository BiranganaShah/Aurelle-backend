const Cookies = require("cookies");
const extractBearerToken = require("../utils/extractBearerToken");
const { verifyAccessToken } = require("../utils/token");

// Like authGuard, but visitors who are not logged in are allowed too.
// Sets req.currentUserId only when a valid token is sent.
const optionalAuth = (req, res, next) => {
    try {
        const bearer = req.headers.authorization;
        const cookieToken = new Cookies(req, res).get("accessToken");
        const token = bearer ? extractBearerToken(bearer) : cookieToken;

        if (token) req.currentUserId = verifyAccessToken(token).id;
    } catch (error) {
        // bad or expired token: treat the visitor as logged out
    }
    next();
};

module.exports = optionalAuth;
