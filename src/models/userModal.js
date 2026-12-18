const mongoose = require("mongoose")


const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        required: true
    },
    dateOfBirth: {
        type: String,
    },
    address: {
        permanentAddress: String,
        deliveryAddress: String
    },
    gender: String,
    imageUrl: String,
    phoneNumber: String,
    role: {
        type: String,
        enum: ['ADMIN', 'USER'],
        default: 'USER'
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    // set by the admin
    isBlocked: {
        type: Boolean,
        default: false
    },
    adminNotes: {
        type: String,
        default: "",
        maxlength: 1000
    }

}, {
    timestamps: true
})



module.exports = mongoose.model("User", userSchema)
