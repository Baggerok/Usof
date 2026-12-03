const Model = require("./model");
const db = require("../database/db");

class Comment extends Model {
    constructor(object) {
        super(object);
        this.table = "comments";
    }

    static async getByPostId(postId, sort = 'oldest', pagination, viewer = {}) {
        const workspace = `${process.env.DB_NAME}`;
        const includeAllStatuses = viewer.role === 'admin';
        const statusCondition = includeAllStatuses
            ? ''
            : viewer.userId == null
                ? " AND c.status IN ('active', 'deleted')"
                : " AND (c.status IN ('active', 'deleted') OR c.author_id = ?)";
        const statusParams = viewer.userId == null || includeAllStatuses ? [] : [viewer.userId];
        const orderBy = {
            oldest: 'c.publish_date ASC, c.id ASC',
            newest: 'c.publish_date DESC, c.id DESC',
            popular: 'c.rating DESC, c.publish_date DESC, c.id DESC'
        }[sort];

        const [countRows] = await db.query(
            `SELECT COUNT(*) AS total
             FROM ${workspace}.comments c
             WHERE c.post_id = ?${statusCondition}`,
            [postId, ...statusParams]
        );

        const [rows] = await db.query(
            `SELECT c.id, c.author_id,
                    c.post_id, c.parent_id, c.publish_date, c.edited_at, c.status, c.content, c.rating,
                    CASE
                        WHEN u.full_name = 'deleted' THEN 'deleted'
                        ELSE u.login
                    END AS author_login,
                    u.full_name AS author_full_name,
                    u.profile_picture AS author_avatar
             FROM ${workspace}.comments c
             JOIN ${workspace}.users u ON c.author_id = u.id
             WHERE c.post_id = ?${statusCondition}
             ORDER BY ${orderBy}
             LIMIT ? OFFSET ?`,
            [postId, ...statusParams, pagination.limit, pagination.offset]
        );
        return { data: rows, total: Number(countRows[0].total) };
    }

    static async getByAuthorId(authorId, pagination, viewer = {}) {
        const workspace = `${process.env.DB_NAME}`;
        const conditions = ['c.author_id = ?'];
        const params = [authorId];

        if (viewer.role !== 'admin') {
            conditions.push("(c.status IN ('active', 'deleted') OR c.author_id = ?)");
            params.push(viewer.userId);
            conditions.push("(p.status = 'active' OR p.author_id = ?)");
            params.push(viewer.userId);
        }

        const whereClause = conditions.join(' AND ');
        const [countRows] = await db.query(
            `SELECT COUNT(*) AS total
             FROM ${workspace}.comments c
             JOIN ${workspace}.posts p ON p.id = c.post_id
             WHERE ${whereClause}`,
            params
        );

        const [rows] = await db.query(
            `SELECT c.id, c.author_id, c.post_id, c.parent_id,
                    c.publish_date, c.edited_at, c.status, c.content, c.rating,
                    p.title AS post_title,
                    CASE
                        WHEN u.full_name = 'deleted' THEN 'deleted'
                        ELSE u.login
                    END AS author_login,
                    u.full_name AS author_full_name,
                    u.profile_picture AS author_avatar
             FROM ${workspace}.comments c
             JOIN ${workspace}.posts p ON p.id = c.post_id
             JOIN ${workspace}.users u ON u.id = c.author_id
             WHERE ${whereClause}
             ORDER BY c.publish_date DESC, c.id DESC
             LIMIT ? OFFSET ?`,
            [...params, pagination.limit, pagination.offset]
        );

        return { data: rows, total: Number(countRows[0].total) };
    }
}

module.exports = Comment;