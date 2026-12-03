const Model = require("./model");
const db = require("../database/db");

class User extends Model {
    constructor(object) {
        super(object);
        this.table = "users";
    }

    static async findAll(pagination) {
        const workspace = `${process.env.DB_NAME}.users`;
        try {
            const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM ${workspace}`);
            const [rows] = await db.query(
                `SELECT id, login, full_name, email, profile_picture, rating, email_confirmed, role
                 FROM ${workspace}
                 ORDER BY id ASC
                 LIMIT ? OFFSET ?`,
                [pagination.limit, pagination.offset]
            );
            return { data: rows, total: Number(countRows[0].total) };
        } catch (err) {
            console.error("Error fetching all users:", err);
            throw err;
        }
    }

    static async getProfileSummary(userId, canViewEmail) {
        const workspace = process.env.DB_NAME;
        const [rows] = await db.query(
            `SELECT
                u.id,
                u.login,
                u.full_name,
                CASE WHEN ? THEN u.email ELSE NULL END AS email,
                u.profile_picture,
                u.rating,
                u.created_at,
                (
                    SELECT COUNT(*)
                    FROM ${workspace}.posts p
                    WHERE p.author_id = u.id AND p.status != 'deleted'
                ) AS posts_count,
                (
                    SELECT COUNT(*)
                    FROM ${workspace}.post_subscriptions s
                    WHERE s.user_id = u.id
                ) AS subscriptions_count
             FROM ${workspace}.users u
             WHERE u.id = ?`,
            [canViewEmail, userId]
        );

        if (rows.length === 0) return null;

        return {
            ...rows[0],
            posts_count: Number(rows[0].posts_count),
            subscriptions_count: Number(rows[0].subscriptions_count),
        };
    }

    async exists() {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        try {
            const [rows] = await db.query(
                `SELECT * FROM ${workspace} WHERE login = ? OR email = ?`, 
                [this.login, this.email]
            );
            return rows.length > 0;
        } catch (err) {
            console.error("Exists check error:", err);
            throw err;
        }
    }

    async findByLogin() {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        if (!this.login) return;

        const [rows] = await db.query(`SELECT * FROM ${workspace} WHERE login = ?`, [this.login]);
        if (rows.length > 0) {
            const row = rows[0];
            return row;
        }
        return;
    }

    async findByLoginOrEmail() {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        if (!this.loginOrEmail) return;

        const [rows] = await db.query(
            `SELECT * FROM ${workspace} WHERE login = ? OR email = ?`,
            [this.loginOrEmail, this.loginOrEmail]
        );
        if (rows.length > 0) {
            return rows[0];
        }
        return;
    }

    async findByEmail() {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        if (!this.email) return;

        const [rows] = await db.query(`SELECT * FROM ${workspace} WHERE email = ?`, [this.email]);
        if (rows.length > 0) {
            const row = rows[0];
            return row;
        }
        return;
    }

    async makeAdmin() {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        
        if (!this.id) {
            console.error("Cannot make admin: User ID is missing");
            return;
        }

        try {
            await db.query(`UPDATE ${workspace} SET role = 'admin' WHERE id = ?`, [this.id]);
            this.role = 'admin';
            console.log(`User ${this.login} is now an admin.`);
        } catch (err) {
            console.error("Error updating role:", err);
            throw err;
        }
    }
}

module.exports = User;