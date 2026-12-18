const multer = require('multer')
const crypto = require('crypto')
const path = require('path')




const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, '../../public/uploads'))
    },
    filename: function (req, file, cb) {
        const ext = path.extname(file.originalname).toLowerCase()
        crypto.randomBytes(16, function (err, raw) {
            if (err) return cb(err)
            cb(null, file.fieldname + '-' + raw.toString('hex') + ext)
        })
    }
})

const fileFilter = (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/jpg']
    if (allowed.includes(file.mimetype)) {
        cb(null, true)
    } else {
        cb(new Error('Only JPG and PNG files are allowed'), false)
    }
}

const upload = multer({ storage, fileFilter, limits: { fileSize: 2 * 1024 * 1024 } })


module.exports = upload
