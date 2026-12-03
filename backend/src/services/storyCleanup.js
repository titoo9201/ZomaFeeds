const storyModel = require('../models/story.model');
const storageService = require('./storage.service');

const CHECK_INTERVAL_MS = 10 * 60 * 1000;

// Stories live for 24 hours; this removes expired ones together with their uploaded media.
async function removeExpiredStories() {
    const expired = await storyModel.find({ expiresAt: { $lte: new Date() } }).select('mediaFileId').lean();
    if (!expired.length) return;
    await storyModel.deleteMany({ _id: { $in: expired.map(story => story._id) } });
    await Promise.all(expired.filter(story => story.mediaFileId).map(story => storageService.deleteFile(story.mediaFileId).catch(() => {})));
}

function startStoryCleanup() {
    const run = () => removeExpiredStories().catch(error => console.error('[storyCleanup] failed:', error.message));
    setInterval(run, CHECK_INTERVAL_MS);
}

module.exports = { startStoryCleanup, removeExpiredStories };
