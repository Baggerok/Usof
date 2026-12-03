const express = require('express');
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middlewares/authMiddleware');

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/current-user", authenticateToken, authController.currentUser);
router.post("/refresh", authController.refreshToken);
router.post("/logout", authController.logout);
router.get("/verify-email", authController.verifyEmail);
router.post("/password-reset", authController.requestPasswordReset);
router.post("/password-reset/:confirm_token", authController.confirmPasswordReset);

module.exports = router;