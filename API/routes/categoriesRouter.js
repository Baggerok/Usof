const express = require('express');
const router = express.Router();
const categoriesController = require('../controllers/categoriesController');
const { authenticateToken, requireAdmin } = require('../middlewares/authMiddleware');

router.get('/', categoriesController.getAllCategories);
router.get('/:category_id', categoriesController.getCategoryById);
router.get('/:category_id/posts', categoriesController.getPostsByCategory);
router.post('/', authenticateToken, requireAdmin, categoriesController.createCategory);
router.patch('/:category_id', authenticateToken, requireAdmin, categoriesController.updateCategory);
router.delete('/:category_id', authenticateToken, requireAdmin, categoriesController.deleteCategory);

module.exports = router;