const express = require('express');
const multer = require('multer');
const controller = require('../controllers/story.controller');
const auth = require('../middlewares/auth.middleware');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
        if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) return callback(null, true);
        callback(new Error('Story must be a photo or a video'));
    }
});

const router = express.Router();
router.get('/', auth.authUserMiddleware, controller.getStoryFeed);
router.post('/:id/seen', auth.authUserMiddleware, controller.markSeen);
router.post('/:id/like', auth.authUserMiddleware, controller.toggleLike);
router.get('/:id/viewers', auth.authFoodPartnerMiddleware, controller.getStoryViewers);
router.get('/me', auth.authFoodPartnerMiddleware, controller.getMyStories);
router.post('/', auth.authFoodPartnerMiddleware, upload.single('media'), controller.createStory);
router.delete('/:id', auth.authFoodPartnerMiddleware, controller.deleteStory);
module.exports = router;
