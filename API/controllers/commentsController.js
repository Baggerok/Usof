const Comment = require("../models/commentsModel");
const Like = require("../models/likesModel");
const Post = require("../models/postsModel");
const NotificationsModel = require("../models/notificationsModel");
const db = require("../database/db");
const { parsePagination, buildPagination } = require("../utils/pagination");

class commentsController {
    static async getAllComments(req, res) {
        const pagination = parsePagination(req.query);
        if (pagination.error) {
            return res.status(400).json({ success: false, message: pagination.error });
        }

        try {
            const workspace = process.env.DB_NAME;
            const offset = (pagination.page - 1) * pagination.limit;
            const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM ${workspace}.comments`);
            const [rows] = await db.query(`
                SELECT c.id, c.post_id, c.author_id, c.parent_id, c.content, c.status, c.rating,
                       u.login AS author_login, p.title AS post_title,
                       parent.content AS parent_content,
                       c.publish_date AS created_at
                FROM ${workspace}.comments c
                LEFT JOIN ${workspace}.users u ON u.id = c.author_id
                LEFT JOIN ${workspace}.posts p ON p.id = c.post_id
                LEFT JOIN ${workspace}.comments parent ON parent.id = c.parent_id
                ORDER BY c.id DESC
                LIMIT ? OFFSET ?
            `, [pagination.limit, offset]);
            return res.json({
                success: true,
                count: rows.length,
                pagination: buildPagination(pagination.page, pagination.limit, countRows[0].total),
                data: rows
            });
        } catch (error) {
            console.error('Error in getAllComments:', error);
            return res.status(500).json({ success: false, message: 'Server error fetching comments' });
        }
    }

    // GET /api/posts/:post_id/comments - Публичный
    static async getCommentsByPost(req, res) {
        const { post_id } = req.params;
        const sort = req.query.sort || 'oldest';
        const allowedSorts = ['oldest', 'newest', 'popular'];
        const pagination = parsePagination(req.query);

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID" });
        }
        if (!allowedSorts.includes(sort)) {
            return res.status(400).json({
                success: false,
                message: "Invalid sort. Allowed: oldest, newest, popular"
            });
        }
        if (pagination.error) {
            return res.status(400).json({ success: false, message: pagination.error });
        }

        try {
            const result = await Comment.getByPostId(post_id, sort, pagination, {
                role: req.user?.role,
                userId: req.user?.id
            });
            return res.json({
                success: true,
                count: result.data.length,
                pagination: buildPagination(pagination.page, pagination.limit, result.total),
                data: result.data
            });
        } catch (e) {
            console.error("Error in getCommentsByPost:", e);
            return res.status(500).json({ success: false, message: "Server error fetching comments" });
        }
    }

    // POST /api/posts/:post_id/comments/:comment_id
    static async createReply(req, res) {
        const { post_id, comment_id } = req.params;
        const { content } = req.body;

        if (!post_id || isNaN(post_id) || !comment_id || isNaN(comment_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID or Comment ID" });
        }
        if (!content || !content.trim()) {
            return res.status(400).json({ success: false, message: "Reply content is required" });
        }

        try {
            const parent = new Comment({ id: comment_id });
            const parentExists = await parent.find(comment_id);

            if (!parentExists || Number(parent.post_id) !== Number(post_id) || !['active', 'deleted'].includes(parent.status)) {
                return res.status(404).json({ success: false, message: "Parent comment not found" });
            }

            const post = new Post({ id: parent.post_id });
            const postExists = await post.find(parent.post_id);
            if (!postExists || post.status !== 'active') {
                return res.status(404).json({ success: false, message: "Post not found" });
            }

            const reply = new Comment({
                author_id: req.user.id,
                post_id: Number(parent.post_id),
                parent_id: Number(comment_id),
                content: content.trim()
            });
            await reply.save();

            const actorName = req.user.login || 'Someone';
            const directRecipients = new Map();
            if (Number(parent.author_id) !== Number(req.user.id)) {
                directRecipients.set(Number(parent.author_id), `${actorName} replied to your comment`);
            }
            if (
                Number(post.author_id) !== Number(req.user.id) &&
                !directRecipients.has(Number(post.author_id))
            ) {
                directRecipients.set(
                    Number(post.author_id),
                    `${actorName} commented on your post`
                );
            }

            await NotificationsModel.notifySubscribers({
                postId: Number(parent.post_id),
                actorUserId: req.user.id,
                type: 'comment',
                message: `${actorName} replied to a comment`,
                excludeUserIds: [...directRecipients.keys()]
            });
            await Promise.all([...directRecipients].map(([recipientId, message]) =>
                NotificationsModel.notifyUser({
                    userId: recipientId,
                    postId: Number(parent.post_id),
                    actorUserId: req.user.id,
                    type: 'comment',
                    message
                })
            ));
            await NotificationsModel.notifyPostMilestone(Number(parent.post_id), 'comments');

            delete reply.table;
            return res.status(201).json({
                success: true,
                message: "Reply created successfully",
                data: reply
            });
        } catch (e) {
            console.error("Error in createReply:", e);
            return res.status(500).json({ success: false, message: "Server error creating reply" });
        }
    }

    // POST /api/posts/:post_id/comments - Создать комментарий (Нужен content)
    static async createComment(req, res) {
        const { post_id } = req.params;
        const { content } = req.body;

        if (!post_id || isNaN(post_id)) {
            return res.status(400).json({ success: false, message: "Invalid Post ID" });
        }

        if (!content || !content.trim()) {
            return res.status(400).json({ success: false, message: "Comment content is required" });
        }

        try {
            // Проверяем существование поста
            const post = new Post({ id: post_id });
            const postExists = await post.find(post_id);
            if (!postExists) {
                return res.status(404).json({ success: false, message: "Post not found" });
            }

            if (post.status !== 'active') {
                return res.status(404).json({ success: false, message: "Post not found" });
            }

            const newComment = new Comment({
                author_id: req.user.id,
                post_id: Number(post_id),
                content: content.trim()
            });

            await newComment.save();

            const actorName = req.user.login || 'Someone';
            await NotificationsModel.notifySubscribers({
                postId: Number(post_id),
                actorUserId: req.user.id,
                type: 'comment',
                message: `${actorName} commented on the post`,
                excludeUserIds: [post.author_id]
            });
            await NotificationsModel.notifyUser({
                userId: post.author_id,
                postId: Number(post_id),
                actorUserId: req.user.id,
                type: 'comment',
                message: `${actorName} commented on your post`
            });
            await NotificationsModel.notifyPostMilestone(Number(post_id), 'comments');

            delete newComment.table;

            return res.status(201).json({
                success: true,
                message: "Comment created successfully",
                data: newComment
            });
        } catch (e) {
            console.error("Error in createComment:", e);
            return res.status(500).json({ success: false, message: "Server error creating comment" });
        }
    }

    // GET /api/comments/:comment_id - Публичный
    static async getCommentById(req, res) {
        const { comment_id } = req.params;

        if (!comment_id || isNaN(comment_id)) {
            return res.status(400).json({ success: false, message: "Invalid Comment ID" });
        }

        try {
            const comment = new Comment({ id: comment_id });
            const found = await comment.find(comment_id);

            if (
                !found ||
                (!['active', 'deleted'].includes(comment.status) && req.user?.role !== 'admin')
            ) {
                return res.status(404).json({ success: false, message: "Comment not found" });
            }

            delete comment.table;
            return res.json({ success: true, data: comment });
        } catch (e) {
            console.error("Error in getCommentById:", e);
            return res.status(500).json({ success: false, message: "Server error fetching comment" });
        }
    }

    // PATCH /api/comments/:comment_id
    static async updateComment(req, res) {
        const { comment_id } = req.params;
        const { content, status } = req.body;

        if (!comment_id || isNaN(comment_id)) {
            return res.status(400).json({ success: false, message: "Invalid Comment ID" });
        }

        try {
            const comment = new Comment({ id: comment_id });
            const found = await comment.find(comment_id);

            if (!found) {
                return res.status(404).json({ success: false, message: "Comment not found" });
            }

            const isAuthor = Number(comment.author_id) === req.user.id;
            const isAdmin = req.user.role === 'admin';

            // 1. Проверка базвых прав доступа
            if (!isAuthor && !isAdmin) {
                return res.status(403).json({ success: false, message: "Access denied" });
            }
            if (comment.status === 'deleted') {
                return res.status(409).json({ success: false, message: "Deleted comments cannot be changed" });
            }

            // 2. Изменение текста комментария (Доступно ТОЛЬКО автору)
            if (content !== undefined) {
                if (!isAuthor) {
                    return res.status(403).json({ 
                        success: false, 
                        message: "Admins are not allowed to edit user comment content" 
                    });
                }
                if (typeof content !== 'string' || !content.trim()) {
                    return res.status(400).json({ success: false, message: "Content cannot be empty" });
                }
                comment.content = content.trim();
                comment.edited_at = new Date();
            }

            // 3. Authors and admins can change comment status.
            if (status !== undefined) {
                if (!isAuthor && !isAdmin) {
                    return res.status(403).json({ 
                        success: false, 
                        message: "Only admins can change comment status" 
                    });
                }
                if (!['active', 'inactive'].includes(status)) {
                    return res.status(400).json({ 
                        success: false, 
                        message: "Invalid status value. Allowed: 'active', 'inactive'" 
                    });
                }
                comment.status = status;
            }

            await comment.save();
            delete comment.table;

            return res.json({ 
                success: true, 
                message: "Comment updated successfully", 
                data: comment 
            });
        } catch (e) {
            console.error("Error in updateComment:", e);
            return res.status(500).json({ success: false, message: "Server error updating comment" });
        }
    }

    // DELETE /api/comments/:comment_id - Удалить комментарий (Автор или Admin)
    static async deleteComment(req, res) {
        const { comment_id } = req.params;

        if (!comment_id || isNaN(comment_id)) {
            return res.status(400).json({ success: false, message: "Invalid Comment ID" });
        }

        try {
            const comment = new Comment({ id: comment_id });
            const found = await comment.find(comment_id);

            if (!found) {
                return res.status(404).json({ success: false, message: "Comment not found" });
            }

            if (Number(comment.author_id) !== req.user.id && req.user.role !== 'admin') {
                return res.status(403).json({ success: false, message: "Access denied" });
            }

            if (comment.status !== 'deleted') {
                comment.content = '[deleted]';
                comment.status = 'deleted';
                await comment.save();
            }
            delete comment.table;

            return res.json({
                success: true,
                message: `Comment with ID ${comment_id} deleted`,
                data: comment
            });
        } catch (e) {
            console.error("Error in deleteComment:", e);
            return res.status(500).json({ success: false, message: "Server error deleting comment" });
        }
    }

    // GET /api/comments/:comment_id/like
    static async getCommentLikes(req, res) {
        const { comment_id } = req.params;
        try {
            const likes = await Like.getLikes(comment_id, 'comment');
            return res.json({ success: true, count: likes.length, data: likes });
        } catch (e) {
            console.error("Error in getCommentLikes:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // POST /api/comments/:comment_id/like
    static async addCommentLike(req, res) {
        const { comment_id } = req.params;
        const { type, count, author } = req.body;
        const userId = req.user.id;

        if (!['like', 'dislike'].includes(type)) {
            return res.status(400).json({ success: false, message: "Type must be 'like' or 'dislike'" });
        }

        if (count !== undefined || author === 'system') {
            return res.status(403).json({ success: false, message: "System vote injection is disabled" });
        }

        try {
            const result = await Like.toggleVote({
                userId,
                targetId: comment_id,
                targetType: 'comment',
                voteType: type
            });
            if (result.status === 200) {
                await NotificationsModel.notifyCommentAuthor({
                    commentId: Number(comment_id),
                    actorUserId: userId,
                    type,
                    message: `${req.user.login || 'Someone'} ${type === 'like' ? 'liked' : 'disliked'} your comment`
                });
            }
            return res.status(result.status).json({
                success: result.status === 200,
                message: result.message
            });
        } catch (e) {
            console.error("Error in addCommentLike:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // DELETE /api/comments/:comment_id/like
    static async deleteCommentLike(req, res) {
        const { comment_id } = req.params;
        const userId = req.user.id;

        try {
            const result = await Like.deleteVote({
                userId,
                targetId: comment_id,
                targetType: 'comment'
            });
            return res.status(result.status).json({
                success: result.status === 200,
                message: result.message
            });
        } catch (e) {
            console.error("Error in deleteCommentLike:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }
}

module.exports = commentsController;