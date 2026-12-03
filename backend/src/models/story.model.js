const mongoose = require('mongoose');
const { songSchemaDefinition } = require('../utils/song');

// A restaurant story: one photo or short video (max 30s) visible to customers for 24 hours,
// optionally with a song clip (same shape as a reel's song). A photo with a song shows for the clip length.
// Expired stories are removed (with their media) by services/storyCleanup.js.
const storySchema = new mongoose.Schema({
    foodPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'foodpartner', required: true, index: true },
    mediaUrl: { type: String, required: true },
    mediaFileId: { type: String },
    mediaType: { type: String, enum: ['image', 'video'], required: true },
    duration: { type: Number, min: 0, max: 30, default: 5 },
    song: songSchemaDefinition,
    expiresAt: { type: Date, required: true, index: true },
    viewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'user' }],
    // When each customer first saw it (for the partner's viewer list). Stories posted before this
    // field existed only have `viewers`, so their viewer list shows no time.
    views: [{ _id: false, user: { type: mongoose.Schema.Types.ObjectId, ref: 'user' }, viewedAt: Date }],
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'user' }]
}, { timestamps: true });

module.exports = mongoose.model('story', storySchema);
