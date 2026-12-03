const mongoose = require('mongoose');

const foodPartnerSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    contactName: {
        type: String,
        required: true
    },
    phone: {
        type: String,
        required: true
    },
    address: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String
    },
    profilePicture: {
        type: String
    },
    // ImageKit's file id for `profilePicture` — kept so the old picture can be deleted from
    // cloud storage the moment it's replaced by a new one.
    profilePictureFileId: {
        type: String
    },
    restaurantType: {
        type: String,
        enum: ['Veg', 'Non-Veg', 'Both'],
        required: true
    },
    isOpen: {
        type: Boolean,
        default: true
    },
    openingTime: {
        type: String,
        default: '09:00'
    },
    closingTime: {
        type: String,
        default: '22:00'
    },
    location: {
        type: { type: String, enum: ['Point'] },
        coordinates: { type: [Number] }
    },
    packagingCharge: {
        type: Number,
        default: 0
    },
    // Up to 6 values from config/cuisines.js, shown on restaurant cards and the store page.
    cuisines: {
        type: [String],
        default: []
    },
    // Kitchen preparation time used for the customer-facing delivery estimate (utils/eta.js).
    prepTimeMinutes: {
        type: Number,
        default: 20,
        min: 5,
        max: 120
    }
})

foodPartnerSchema.index({ location: '2dsphere' });

const foodPartnerModel = mongoose.model("foodpartner", foodPartnerSchema);

module.exports = foodPartnerModel;