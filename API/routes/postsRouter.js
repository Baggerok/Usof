const express = require('express');
const router = express.Router();

const postsController = require('../controllers/postsController');
const commentsController = require('../controllers/commentsController');
const { authenticateToken, optionalAuthenticateToken } = require('../middlewares/authMiddleware');
const { createImageUpload } = require('../middlewares/uploadMiddleware');

const postImageUpload = createImageUpload({
    directory: 'uploads/posts/',
    fieldName: 'images',
    maxFiles: 3,
    prefix: 'post'
});

// GET /api/posts
router.get('/', optionalAuthenticateToken, postsController.getAllPosts);
// POST /api/posts/
router.post('/', authenticateToken, postImageUpload.array('images', 3), postsController.createPost);
// GET /api/posts/:post_id
router.get('/:post_id', optionalAuthenticateToken, postsController.getPostById);
// PATCH /api/posts/:post_id
router.patch('/:post_id', authenticateToken, postImageUpload.array('images', 3), postsController.updatePost);
// DELETE /api/posts/:post_id
router.delete('/:post_id', authenticateToken, postsController.deletePost);
// GET & POST /api/posts/:post_id/comments
router.get('/:post_id/comments', optionalAuthenticateToken, commentsController.getCommentsByPost);
router.post('/:post_id/comments', authenticateToken, commentsController.createComment);
router.post('/:post_id/comments/:comment_id', authenticateToken, commentsController.createReply);
// GET /api/posts/:post_id/categories
router.get('/:post_id/categories', postsController.getPostCategories);
// GET, POST, DELETE /api/posts/:post_id/like
router.get('/:post_id/like', postsController.getPostLikes);
router.post('/:post_id/like', authenticateToken, postsController.addPostLike);
router.delete('/:post_id/like', authenticateToken, postsController.deletePostLike);

// favorites + subscriptions
router.post('/:post_id/favorite', authenticateToken, postsController.toggleFavorite);
router.delete('/:post_id/favorite', authenticateToken, postsController.toggleFavorite);
router.post('/:post_id/subscribe', authenticateToken, postsController.toggleSubscription);
router.delete('/:post_id/subscribe', authenticateToken, postsController.toggleSubscription);

module.exports = router;