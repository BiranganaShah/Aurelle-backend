const Category = require("../models/categoryModal")
const ServerError = require("../utils/serverError")

class CategoryService {
    list = async () => {
        return await Category.find({ is_active: true }).sort({ name: 1 })
    }

    create = async (payload) => {

        console.log("pa", payload)
        const existing = await Category.findOne({ name: payload.name })
        if (existing) {
            throw new ServerError(`Category already exists`, 409)
        }
        const resp = await Category.create(payload)
        return resp
    }
}



const categoryService = new CategoryService()


module.exports = categoryService
