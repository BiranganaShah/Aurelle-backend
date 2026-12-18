const { createCategorySchema } = require("../schema/category")
const categoryService = require("../services/categoryService")


class CategoryController {
    getCategories = async (req, res, next) => {
        try {
            const data = await categoryService.list()
            res.json({ success: true, data })
        } catch (error) {
            next(error)
        }
    }

    createCategory = async (req, res, next) => {
        try {
            const payload = req.body

            console.log("body", req.body)
            console.log("files", req.file)
            const file = req.file
            createCategorySchema.parse(payload)

            const newPayload = {
                ...payload,
                image_url: file?.filename
            }
            const resp = await categoryService.create(newPayload)
            res.json({
                data: resp
            })
        } catch (error) {

            next(error)
        }

    }
}



const categoryController = new CategoryController()


module.exports = categoryController
