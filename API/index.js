const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('./database/db');
const mysql = require('mysql2/promise');

const app = express();

const allowedOrigins = new Set([
    'http://localhost:5173',
    'http://127.0.0.1:5173'
]);

app.use((req, res, next) => {
    const origin = req.get('Origin');

    if (!origin) {
        return next();
    }

    if (!allowedOrigins.has(origin)) {
        return res.sendStatus(403);
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Vary', 'Origin');

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    return next();
});

app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const cookieParser = require('cookie-parser');
app.use(cookieParser());

const categoriesRouter = require('./routes/categoriesRouter');
const userRouter = require('./routes/usersRouter');
const authRouter = require('./routes/authRouter');
const postsRouter = require('./routes/postsRouter');
const commentsRouter = require('./routes/commentsRouter');

async function initializeDatabase() {
    const requiredTables = ['users', 'posts', 'post_images', 'categories', 'comments', 'post_likes', 'comment_likes', 'post_favorites', 'post_subscriptions', 'notifications', 'tokens', 'post_categories'];

    try {
        if (!process.env.DB_NAME) {
            throw new Error('DB_NAME is required to initialize the database');
        }

        const bootstrapConnection = await mysql.createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            port: Number(process.env.DB_PORT || 3306)
        });
        try {
            await bootstrapConnection.query('CREATE DATABASE IF NOT EXISTS ??', [process.env.DB_NAME]);
        } finally {
            await bootstrapConnection.end();
        }

        const [rows] = await db.query(`SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ?`, [process.env.DB_NAME]);
        const existingTables = new Set(rows.map(row => row.TABLE_NAME));

        if (!requiredTables.every(table => existingTables.has(table))) {
            const schemaSql = fs.readFileSync(path.join(__dirname, 'database', 'db.sql'), 'utf8');
            await db.query(schemaSql);
        }

        const [commentColumns] = await db.query(
            `SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'comments' AND COLUMN_NAME = 'edited_at'`,
            [process.env.DB_NAME]
        );
        if (commentColumns.length === 0) {
            await db.query('ALTER TABLE comments ADD COLUMN edited_at DATETIME NULL');
        }

        const [commentStatusColumns] = await db.query(
            `SELECT COLUMN_TYPE
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'comments' AND COLUMN_NAME = 'status'`,
            [process.env.DB_NAME]
        );
        if (
            commentStatusColumns.length > 0 &&
            !commentStatusColumns[0].COLUMN_TYPE.includes("'deleted'")
        ) {
            await db.query(
                "ALTER TABLE comments MODIFY COLUMN status ENUM('active', 'inactive', 'deleted') DEFAULT 'active'"
            );
        }

        for (const [tableName, targetColumn, uniqueName] of [
            ['post_likes', 'post_id', 'unique_user_post_source'],
            ['comment_likes', 'comment_id', 'unique_user_comment_source']
        ]) {
            const [columns] = await db.query(
                `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME IN ('id', 'source', 'vote_count')`,
                [process.env.DB_NAME, tableName]
            );
            const names = new Set(columns.map((column) => column.COLUMN_NAME));
            const [indexes] = await db.query(
                `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
                [process.env.DB_NAME, tableName, uniqueName]
            );
            if (indexes.length > 0) await db.query(`ALTER TABLE ${tableName} DROP INDEX ${uniqueName}`);

            const [primaryColumns] = await db.query(
                `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = 'PRIMARY' ORDER BY SEQ_IN_INDEX`,
                [process.env.DB_NAME, tableName]
            );
            const primaryNames = primaryColumns.map((column) => column.COLUMN_NAME);
            const hasCompositePrimary = primaryNames.length === 2
                && primaryNames.includes('user_id')
                && primaryNames.includes(targetColumn);

            if (primaryNames.includes('id')) {
                await db.query(`ALTER TABLE ${tableName} DROP PRIMARY KEY`);
            }
            if (names.has('id')) {
                await db.query(`ALTER TABLE ${tableName} DROP COLUMN id`);
            }
            if (names.has('source')) await db.query(`ALTER TABLE ${tableName} DROP COLUMN source`);
            if (names.has('vote_count')) await db.query(`ALTER TABLE ${tableName} DROP COLUMN vote_count`);
            if (!hasCompositePrimary) {
                const [currentPrimary] = await db.query(
                    `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = 'PRIMARY' LIMIT 1`,
                    [process.env.DB_NAME, tableName]
                );
                if (currentPrimary.length === 0) {
                    await db.query(`ALTER TABLE ${tableName} ADD PRIMARY KEY (user_id, ${targetColumn})`);
                }
            }
        }

        const [userCreatedAtColumns] = await db.query(
            `SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'created_at'`,
            [process.env.DB_NAME]
        );
        if (userCreatedAtColumns.length === 0) {
            await db.query('ALTER TABLE users ADD COLUMN created_at DATETIME NULL DEFAULT NULL');
            await db.query('ALTER TABLE users MODIFY COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP');
        }

        const [pendingEmailColumns] = await db.query(
            `SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'pending_email'`,
            [process.env.DB_NAME]
        );
        if (pendingEmailColumns.length > 0) {
            const [pendingEmailRows] = await db.query(
                `SELECT id, email, pending_email
                 FROM ${process.env.DB_NAME}.users
                 WHERE pending_email IS NOT NULL AND TRIM(pending_email) <> ''`
            );

            for (const row of pendingEmailRows) {
                const nextEmail = String(row.pending_email).trim();
                if (!nextEmail) continue;

                const normalizedCurrent = String(row.email || '').trim().toLowerCase();
                const normalizedNext = nextEmail.toLowerCase();

                if (normalizedCurrent !== normalizedNext) {
                    const [duplicateRows] = await db.query(
                        `SELECT id
                         FROM ${process.env.DB_NAME}.users
                         WHERE id <> ? AND email = ?
                         LIMIT 1`,
                        [row.id, nextEmail]
                    );

                    if (duplicateRows.length === 0) {
                        await db.query(
                            `UPDATE ${process.env.DB_NAME}.users
                             SET email = ?, email_confirmed = 1
                             WHERE id = ?`,
                            [nextEmail, row.id]
                        );
                    }
                }

                await db.query(
                    `UPDATE ${process.env.DB_NAME}.users
                     SET pending_email = NULL
                     WHERE id = ?`,
                    [row.id]
                );
            }

            const [pendingEmailIndexes] = await db.query(
                `SELECT INDEX_NAME
                 FROM INFORMATION_SCHEMA.STATISTICS
                 WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND INDEX_NAME = 'unique_pending_email'`,
                [process.env.DB_NAME]
            );
            if (pendingEmailIndexes.length > 0) {
                await db.query('ALTER TABLE users DROP INDEX unique_pending_email');
            }

            await db.query('ALTER TABLE users DROP COLUMN pending_email');
        }

        const [notificationTypeColumns] = await db.query(
            `SELECT COLUMN_TYPE
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'type'`,
            [process.env.DB_NAME]
        );
        if (
            notificationTypeColumns.length > 0 &&
            (
                !notificationTypeColumns[0].COLUMN_TYPE.includes("'milestone'") ||
                !notificationTypeColumns[0].COLUMN_TYPE.includes("'dislike'") ||
                !notificationTypeColumns[0].COLUMN_TYPE.includes("'subscription'")
            )
        ) {
            await db.query(
                "ALTER TABLE notifications MODIFY COLUMN type ENUM('comment', 'update', 'like', 'dislike', 'subscription', 'status', 'milestone') NOT NULL"
            );
        }

        const [milestoneKeyColumns] = await db.query(
            `SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'milestone_key'`,
            [process.env.DB_NAME]
        );
        if (milestoneKeyColumns.length === 0) {
            await db.query('ALTER TABLE notifications ADD COLUMN milestone_key VARCHAR(32) NULL');
        }

        const [milestoneIndexes] = await db.query(
            `SELECT INDEX_NAME
             FROM INFORMATION_SCHEMA.STATISTICS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'unique_post_milestone'`,
            [process.env.DB_NAME]
        );
        if (milestoneIndexes.length === 0) {
            await db.query(
                'ALTER TABLE notifications ADD UNIQUE KEY unique_post_milestone (user_id, post_id, milestone_key)'
            );
        }

        const [notificationReadIndexes] = await db.query(
            `SELECT INDEX_NAME
             FROM INFORMATION_SCHEMA.STATISTICS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notifications_user_read_created'`,
            [process.env.DB_NAME]
        );
        if (notificationReadIndexes.length === 0) {
            await db.query(
                'ALTER TABLE notifications ADD INDEX idx_notifications_user_read_created (user_id, is_read, created_at)'
            );
        }

        let hasAnyData = false;
        for (const table of requiredTables) {
            const [countRows] = await db.query('SELECT COUNT(*) AS total FROM ??', [table]);
            hasAnyData ||= Number(countRows[0].total) > 0;
        }

        if (!hasAnyData) {
            const dataSql = fs.readFileSync(path.join(__dirname, 'database', 'db_data.sql'), 'utf8');
            await db.query(dataSql);
        }

        const tableCounts = [];
        for (const table of requiredTables) {
            const [countRows] = await db.query('SELECT COUNT(*) AS total FROM ??', [table]);
            tableCounts.push([table, Number(countRows[0].total)]);
        }

        const insufficientTables = tableCounts.filter(([, count]) => count < 1);
        if (insufficientTables.length > 0) {
            const details = insufficientTables.map(([table, count]) => `${table}: ${count}`).join(', ');
            console.warn(`Seeded data is incomplete. Tables with no rows: ${details}. The app will continue in fallback mode.`);
        }
    } catch (error) {
        console.error('Database initialization error:', error);
        process.exit(1);
    }
}

app.use('/api/users', userRouter);
app.use('/api/auth', authRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/posts', postsRouter);
app.use('/api/comments', commentsRouter);

initializeDatabase().then(() => {
    app.listen(3000, () => {
        console.log('Server running on port 3000');
    });
});