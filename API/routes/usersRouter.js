const express = require('express');
const router = express.Router();

const usersController = require("../controllers/usersController");
const postsController = require("../controllers/postsController");
const { authenticateToken, requireAdmin } = require("../middlewares/authMiddleware");
const upload = require("../middlewares/uploadMiddleware");

router.get("/", authenticateToken, requireAdmin, usersController.getAllUsers);
router.get("/favorites", authenticateToken, postsController.getUserFavorites);
router.get("/subscriptions", authenticateToken, postsController.getUserSubscriptions);
router.get("/notifications", authenticateToken, postsController.getUserNotifications);
router.patch("/notifications/read", authenticateToken, postsController.markUserNotificationsRead);
router.get("/:user_id/comments", authenticateToken, usersController.getUserComments);
router.get("/:user_id/profile", authenticateToken, usersController.getUserProfile);
router.patch("/password", authenticateToken, usersController.changePassword);
router.get("/:user_id", authenticateToken, usersController.getUserById);
router.post("/", authenticateToken, requireAdmin, usersController.createUser);
router.patch("/avatar", authenticateToken, upload.single('avatar'), usersController.uploadAvatar);
router.patch("/:user_id", authenticateToken, usersController.updateUser);
router.patch("/:user_id/password", authenticateToken, usersController.changePassword);
router.delete("/:user_id", authenticateToken, usersController.deleteUser);

module.exports = router;