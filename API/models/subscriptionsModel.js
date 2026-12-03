const db = require('../database/db');

class SubscriptionsModel {
    static async toggleSubscription({ userId, postId }) {
        const workspace = process.env.DB_NAME;
        const connection = await db.getConnection();

        try {
            await connection.beginTransaction();

            const [postRows] = await connection.query(
                `SELECT id FROM ${workspace}.posts WHERE id = ? FOR UPDATE`,
                [postId]
            );

            if (postRows.length === 0) {
                await connection.rollback();
                return { status: 404, message: 'Post not found' };
            }

            const [existingRows] = await connection.query(
                `SELECT 1 FROM ${workspace}.post_subscriptions WHERE user_id = ? AND post_id = ? FOR UPDATE`,
                [userId, postId]
            );

            if (existingRows.length > 0) {
                await connection.query(
                    `DELETE FROM ${workspace}.post_subscriptions WHERE user_id = ? AND post_id = ?`,
                    [userId, postId]
                );
                await connection.commit();
                return { status: 200, action: 'removed', message: 'Post subscription removed' };
            }

            await connection.query(
                `INSERT INTO ${workspace}.post_subscriptions (user_id, post_id) VALUES (?, ?)`,
                [userId, postId]
            );

            await connection.commit();
            return { status: 200, action: 'added', message: 'Subscribed to post' };
        } catch (error) {
            await connection.rollback();
            console.error('Error in toggleSubscription:', error);
            throw error;
        } finally {
            connection.release();
        }
    }

    static async getByUser(userId) {
        const workspace = process.env.DB_NAME;

        const [rows] = await db.query(
                `SELECT p.*, CASE WHEN u.full_name = 'deleted' THEN 'deleted' ELSE u.login END AS author_login,
                    u.full_name AS author_full_name
             FROM ${workspace}.post_subscriptions s
             JOIN ${workspace}.posts p ON p.id = s.post_id
             LEFT JOIN ${workspace}.users u ON u.id = p.author_id
             WHERE s.user_id = ?
             ORDER BY s.created_at DESC`,
            [userId]
        );

        return rows;
    }
}

module.exports = SubscriptionsModel;
