const commentModel = require('../models/comment.model');
const foodModel = require('../models/food.model');
const { notifyPartnerOfFood } = require('../services/liveEvents');

// Public shape of a comment: likes are returned as a count plus whether the viewer liked it.
const present = (comment, viewerId) => {
    const object = comment.toObject ? comment.toObject() : comment;
    const likes = object.likes || [];
    return { ...object, likes: undefined, likeCount: likes.length, liked: viewerId ? likes.some(id => String(id) === String(viewerId)) : false };
};

async function createComment(req, res) {
    const { food, text } = req.body;
    if (!food || !text?.trim()) return res.status(400).json({ message: 'Food and comment text are required' });
    if (!await foodModel.exists({ _id: food })) return res.status(404).json({ message: 'Food not found' });
    const comment = await commentModel.create({ food, text: text.trim(), user: req.user._id });
    await comment.populate('user', 'fullName profilePicture');
    notifyPartnerOfFood(food, 'comment');
    res.status(201).json({ comment: present(comment, req.user._id) });
}

async function getComments(req, res) {
    const comments = await commentModel.find({ food: req.params.foodId }).populate('user', 'fullName profilePicture').sort({ createdAt: -1 });
    const viewerId = req.user?._id;
    res.json({ comments: comments.map(comment => present(comment, viewerId)) });
}

async function updateComment(req, res) {
    const text = req.body.text?.trim();
    if (!text) return res.status(400).json({ message: 'Comment text is required' });
    const comment = await commentModel.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { text: text.slice(0, 500) }, { new: true }).populate('user', 'fullName profilePicture');
    if (!comment) return res.status(404).json({ message: 'Comment not found' });
    res.json({ comment: present(comment, req.user._id) });
}

async function toggleLike(req, res) {
    const comment = await commentModel.findById(req.params.id).select('likes');
    if (!comment) return res.status(404).json({ message: 'Comment not found' });
    const alreadyLiked = comment.likes.some(id => String(id) === String(req.user._id));
    const updated = await commentModel.findByIdAndUpdate(req.params.id, alreadyLiked ? { $pull: { likes: req.user._id } } : { $addToSet: { likes: req.user._id } }, { new: true }).select('likes');
    res.json({ liked: !alreadyLiked, likeCount: updated.likes.length });
}

async function deleteComment(req, res) {
    const result = await commentModel.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: 'Comment not found' });
    res.json({ message: 'Comment deleted' });
}

module.exports = { createComment, getComments, updateComment, toggleLike, deleteComment };
