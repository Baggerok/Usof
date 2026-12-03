const db = require('../database/db');

class NotificationsModel {
    static async notifyUser({ userId, postId, actorUserId, type, message }) {
        if (Number(userId) === Number(actorUserId)) {
            return 0;
        }

        const workspace = process.env.DB_NAME;
        const [recentRows] = await db.query(
            `SELECT id
             FROM ${workspace}.notifications
             WHERE user_id = ?
               AND actor_user_id = ?
               AND post_id = ?
               AND type = ?
               AND created_at > NOW() - INTERVAL 10 MINUTE
             ORDER BY created_at DESC
             LIMIT 1`,
            [userId, actorUserId, postId, type]
        );

        if (recentRows.length > 0) {
            return 0;
        }

        const [result] = await db.query(
            `INSERT INTO ${workspace}.notifications
                (user_id, post_id, actor_user_id, type, message)
             VALUES (?, ?, ?, ?, ?)`,
            [userId, postId, actorUserId, type, message]
        );
        return result.affectedRows || 0;
    }

    static async notifyPostAuthor({ postId, actorUserId, type, message }) {
        const workspace = process.env.DB_NAME;
        const [rows] = await db.query(
            `SELECT author_id FROM ${workspace}.posts WHERE id = ?`,
            [postId]
        );
        if (rows.length === 0) return 0;

        return this.notifyUser({
            userId: rows[0].author_id,
            postId,
            actorUserId,
            type,
            message,
        });
    }

    static async notifyCommentAuthor({ commentId, actorUserId, type, message }) {
        const workspace = process.env.DB_NAME;
        const [rows] = await db.query(
            `SELECT author_id, post_id
             FROM ${workspace}.comments
             WHERE id = ?`,
            [commentId]
        );
        if (rows.length === 0) return 0;

        return this.notifyUser({
            userId: rows[0].author_id,
            postId: rows[0].post_id,
            actorUserId,
            type,
            message,
        });
    }

    static async notifySubscribers({ postId, actorUserId, type, message, excludeUserIds = [] }) {
        const workspace = process.env.DB_NAME;
        const excludedIds = [...new Set(
            [actorUserId, ...excludeUserIds].map(Number).filter(Number.isSafeInteger)
        )];

        const [subscribers] = await db.query(
            `SELECT user_id
             FROM ${workspace}.post_subscriptions
             WHERE post_id = ? AND user_id NOT IN (?)`,
            [postId, excludedIds]
        );

        if (!subscribers.length) {
            return 0;
        }

        const values = subscribers.map(({ user_id }) => [user_id, postId, actorUserId, type, message]);

        await db.query(
            `INSERT INTO ${workspace}.notifications (user_id, post_id, actor_user_id, type, message)
             VALUES ?`,
            [values]
        );

        return values.length;
    }

    static async getForUser(userId, unreadOnly = false) {
        const workspace = process.env.DB_NAME;
        const unreadCondition = unreadOnly ? 'AND n.is_read = FALSE' : '';

        const [rows] = await db.query(
            `SELECT n.*, u.login AS actor_login, u.full_name AS actor_full_name, p.title AS post_title
             FROM ${workspace}.notifications n
             LEFT JOIN ${workspace}.users u ON u.id = n.actor_user_id
             LEFT JOIN ${workspace}.posts p ON p.id = n.post_id
             WHERE n.user_id = ?
             ${unreadCondition}
             ORDER BY n.created_at DESC`,
            [userId]
        );

        return rows;
    }

    static async notifyPostMilestone(postId, metric) {
        const workspace = process.env.DB_NAME;
        const milestones = [5, 10, 25, 50, 100];
        const allowedMetrics = {
            likes: {
                countQuery: `SELECT COUNT(*) AS total FROM ${workspace}.post_likes WHERE post_id = ? AND type = 'like'`,
                label: 'likes',
            },
            comments: {
                countQuery: `SELECT COUNT(*) AS total FROM ${workspace}.comments WHERE post_id = ? AND status = 'active'`,
                label: 'comments',
            },
        };
        const metricConfig = allowedMetrics[metric];
        if (!metricConfig) {
            throw new Error(`Unsupported post milestone metric: ${metric}`);
        }

        const [postRows] = await db.query(
            `SELECT author_id, title FROM ${workspace}.posts WHERE id = ?`,
            [postId]
        );
        if (postRows.length === 0) return 0;

        const [countRows] = await db.query(metricConfig.countQuery, [postId]);
        const count = Number(countRows[0].total);
        if (!milestones.includes(count)) return 0;

        const { author_id: authorId } = postRows[0];
        const message = `Your post reached ${count} ${metricConfig.label}`;
        const milestoneKey = `${metric}:${count}`;
        const [result] = await db.query(
            `INSERT IGNORE INTO ${workspace}.notifications
                (user_id, post_id, actor_user_id, type, message, milestone_key)
             VALUES (?, ?, ?, 'milestone', ?, ?)`,
            [authorId, postId, authorId, message, milestoneKey]
        );

        return result.affectedRows || 0;
    }

    static async markAsRead(userId, notificationIds = []) {
        if (!Array.isArray(notificationIds) || notificationIds.length === 0) {
            return 0;
        }

        const workspace = process.env.DB_NAME;

        const [result] = await db.query(
            `UPDATE ${workspace}.notifications
             SET is_read = TRUE
             WHERE user_id = ? AND id IN (?)`,
            [userId, notificationIds]
        );

        return result.affectedRows || 0;
    }

    static async markAllAsRead(userId) {
        const workspace = process.env.DB_NAME;
        const [result] = await db.query(
            `UPDATE ${workspace}.notifications
             SET is_read = TRUE
             WHERE user_id = ? AND is_read = FALSE`,
            [userId]
        );
        return result.affectedRows || 0;
    }
}

module.exports = NotificationsModel;
