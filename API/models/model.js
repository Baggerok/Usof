const path = require("path");

const db = require("../database/db");

class Model {
    constructor(object) {
        for (let key in object) {
            this[key] = object[key];
        }
    }

    async find(id) {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        if (!id) return null;

        const [rows] = await db.query(`SELECT * FROM ${workspace} WHERE id = ?`, [id]);
        if (rows.length > 0) {
            const row = rows[0];
            for (let field in row) {
                this[field] = row[field];
            }
            return this;
        }
        
        return null;
    }

    async delete() {
        if (!this.id) return;
        const workspace = `${process.env.DB_NAME}.${this.table}`;

        const [rows] = await db.query(`SELECT * FROM ${workspace} WHERE id = ?`, [this.id]);
        if (rows.length === 0) {
            return;
        }
        await db.query(`DELETE FROM ${workspace} WHERE id = ?`, [this.id]);
    }

    async save() {
        const workspace = `${process.env.DB_NAME}.${this.table}`;
        const data = { ...this };
        delete data.table;

        if (this.id) {
            const [rows] = await db.query(`SELECT * FROM ${workspace} WHERE id = ?`, [this.id]);
            
            if (rows.length === 0) {
                const [result] = await db.query(`INSERT INTO ${workspace} SET ?`, [data]);
                this.id = result.insertId;
            } else {
                await db.query(`UPDATE ${workspace} SET ? WHERE id = ?`, [data, this.id]);
            }
        } else {
            const [result] = await db.query(`INSERT INTO ${workspace} SET ?`, [data]);
            this.id = result.insertId;
        }
    }
}

module.exports = Model;