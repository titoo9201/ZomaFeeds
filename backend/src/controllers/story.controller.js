const storyModel = require('../models/story.model');
const foodPartnerModel = require('../models/foodpartner.model');
const storageService = require('../services/storage.service');
const mapService = require('../services/map.service');
const { v4: uuid } = require('uuid');
const { parseSong } = require('../utils/song');
const { emitTo } = require('../services/liveEvents');

const storyActivity = story => emitTo(`partner_${story.foodPartner}`, 'story:activity', { storyId: String(story._id), viewCount: (story.viewers || []).length, likeCount: (story.likes || []).length });

const STORY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_VIDEO_SECONDS = 30;

const publicStory = (story, userId) => ({
    _id: story._id,
    mediaUrl: story.mediaUrl,
    mediaType: story.mediaType,
    duration: story.duration,
    song: story.song?.url ? story.song : null,
    createdAt: story.createdAt,
    expiresAt: story.expiresAt,
    seen: userId ? (story.viewers || []).some(viewer => String(viewer) === String(userId)) : false,
    liked: userId ? (story.likes || []).some(liker => String(liker) === String(userId)) : false
});

// Customer feed: active stories from restaurants in the customer's service radius (all
// restaurants when no location is set), grouped per restaurant, unseen groups first.
async function getStoryFeed(req, res) {
    try {
        const distanceMap = await mapService.getPartnersWithinServiceRadius(req.user.location?.coordinates);
        const query = { expiresAt: { $gt: new Date() } };
        if (distanceMap) query.foodPartner = { $in: [...distanceMap.keys()] };
        const stories = await storyModel.find(query).sort({ createdAt: 1 }).lean();
        const partnerIds = [...new Set(stories.map(story => String(story.foodPartner)))];
        const partners = await foodPartnerModel.find({ _id: { $in: partnerIds } }).select('name profilePicture').lean();
        const partnerMap = new Map(partners.map(partner => [String(partner._id), partner]));

        const groups = partnerIds.filter(id => partnerMap.has(id)).map(id => {
            const items = stories.filter(story => String(story.foodPartner) === id).map(story => publicStory(story, req.user._id));
            return { foodPartner: partnerMap.get(id), stories: items, allSeen: items.every(item => item.seen), latestAt: items[items.length - 1]?.createdAt };
        });
        groups.sort((a, b) => Number(a.allSeen) - Number(b.allSeen) || new Date(b.latestAt) - new Date(a.latestAt));
        res.json({ groups });
    } catch (error) {
        console.error('[getStoryFeed] failed:', error);
        res.status(500).json({ message: error.message || 'Could not load stories' });
    }
}

async function markSeen(req, res) {
    try {
        const active = { _id: req.params.id, expiresAt: { $gt: new Date() } };
        // First view only: record who and when. Repeat views change nothing.
        const firstView = await storyModel.findOneAndUpdate(
            { ...active, viewers: { $ne: req.user._id } },
            { $addToSet: { viewers: req.user._id }, $push: { views: { user: req.user._id, viewedAt: new Date() } } },
            { new: true, projection: { foodPartner: 1, viewers: 1, likes: 1 } }
        );
        if (firstView) storyActivity(firstView);
        if (!firstView && !(await storyModel.exists(active))) return res.status(404).json({ message: 'Story not found or expired' });
        res.json({ ok: true });
    } catch {
        res.status(404).json({ message: 'Story not found or expired' });
    }
}

// Customer like toggle → { liked, likeCount }.
async function toggleLike(req, res) {
    try {
        const story = await storyModel.findOne({ _id: req.params.id, expiresAt: { $gt: new Date() } }).select('likes foodPartner');
        if (!story) return res.status(404).json({ message: 'Story not found or expired' });
        const isLiked = story.likes.some(liker => String(liker) === String(req.user._id));
        const updated = await storyModel.findByIdAndUpdate(story._id, isLiked ? { $pull: { likes: req.user._id } } : { $addToSet: { likes: req.user._id } }, { new: true }).select('likes viewers foodPartner');
        storyActivity(updated);
        res.json({ liked: !isLiked, likeCount: updated.likes.length });
    } catch {
        res.status(404).json({ message: 'Story not found or expired' });
    }
}

// Partner: who viewed one of their stories (newest first) and who liked it.
async function getStoryViewers(req, res) {
    try {
        const story = await storyModel.findOne({ _id: req.params.id, foodPartner: req.foodPartner._id }).populate('viewers', 'fullName profilePicture').lean();
        if (!story) return res.status(404).json({ message: 'Story not found' });
        const viewedAt = new Map((story.views || []).map(view => [String(view.user), view.viewedAt]));
        const likers = new Set((story.likes || []).map(String));
        const viewers = (story.viewers || []).filter(Boolean).map(user => ({
            _id: user._id,
            fullName: user.fullName,
            profilePicture: user.profilePicture,
            viewedAt: viewedAt.get(String(user._id)) || null,
            liked: likers.has(String(user._id))
        })).sort((a, b) => new Date(b.viewedAt || 0) - new Date(a.viewedAt || 0));
        res.json({ viewers, viewCount: (story.viewers || []).length, likeCount: likers.size });
    } catch {
        res.status(404).json({ message: 'Story not found' });
    }
}

async function getMyStories(req, res) {
    const stories = await storyModel.find({ foodPartner: req.foodPartner._id, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean();
    res.json({ stories: stories.map(story => ({ ...publicStory(story), viewCount: (story.viewers || []).length, likeCount: (story.likes || []).length })) });
}

async function createStory(req, res) {
    try {
        if (!req.file) return res.status(400).json({ message: 'A photo or video is required' });
        const isVideo = req.file.mimetype.startsWith('video/');
        const isImage = req.file.mimetype.startsWith('image/');
        if (!isVideo && !isImage) return res.status(400).json({ message: 'Story must be a photo or a video' });
        const duration = Number(req.body.duration);
        if (isVideo && (!Number.isFinite(duration) || duration <= 0 || duration > MAX_VIDEO_SECONDS)) {
            return res.status(400).json({ message: `Story videos can be up to ${MAX_VIDEO_SECONDS} seconds long` });
        }
        let song;
        try { song = parseSong(req.body.song); } catch { return res.status(400).json({ message: 'Invalid song data' }); }
        const uploaded = await storageService.uploadFile(req.file.buffer, `story-${uuid()}`);
        const story = await storyModel.create({
            foodPartner: req.foodPartner._id,
            mediaUrl: uploaded.url,
            mediaFileId: uploaded.fileId,
            mediaType: isVideo ? 'video' : 'image',
            // A photo shows for 5 s, or for the length of its song clip when one is attached.
            duration: isVideo ? Math.round(duration * 10) / 10 : (song ? song.clipDuration : 5),
            song,
            expiresAt: new Date(Date.now() + STORY_TTL_MS)
        });
        emitTo('customers', 'stories:changed', { foodPartner: String(req.foodPartner._id) });
        res.status(201).json({ story: { ...publicStory(story), viewCount: 0, likeCount: 0 } });
    } catch (error) {
        console.error('[createStory] failed:', error);
        res.status(500).json({ message: error.message || 'Could not add this story' });
    }
}

async function deleteStory(req, res) {
    const story = await storyModel.findOne({ _id: req.params.id, foodPartner: req.foodPartner._id });
    if (!story) return res.status(404).json({ message: 'Story not found' });
    await storyModel.deleteOne({ _id: story._id });
    emitTo('customers', 'stories:changed', { foodPartner: String(req.foodPartner._id) });
    if (story.mediaFileId) storageService.deleteFile(story.mediaFileId).catch(error => console.error('[deleteStory] media delete failed:', error.message));
    res.json({ message: 'Story deleted' });
}

module.exports = { getStoryFeed, markSeen, toggleLike, getStoryViewers, getMyStories, createStory, deleteStory };
