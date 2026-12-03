const mongoose = require('mongoose');
const { songSchemaDefinition } = require('../utils/song');

const foodSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
    },
    video: {
        type: String,
        required: true,
    },
    // ImageKit's file id for `video` — kept so the cloud file can be deleted the moment this
    // food item is removed, instead of leaving orphaned storage behind.
    videoFileId: {
        type: String,
    },
    mediaType: {
        type: String,
        enum: ['video', 'image'],
        default: 'video'
    },
    description: {
        type: String,
    },
    category: {
        type: String,
        enum: ['Starters', 'Main Course - Veg', 'Main Course - Non Veg', 'Breads / Indian Breads', 'Rice & Biryani', 'Fast Food / Quick Bites', 'Soups & Salads', 'Desserts / Sweets (Meetha)', 'Beverages / Drinks'],
        required: true
    },
    foodPartner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "foodpartner",
        required: true
    },
    price: {
        type: Number,
        default: 1,
        min: 0
    },
    isAvailable: {
        type: Boolean,
        default: true
    },
    song: songSchemaDefinition,
    likeCount: {
        type: Number,
        default: 0
    },
    savesCount: {
        type: Number,
        default: 0
    }
})


const foodModel = mongoose.model("food", foodSchema);


module.exports = foodModel;