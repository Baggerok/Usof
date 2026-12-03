const Model = require("./model");
const db = require("../database/db");

class Token extends Model {
    constructor(object = {}) {
        super(object);
        this.table = "tokens";
    }

    async findByToken() {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        if (!this.token) return;

        const [rows] = await db.query(`SELECT * FROM ${workspace} WHERE token = ?`, [this.token]);
        return rows[0];
    }

    async findByTokenAndType(token, type) {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        const targetToken = token || this.token;
        const targetType = type || this.type;

        const [rows] = await db.query(
            `SELECT * FROM ${workspace} WHERE token = ? AND type = ?`, 
            [targetToken, targetType]
        );
        return rows[0];
    }

    async deleteByUserIdAndType() {
        if (!this.user_id || !this.type) return;

        const workspace = `${process.env.DB_NAME}.${this.table}`;
        await db.query(
            `DELETE FROM ${workspace} WHERE user_id = ? AND type = ?`, 
            [this.user_id, this.type]
        );
    }

    async deleteByUserId() {
        if (!this.user_id) return;
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        await db.query(`DELETE FROM ${workspace} WHERE user_id = ?`, [this.user_id]);
    }

    static async deleteExpired() {
        const workspace = `${process.env.DB_NAME}.tokens`;
        await db.query(`DELETE FROM ${workspace} WHERE expires_at < NOW()`);
    }
}

module.exports = Token;