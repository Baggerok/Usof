const Model = require("./model");
const db = require("../database/db");

class Category extends Model {
    constructor(object) {
        super(object);
        this.table = "categories";
    }

    static async getAll() {
        const workspace = process.env.DB_NAME;
        const [rows] = await db.query(`SELECT * FROM ${workspace}.categories`);
        return rows;
    }

    static async getPostsByCategoryId(categoryId, pagination) {
        const workspace = process.env.DB_NAME;
        const [[countRow]] = await db.query(
            `SELECT COUNT(DISTINCT p.id) AS total
             FROM ${workspace}.posts p
             JOIN ${workspace}.post_categories pc ON p.id = pc.post_id
             WHERE pc.category_id = ? AND p.status = 'active'`,
            [categoryId]
        );
        const [posts] = await db.query(
            `SELECT p.id, p.author_id, p.title, p.publish_date, p.status, p.content,
                    CASE WHEN u.full_name = 'deleted' THEN 'deleted' ELSE u.login END AS author_login,
                    u.full_name AS author_full_name,
                    (
                        SELECT COUNT(*)
                        FROM ${workspace}.comments comment_count
                        WHERE comment_count.post_id = p.id AND comment_count.status = 'active'
                    ) AS comments_count
             FROM ${workspace}.posts p
             JOIN ${workspace}.post_categories pc ON p.id = pc.post_id
             JOIN ${workspace}.users u ON p.author_id = u.id
             WHERE pc.category_id = ? AND p.status = 'active'
             ORDER BY p.publish_date DESC, p.id DESC
             LIMIT ? OFFSET ?`,
            [categoryId, pagination.limit, pagination.offset]
        );
        return {
            data: posts.map(post => ({
                ...post,
                comments_count: Number(post.comments_count)
            })),
            total: Number(countRow.total)
        };
    }
}

module.exports = Category;