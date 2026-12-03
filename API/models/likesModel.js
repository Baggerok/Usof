const Model = require("./model");
const db = require("../database/db");

class Like extends Model {
    constructor(object) {
        super(object);
    }

    // ÐŸÐ¾Ð»ÑƒÑ‡ÐµÐ½Ð¸Ðµ Ð²ÑÐµÑ… Ð¾Ñ†ÐµÐ½Ð¾Ðº Ð´Ð»Ñ Ð¿Ð¾ÑÑ‚Ð° Ð¸Ð»Ð¸ ÐºÐ¾Ð¼Ð¼ÐµÐ½Ñ‚Ð°Ñ€Ð¸Ñ
    static async getLikes(targetId, targetType) {
        const tableLikes = targetType === 'post' ? 'post_likes' : 'comment_likes';
        const targetIdCol = targetType === 'post' ? 'post_id' : 'comment_id';
        const workspace = process.env.DB_NAME;

        const [rows] = await db.query(
            `SELECT l.user_id, l.type, u.login, u.full_name
             FROM ${workspace}.${tableLikes} l
             JOIN ${workspace}.users u ON l.user_id = u.id
             WHERE l.${targetIdCol} = ?`,
            [targetId]
        );
        return rows;
    }

    // Ð”Ð¾Ð±Ð°Ð²Ð»ÐµÐ½Ð¸Ðµ Ð¸Ð»Ð¸ ÑÐ¼ÐµÐ½Ð° Ð»Ð°Ð¹ÐºÐ°/Ð´Ð¸Ð·Ð»Ð°Ð¹ÐºÐ° Ñ ÐºÐ°ÑÐºÐ°Ð´Ð½Ñ‹Ð¼ Ð¿ÐµÑ€ÐµÑÑ‡ÐµÑ‚Ð¾Ð¼ Ñ€ÐµÐ¹Ñ‚Ð¸Ð½Ð³Ð°
    static async toggleVote({ userId, targetId, targetType, voteType }) {
        const tableLikes = targetType === 'post' ? 'post_likes' : 'comment_likes';
        const tableTarget = targetType === 'post' ? 'posts' : 'comments';
        const targetIdCol = targetType === 'post' ? 'post_id' : 'comment_id';
        const workspace = process.env.DB_NAME;

        const connection = await db.getConnection();

        try {
            await connection.beginTransaction();

            // 1. ÐŸÑ€Ð¾Ð²ÐµÑ€ÑÐµÐ¼ ÑÑƒÑ‰ÐµÑÑ‚Ð²Ð¾Ð²Ð°Ð½Ð¸Ðµ Ð¾Ð±ÑŠÐµÐºÑ‚Ð° Ð¸ Ð±ÐµÑ€ÐµÐ¼ ID ÐµÐ³Ð¾ Ð°Ð²Ñ‚Ð¾Ñ€Ð°
            const [targets] = await connection.query(
                `SELECT author_id FROM ${workspace}.${tableTarget} WHERE id = ? FOR UPDATE`,
                [targetId]
            );

            if (targets.length === 0) {
                await connection.rollback();
                return { status: 404, message: `${targetType} not found` };
            }

            const authorId = targets[0].author_id;

            // 2. ÐŸÑ€Ð¾Ð²ÐµÑ€ÑÐµÐ¼ Ð¿Ñ€ÐµÐ´Ñ‹Ð´ÑƒÑ‰ÑƒÑŽ Ð¾Ñ†ÐµÐ½ÐºÑƒ Ð¿Ð¾Ð»ÑŒÐ·Ð¾Ð²Ð°Ñ‚ÐµÐ»Ñ
            const [existingVotes] = await connection.query(
                `SELECT type FROM ${workspace}.${tableLikes} WHERE user_id = ? AND ${targetIdCol} = ?`,
                [userId, targetId]
            );

            let ratingDiff = 0;

            if (existingVotes.length === 0) {
                // ÐÐ¾Ð²Ð°Ñ Ð¾Ñ†ÐµÐ½ÐºÐ°
                await connection.query(
                    `INSERT INTO ${workspace}.${tableLikes} (user_id, ${targetIdCol}, type) VALUES (?, ?, ?)`,
                    [userId, targetId, voteType]
                );
                ratingDiff = voteType === 'like' ? 1 : -1;
            } else {
                const oldType = existingVotes[0].type;

                if (oldType === voteType) {
                    await connection.rollback();
                    return { status: 400, message: `You already added a ${voteType} to this ${targetType}` };
                }

                // Ð˜Ð·Ð¼ÐµÐ½ÐµÐ½Ð¸Ðµ Ð¾Ñ†ÐµÐ½ÐºÐ¸ (Ñ like Ð½Ð° dislike Ð¸Ð»Ð¸ Ð½Ð°Ð¾Ð±Ð¾Ñ€Ð¾Ñ‚)
                await connection.query(
                    `UPDATE ${workspace}.${tableLikes} SET type = ? WHERE user_id = ? AND ${targetIdCol} = ?`,
                    [voteType, userId, targetId]
                );
                ratingDiff = voteType === 'like' ? 2 : -2;
            }

            // 3. ÐžÐ±Ð½Ð¾Ð²Ð»ÑÐµÐ¼ Ñ€ÐµÐ¹Ñ‚Ð¸Ð½Ð³ Ð¾Ð±ÑŠÐµÐºÑ‚Ð°
            await connection.query(
                `UPDATE ${workspace}.${tableTarget} SET rating = rating + ? WHERE id = ?`,
                [ratingDiff, targetId]
            );

            // 4. ÐžÐ±Ð½Ð¾Ð²Ð»ÑÐµÐ¼ Ñ€ÐµÐ¹Ñ‚Ð¸Ð½Ð³ Ð°Ð²Ñ‚Ð¾Ñ€Ð°
            await connection.query(
                `UPDATE ${workspace}.users SET rating = rating + ? WHERE id = ?`,
                [ratingDiff, authorId]
            );

            await connection.commit();
            return { status: 200, message: "Vote updated successfully" };
        } catch (error) {
            await connection.rollback();
            console.error("Error in toggleVote transaction:", error);
            throw error;
        } finally {
            connection.release();
        }
    }

    static async addSystemVotes() {
        throw new Error('System vote injection is disabled');
    }

    // Ð£Ð´Ð°Ð»ÐµÐ½Ð¸Ðµ Ð¾Ñ†ÐµÐ½ÐºÐ¸
    static async deleteVote({ userId, targetId, targetType }) {
        const tableLikes = targetType === 'post' ? 'post_likes' : 'comment_likes';
        const tableTarget = targetType === 'post' ? 'posts' : 'comments';
        const targetIdCol = targetType === 'post' ? 'post_id' : 'comment_id';
        const workspace = process.env.DB_NAME;

        const connection = await db.getConnection();

        try {
            await connection.beginTransaction();

            const [existingVotes] = await connection.query(
                `SELECT type FROM ${workspace}.${tableLikes} WHERE user_id = ? AND ${targetIdCol} = ?`,
                [userId, targetId]
            );

            if (existingVotes.length === 0) {
                await connection.rollback();
                return { status: 404, message: "Vote not found" };
            }

            const oldType = existingVotes[0].type;
            const ratingDiff = oldType === 'like' ? -1 : 1;

            const [targets] = await connection.query(
                `SELECT author_id FROM ${workspace}.${tableTarget} WHERE id = ?`,
                [targetId]
            );

            if (targets.length === 0) {
                await connection.rollback();
                return { status: 404, message: `${targetType} not found` };
            }

            const authorId = targets[0].author_id;

            // 1. Ð£Ð´Ð°Ð»ÑÐµÐ¼ Ð»Ð°Ð¹Ðº/Ð´Ð¸Ð·Ð»Ð°Ð¹Ðº
            await connection.query(
                `DELETE FROM ${workspace}.${tableLikes} WHERE user_id = ? AND ${targetIdCol} = ?`,
                [userId, targetId]
            );

            // 2. ÐžÑ‚ÐºÐ°Ñ‚Ñ‹Ð²Ð°ÐµÐ¼ Ñ€ÐµÐ¹Ñ‚Ð¸Ð½Ð³ Ð¾Ð±ÑŠÐµÐºÑ‚Ð°
            await connection.query(
                `UPDATE ${workspace}.${tableTarget} SET rating = rating + ? WHERE id = ?`,
                [ratingDiff, targetId]
            );

            // 3. ÐžÑ‚ÐºÐ°Ñ‚Ñ‹Ð²Ð°ÐµÐ¼ Ñ€ÐµÐ¹Ñ‚Ð¸Ð½Ð³ Ð°Ð²Ñ‚Ð¾Ñ€Ð°
            await connection.query(
                `UPDATE ${workspace}.users SET rating = rating + ? WHERE id = ?`,
                [ratingDiff, authorId]
            );

            await connection.commit();
            return { status: 200, message: "Vote removed successfully" };
        } catch (error) {
            await connection.rollback();
            console.error("Error in deleteVote transaction:", error);
            throw error;
        } finally {
            connection.release();
        }
    }
}

module.exports = Like;