const { Router } = require('express')
const categoryController = require('../controller/categoryController')
const authGuard = require('../middleware/authGuard')
const { isAdmin } = require('../middleware/rbac')
const upload = require('../middleware/uploader')

const categoryRoutes = Router()




// public: the list of categories (used by the admin product form)
categoryRoutes.get('/', categoryController.getCategories)

categoryRoutes.post('/', authGuard, isAdmin, upload.single('image'), categoryController.createCategory)


module.exports = categoryRoutes
