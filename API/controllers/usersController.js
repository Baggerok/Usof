const User = require('../models/usersModel');
const Comment = require('../models/commentsModel');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const Token = require('../models/tokensModel');
const AuthController = require('./authController');
const db = require('../database/db');
const { parsePagination, buildPagination } = require('../utils/pagination');

class usersController {
    static async getUserComments(req, res) {
        const userId = Number(req.params.user_id);
        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid or missing User ID"
            });
        }

        const pagination = parsePagination(req.query);
        if (pagination.error) {
            return res.status(400).json({ success: false, message: pagination.error });
        }

        try {
            const result = await Comment.getByAuthorId(userId, pagination, {
                role: req.user.role,
                userId: req.user.id
            });
            return res.json({
                success: true,
                count: result.data.length,
                pagination: buildPagination(pagination.page, pagination.limit, result.total),
                data: result.data
            });
        } catch (error) {
            console.error(`Error in getUserComments (ID: ${userId}):`, error);
            return res.status(500).json({
                success: false,
                message: "Server error while fetching user comments"
            });
        }
    }

    static async getUserProfile(req, res) {
        const userId = Number(req.params.user_id);
        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid or missing User ID"
            });
        }

        try {
            const canViewEmail =
                String(req.user.id) === String(userId) || req.user.role === 'admin';
            const profile = await User.getProfileSummary(userId, canViewEmail);

            if (!profile) {
                return res.status(404).json({
                    success: false,
                    message: `User with ID ${userId} not found`
                });
            }

            return res.json({ success: true, data: profile });
        } catch (error) {
            console.error(`Error in getUserProfile (ID: ${userId}):`, error);
            return res.status(500).json({
                success: false,
                message: "Server error while fetching user profile"
            });
        }
    }

    static async getAllUsers(req, res) {
        const pagination = parsePagination(req.query);
        if (pagination.error) {
            return res.status(400).json({ success: false, message: pagination.error });
        }

        try {
            const result = await User.findAll(pagination);

            return res.json({
                success: true,
                count: result.data.length,
                pagination: buildPagination(pagination.page, pagination.limit, result.total),
                data: result.data
            });
        } catch (e) {
            console.error("Error in getAllUsers:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while fetching users"
            });
        }
            delete newUser.password_hash;
            delete newUser.table;

    }

    static async getUserById(req, res) {
        const { user_id: id } = req.params;

        if (!id || isNaN(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid or missing User ID"
            });
        }

        try {
            const user = new User({ id });
            const isFound = await user.find(id);

            if (!isFound) {
                return res.status(404).json({
                    success: false,
                    message: `User with ID ${id} not found`
                });
            }

            delete user.password_hash;
            delete user.table;

            return res.json({
                success: true,
                data: user
            });
        } catch (e) {
            console.error(`Error in getUserById (ID: ${id}):`, e);
            return res.status(500).json({
                success: false,
                message: "Server error while fetching user"
            });
        }
    }

    static async createUser(req, res) {
        const { login, email, password, password_confirmation, full_name, role} = req.body;
        const emailConfirmed = parseEmailConfirmed(req.body.email_confirmed);

        if (Object.hasOwn(req.body, 'email_confirmed') && emailConfirmed === null) {
            return res.status(400).json({
                success: false,
                message: "email_confirmed must be true, false, 1, 0, \"true\", or \"false\""
            });
        }

        if (password !== password_confirmation) {
            return res.status(400).json({ 
                success: false, 
                message: "Passwords do not match" 
            });
        }

        try {
            const password_hash = await bcrypt.hash(password, 10);

            const userData = {
                login,
                email,
                full_name,
                password_hash,
                role
            };
            if (Object.hasOwn(req.body, 'email_confirmed')) {
                userData.email_confirmed = emailConfirmed;
            }

            const newUser = new User(userData);

            await newUser.save();

            return res.status(201).json({
                success: true,
                user: newUser
            });
        } catch (e) {
            return res.status(500).json({
                success: false,
                message: "Server error while creating user"
            });
        }
    }

    static async uploadAvatar(req, res) {
        let avatarPath = null;

        if (req.file) {
            avatarPath = req.file.path.replace(/\\/g, "/");
        } 

        else if (req.body && (req.body.profile_picture || req.body.avatar)) {
            avatarPath = req.body.profile_picture || req.body.avatar;
        }

        if (!avatarPath) {
            return res.status(400).json({
                success: false,
                message: "Please provide either an image file or a valid profile_picture URL"
            });
        }

        try {
            const targetUserId = req.user.role === 'admin' && req.body?.id
                ? req.body.id
                : req.user.id;
            const user = new User({ id: targetUserId });
            const isFound = await user.find(targetUserId);

            if (!isFound) {
                await removeAvatarFile(req.file?.path);
                return res.status(404).json({
                    success: false,
                    message: "User not found"
                });
            }

            const previousAvatarPath = user.profile_picture;
            user.profile_picture = avatarPath;
            await user.save();
            if (previousAvatarPath !== avatarPath) {
                await removeAvatarFile(previousAvatarPath);
            }

            delete user.password_hash;
            delete user.table;

            return res.json({
                success: true,
                message: "Avatar updated successfully",
                data: user
            });
        } catch (e) {
            await removeAvatarFile(req.file?.path);
            console.error("Error in uploadAvatar:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while updating avatar"
            });
        }
    }

    static async updateUser(req, res) {
        const { user_id } = req.params;
        const body = req.body || {};

        if (!user_id || isNaN(user_id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid User ID"
            });
        }

        if (Number(user_id) !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only update your own profile."
            });
        }

        if (Object.hasOwn(body, 'email_confirmed')) {
            if (req.user.role !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: "Only admins can change email confirmation status"
                });
            }
            if (parseEmailConfirmed(body.email_confirmed) === null) {
                return res.status(400).json({
                    success: false,
                    message: "email_confirmed must be true, false, 1, 0, \"true\", or \"false\""
                });
            }
        }

        try {
            const user = new User({ id: user_id });
            const found = await user.find(user_id);

            if (!found) {
                return res.status(404).json({
                    success: false,
                    message: `User with ID ${user_id} not found`
                });
            }

            for (const [field, maxLength] of [['login', 50], ['full_name', 100], ['email', 100]]) {
                if (!Object.hasOwn(body, field)) continue;
                if (typeof body[field] !== 'string' || !body[field].trim()) {
                    return res.status(400).json({
                        success: false,
                        message: `${field} must be a non-empty string`
                    });
                }

                const value = body[field].trim();
                if (value.length > maxLength) {
                    return res.status(400).json({
                        success: false,
                        message: `${field} must be ${maxLength} characters or fewer`
                    });
                }

                if (field === 'email') {
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                        return res.status(400).json({
                            success: false,
                            message: "Please provide a valid email address"
                        });
                    }

                    if (value.toLowerCase() !== String(user.email).toLowerCase()) {
                        const [existingEmails] = await db.query(
                            `SELECT id
                             FROM ${process.env.DB_NAME}.users
                             WHERE id <> ? AND email = ?
                             LIMIT 1`,
                            [user.id, value]
                        );
                        if (existingEmails.length > 0) {
                            return res.status(400).json({
                                success: false,
                                message: "Email is already taken"
                            });
                        }

                        user.email = value;
                        user.email_confirmed = 1;
                    }
                } else {
                    user[field] = value;
                }
            }

            if (Object.hasOwn(body, 'role') && req.user.role === 'admin') {
                if (!['user', 'admin'].includes(body.role)) {
                    return res.status(400).json({
                        success: false,
                        message: "role must be 'user' or 'admin'"
                    });
                }
                user.role = body.role;
            }
            if (Object.hasOwn(body, 'email_confirmed') && req.user.role === 'admin') {
                user.email_confirmed = parseEmailConfirmed(body.email_confirmed);
            }

            await user.save();

            delete user.password_hash;
            delete user.table;

            return res.json({
                success: true,
                message: "User data successfully changed",
                email_confirmation_sent: false,
                user
            });
        } catch (e) {
            console.error("Error in updateUser:", e);

            if (e.code === 'ER_DUP_ENTRY' || e.errno === 1062) {
                const field = e.message.includes('login') ? 'Login' : 'Email';
                return res.status(400).json({
                    success: false,
                    message: `${field} is already taken`
                });
            }

            return res.status(500).json({
                success: false,
                message: "Server error while updating user"
            });
        }
    }

    static async changePassword(req, res) {
        const targetUserId = Number(req.params.user_id ?? req.user.id);
        const { currentPassword, newPassword, password_confirmation } = req.body || {};

        if (!targetUserId || Number.isNaN(targetUserId)) {
            return res.status(400).json({ success: false, message: "Invalid User ID" });
        }

        if (Number(targetUserId) !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: "Access denied. You can change only your own password." });
        }

        if (typeof newPassword !== 'string' || typeof currentPassword !== 'string' || !newPassword || !currentPassword) {
            return res.status(400).json({ success: false, message: "Current password and new password are required" });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({ success: false, message: "New password must be at least 8 characters long" });
        }

        if (
            password_confirmation !== undefined &&
            (typeof password_confirmation !== 'string' || newPassword !== password_confirmation)
        ) {
            return res.status(400).json({ success: false, message: "Passwords do not match" });
        }

        try {
            const user = new User({ id: targetUserId });
            const found = await user.find(targetUserId);

            if (!found) {
                return res.status(404).json({ success: false, message: `User with ID ${targetUserId} not found` });
            }

            const passwordMatches = await bcrypt.compare(currentPassword, user.password_hash);
            if (!passwordMatches && req.user.role !== 'admin') {
                return res.status(401).json({ success: false, message: "Current password is incorrect" });
            }

            if (newPassword === currentPassword) {
                return res.status(400).json({ success: false, message: "New password must be different from the current one" });
            }

            user.password_hash = await bcrypt.hash(newPassword, 10);
            await user.save();

            await new Token({ user_id: targetUserId, type: 'REFRESH' }).deleteByUserIdAndType();
            await new Token({ user_id: targetUserId, type: 'PASSWORD_RESET' }).deleteByUserIdAndType();

            return res.json({
                success: true,
                message: "Password changed successfully. All existing sessions were invalidated."
            });
        } catch (e) {
            console.error("Error in changePassword:", e);
            return res.status(500).json({ success: false, message: "Server error while changing password" });
        }
    }

    static async deleteUser(req, res) {
        const { user_id } = req.params;

        if (!user_id || isNaN(user_id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid User ID"
            });
        }

        if (Number(user_id) !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only delete your own profile."
            });
        }

        try {
            const user = new User({ id: user_id });
            const found = await user.find(user_id);

            if (!found) {
                return res.status(404).json({
                    success: false,
                    message: `User with ID ${user_id} not found`
                });
            }

            const deletedId = Number(user_id);
            const previousAvatarPath = user.profile_picture;
            user.login = `deleted-${deletedId}-${crypto.randomBytes(8).toString('hex')}`;
            user.email = `deleted-${deletedId}-${crypto.randomBytes(8).toString('hex')}@deleted.invalid`;
            user.full_name = 'deleted';
            user.profile_picture = null;
            user.password_hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
            user.email_confirmed = 0;
            user.role = 'user';
            await user.save();
            await new Token({ user_id: deletedId }).deleteByUserId();
            await removeAvatarFile(previousAvatarPath);

            return res.json({
                success: true,
                message: `User with ID ${user_id} successfully deleted`
            });
        } catch (e) {
            console.error("Error in deleteUser:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while deleting user"
            });
        }
    }
}

function parseEmailConfirmed(value) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (normalized === 'true' || normalized === '1') return true;
        if (normalized === 'false' || normalized === '0') return false;
    }
    return null;
}

async function removeAvatarFile(avatarPath) {
    if (typeof avatarPath !== 'string' || path.isAbsolute(avatarPath)) return;

    const avatarDirectory = path.resolve(__dirname, '..', 'uploads', 'avatars');
    const filePath = path.resolve(__dirname, '..', avatarPath);
    const relativePath = path.relative(avatarDirectory, filePath);
    if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) return;

    try {
        await fs.unlink(filePath);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.error("Error removing old avatar:", error);
        }
    }
}

module.exports = usersController;