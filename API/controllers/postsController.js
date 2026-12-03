const Post = require("../models/postsModel");
const Like = require("../models/likesModel");
const FavoritesModel = require("../models/favoritesModel");
const SubscriptionsModel = require("../models/subscriptionsModel");
const NotificationsModel = require("../models/notificationsModel");
const { parsePagination, buildPagination } = require("../utils/pagination");

class postsController {
    // GET /api/posts - Публичный эндпоинт с фильтрацией и сортировкой
    static async getAllPosts(req, res) {
        if (
            req.query.author_id !== undefined &&
            (!/^\d+$/.test(String(req.query.author_id)) ||
                !Number.isSafeInteger(Number(req.query.author_id)) ||
                Number(req.query.author_id) <= 0)
        ) {
            return res.status(400).json({
                success: false,
                message: "author_id must be a positive integer"
            });
        }

        if (
            req.query.subscribed !== undefined &&
            req.query.subscribed !== 'true' &&
            req.query.subscribed !== 'false'
        ) {
            return res.status(400).json({
                success: false,
                message: "subscribed must be 'true' or 'false'"
            });
        }
        if (req.query.subscribed === 'true' && !req.user?.id) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to view subscribed posts"
            });
        }
        if (
            req.query.favorited !== undefined &&
            req.query.favorited !== 'true' &&
            req.query.favorited !== 'false'
        ) {
            return res.status(400).json({
                success: false,
                message: "favorited must be 'true' or 'false'"
            });
        }
        if (req.query.favorited === 'true' && !req.user?.id) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to view favorite posts"
            });
        }

        if (
            req.query.search !== undefined &&
            (typeof req.query.search !== 'string' || req.query.search.length > 200)
        ) {
            return res.status(400).json({
                success: false,
                message: "Search must be a string no longer than 200 characters"
            });
        }

        const pagination = parsePagination(req.query);
        if (pagination.error) {
            return res.status(400).json({ success: false, message: pagination.error });
        }

        try {
            const result = await Post.getAll(req.user, req.query, pagination);
            
            return res.json({
                success: true,
                count: result.data.length,
                pagination: buildPagination(pagination.page, pagination.limit, result.total),
                data: result.data
            });
        } catch (e) {
            console.error("Error in getAllPosts:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // GET /api/posts/:post_id - Публичный эндпоинт
    static async getPostById(req, res) {
        const { post_id } = req.params;

        try {
            const post = await Post.getById(post_id, req.user);
            if (!post) {
                return res.status(404).json({ success: false, message: "Post not found" });
            }

            return res.json({ success: true, data: post });
        } catch (e) {
            console.error("Error in getPostById:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // GET /api/posts/:post_id/categories - Получить категории поста
    static async getPostCategories(req, res) {
        const { post_id } = req.params;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Post ID"
            });
        }

        try {
            const post = new Post({ id: post_id });
            const found = await post.find(post_id);

            if (!found) {
                return res.status(404).json({
                    success: false,
                    message: `Post with ID ${post_id} not found`
                });
            }

            const categories = await post.getCategories();

            return res.json({
                success: true,
                count: categories.length,
                data: categories
            });
        } catch (e) {
            console.error("Error in getPostCategories:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while fetching post categories"
            });
        }
    }

    // POST /api/posts - Создать новый пост (title, content, categories)
    static async createPost(req, res) {
        const uploadedFiles = Array.isArray(req.files) ? req.files : [];
        const categories = Post.normalizeCategories(req.body.categories);
        const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
        const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';

        if (!title || !content || categories.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Missing required parameters: title, content, and categories (array of IDs)"
            });
        }

        try {
            const newPost = new Post({
                author_id: req.user.id,
                title,
                content,
                status: 'active'
            });

            await newPost.save();
            await newPost.setCategories(categories);
            const images = await Post.attachImages(newPost.id, uploadedFiles);

            delete newPost.table;

            return res.status(201).json({
                success: true,
                message: "Post created successfully",
                data: {
                    ...newPost,
                    categories: categories.map((categoryId) => ({ id: Number(categoryId), title: categoryId })),
                    comments_count: 0,
                    images
                }
            });
        } catch (e) {
            console.error("Error in createPost:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while creating post"
            });
        }
    }

    // PATCH /api/posts/:post_id - The author edits content; admins can only hide posts.
    static async updatePost(req, res) {
        const { post_id } = req.params;
        const uploadedFiles = Array.isArray(req.files) ? req.files : [];
        const rawCategories = req.body.categories;
        const categories = rawCategories === undefined ? undefined : Post.normalizeCategories(rawCategories);
        const title = req.body.title === undefined ? undefined : String(req.body.title).trim();
        const content = req.body.content === undefined ? undefined : String(req.body.content).trim();
        const status = req.body.status;
        let removedImageIds = [];

        if (req.body.removed_image_ids !== undefined) {
            try {
                const parsed = JSON.parse(String(req.body.removed_image_ids));
                removedImageIds = Array.isArray(parsed) ? parsed : [];
            } catch (error) {
                removedImageIds = [];
            }
        }

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Post ID"
            });
        }

        try {
            const post = new Post({ id: post_id });
            const found = await post.find(post_id);

            if (!found) {
                return res.status(404).json({
                    success: false,
                    message: `Post with ID ${post_id} not found`
                });
            }

            const isPostAuthor = Number(post.author_id) === Number(req.user.id);
            if (!isPostAuthor && req.user.role !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. Only the post author or an admin can manage this post"
                });
            }

            if (
                req.user.role === 'admin' &&
                !isPostAuthor &&
                (title !== undefined || content !== undefined || categories !== undefined)
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Admins can only hide posts"
                });
            }

            if (title !== undefined) post.title = title;
            if (content !== undefined) post.content = content;
            if (status !== undefined) {
                if (!['active', 'inactive'].includes(status)) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid status value. Allowed: 'active', 'inactive'"
                    });
                }
                post.status = status;
            }

            await post.save();

            if (categories !== undefined) {
                await post.setCategories(categories);
            }

            if (removedImageIds.length > 0) {
                await Post.removeImages(post_id, removedImageIds);
            }

            const currentImages = await Post.getImagesForPost(post_id);
            const allowedNewUploads = Math.max(0, 3 - currentImages.length);
            if (uploadedFiles.length > 0 && allowedNewUploads > 0) {
                const filesToAttach = uploadedFiles.slice(0, allowedNewUploads);
                if (filesToAttach.length > 0) {
                    await Post.attachImages(post_id, filesToAttach);
                }
            }

            const changedFields = [];
            if (title !== undefined) changedFields.push('title');
            if (content !== undefined) changedFields.push('content');
            if (status !== undefined) changedFields.push('status');
            if (categories !== undefined) changedFields.push('categories');

            if (changedFields.length > 0) {
                await NotificationsModel.notifySubscribers({
                    postId: Number(post_id),
                    actorUserId: req.user.id,
                    type: 'update',
                    message: `${req.user.login || 'Someone'} updated the post`
                });
            }

            const updatedPost = await Post.getById(post_id, req.user);

            return res.json({
                success: true,
                message: "Post updated successfully",
                data: updatedPost
            });
        } catch (e) {
            console.error("Error in updatePost:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while updating post"
            });
        }
    }

    // DELETE /api/posts/:post_id - Удалить пост (Только создатель или Admin)
    static async deletePost(req, res) {
        const { post_id } = req.params;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Post ID"
            });
        }

        try {
            const post = new Post({ id: post_id });
            const found = await post.find(post_id);

            if (!found) {
                return res.status(404).json({
                    success: false,
                    message: `Post with ID ${post_id} not found`
                });
            }

            // Проверка прав: Только Автор или Admin
            if (Number(post.author_id) !== req.user.id && req.user.role !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. Only the author or an admin can delete this post"
                });
            }

            const deleted = await Post.deleteWithRatingCleanup(post_id);

            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: `Post with ID ${post_id} not found`
                });
            }

            return res.json({
                success: true,
                message: `Post with ID ${post_id} deleted successfully`
            });
        } catch (e) {
            console.error("Error in deletePost:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while deleting post"
            });
        }
    }

    // GET /api/posts/:post_id/like
    static async getPostLikes(req, res) {
        const { post_id } = req.params;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID" });
        }

        try {
            const likes = await Like.getLikes(post_id, 'post');
            return res.json({ success: true, count: likes.length, data: likes });
        } catch (e) {
            console.error("Error in getPostLikes:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // POST /api/posts/:post_id/like
    static async addPostLike(req, res) {
        const { post_id } = req.params;
        const { type, count, author } = req.body;
        const userId = req.user.id;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID" });
        }

        if (!['like', 'dislike'].includes(type)) {
            return res.status(400).json({ success: false, message: "Type must be 'like' or 'dislike'" });
        }

        if (count !== undefined || author === 'system') {
            return res.status(403).json({ success: false, message: "System vote injection is disabled" });
        }

        try {
            const result = await Like.toggleVote({
                userId,
                targetId: post_id,
                targetType: 'post',
                voteType: type
            });
            if (result.status === 200) {
                await NotificationsModel.notifyPostAuthor({
                    postId: Number(post_id),
                    actorUserId: userId,
                    type,
                    message: `${req.user.login || 'Someone'} ${type === 'like' ? 'liked' : 'disliked'} your post`
                });
                if (type === 'like') {
                    await NotificationsModel.notifyPostMilestone(Number(post_id), 'likes');
                }
            }
            return res.status(result.status).json({
                success: result.status === 200,
                message: result.message
            });
        } catch (e) {
            console.error("Error in addPostLike:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // DELETE /api/posts/:post_id/like
    static async deletePostLike(req, res) {
        const { post_id } = req.params;
        const userId = req.user.id;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID" });
        }

        try {
            const result = await Like.deleteVote({
                userId,
                targetId: post_id,
                targetType: 'post'
            });
            return res.status(result.status).json({
                success: result.status === 200,
                message: result.message
            });
        } catch (e) {
            console.error("Error in deletePostLike:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    static async toggleFavorite(req, res) {
        const { post_id } = req.params;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID" });
        }

        try {
            const result = await FavoritesModel.toggleFavorite({
                userId: req.user.id,
                postId: Number(post_id)
            });

            return res.status(result.status).json({
                success: result.status === 200,
                message: result.message,
                action: result.action || null
            });
        } catch (e) {
            console.error("Error in toggleFavorite:", e);
            return res.status(500).json({ success: false, message: "Server error while updating favorites" });
        }
    }

    static async toggleSubscription(req, res) {
        const { post_id } = req.params;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID" });
        }

        try {
            const result = await SubscriptionsModel.toggleSubscription({
                userId: req.user.id,
                postId: Number(post_id)
            });
            if (result.status === 200 && result.action === 'added') {
                await NotificationsModel.notifyPostAuthor({
                    postId: Number(post_id),
                    actorUserId: req.user.id,
                    type: 'subscription',
                    message: `${req.user.login || 'Someone'} subscribed to your post`
                });
            }

            return res.status(result.status).json({
                success: result.status === 200,
                message: result.message,
                action: result.action || null
            });
        } catch (e) {
            console.error("Error in toggleSubscription:", e);
            return res.status(500).json({ success: false, message: "Server error while updating subscription" });
        }
    }

    static async getUserFavorites(req, res) {
        try {
            const items = await FavoritesModel.getByUser(req.user.id);
            return res.json({ success: true, count: items.length, data: items });
        } catch (e) {
            console.error("Error in getUserFavorites:", e);
            return res.status(500).json({ success: false, message: "Server error while fetching favorites" });
        }
    }

    static async getUserSubscriptions(req, res) {
        try {
            const items = await SubscriptionsModel.getByUser(req.user.id);
            return res.json({ success: true, count: items.length, data: items });
        } catch (e) {
            console.error("Error in getUserSubscriptions:", e);
            return res.status(500).json({ success: false, message: "Server error while fetching subscriptions" });
        }
    }

    static async getUserNotifications(req, res) {
        const unreadOnly = req.query.unread_only;
        if (
            unreadOnly !== undefined &&
            unreadOnly !== 'true' &&
            unreadOnly !== 'false'
        ) {
            return res.status(400).json({
                success: false,
                message: "unread_only must be 'true' or 'false'"
            });
        }

        try {
            const items = await NotificationsModel.getForUser(
                req.user.id,
                unreadOnly === 'true'
            );
            return res.json({ success: true, count: items.length, data: items });
        } catch (e) {
            console.error("Error in getUserNotifications:", e);
            return res.status(500).json({ success: false, message: "Server error while fetching notifications" });
        }
    }

    static async markUserNotificationsRead(req, res) {
        const { notification_ids: notificationIds, all } = req.body || {};
        if (
            all !== true &&
            (!Array.isArray(notificationIds) ||
                notificationIds.length === 0 ||
                notificationIds.length > 200 ||
                notificationIds.some((id) => !Number.isSafeInteger(Number(id)) || Number(id) <= 0))
        ) {
            return res.status(400).json({
                success: false,
                message: "Provide notification_ids as a non-empty array of up to 200 positive IDs, or set all to true"
            });
        }

        try {
            const affectedCount = all
                ? await NotificationsModel.markAllAsRead(req.user.id)
                : await NotificationsModel.markAsRead(
                    req.user.id,
                    [...new Set(notificationIds.map(Number))]
                );
            return res.json({ success: true, affected_count: affectedCount });
        } catch (e) {
            console.error("Error in markUserNotificationsRead:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while marking notifications as read"
            });
        }
    }
}

module.exports = postsController;