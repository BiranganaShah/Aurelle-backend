const ServerError = require("../utils/serverError")
const { userRoles } = require("../constants/role")

const isAdmin = (req, res, next) => {
    if (req.userRole !== userRoles.admin) {
        throw new ServerError("un authorized", 401)
    }
    next()
}



const isUser = (req, res, next) => {
    if (req.userRole !== userRoles.user) {
        throw new ServerError("un authorized", 401)
    }
    next()
}





module.exports = { isAdmin, isUser }