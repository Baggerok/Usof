const express = require('express');
const router = express.Router();
const commentsController = require('../controllers/commentsController');
const { authenticateToken, optionalAuthenticateToken, requireAdmin } = require('../middlewares/authMiddleware');

router.get('/', authenticateToken, requireAdmin, commentsController.getAllComments);
// GET /api/comments/:comment_id
router.get('/:comment_id', optionalAuthenticateToken, commentsController.getCommentById);
// PATCH /api/comments/:comment_id
router.patch('/:comment_id', authenticateToken, commentsController.updateComment);
// DELETE /api/comments/:comment_id
router.delete('/:comment_id', authenticateToken, commentsController.deleteComment);
// GET, POST, DELETE /api/comments/:comment_id/like
router.get('/:comment_id/like', commentsController.getCommentLikes);
router.post('/:comment_id/like', authenticateToken, commentsController.addCommentLike);
router.delete('/:comment_id/like', authenticateToken, commentsController.deleteCommentLike);

module.exports = router;