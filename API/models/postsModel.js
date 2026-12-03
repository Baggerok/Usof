const fs = require('fs');
const path = require('path');
const Model = require("./model");
const db = require("../database/db");

class Post extends Model {
    constructor(object) {
        super(object);
        this.table = "posts";
    }

    static normalizeCategories(input) {
        if (Array.isArray(input)) return input.map(String).filter(Boolean);
        if (typeof input === 'string') {
            const compact = input.trim();
            if (!compact) return [];
            if (compact.startsWith('[')) {
                try {
                    const parsed = JSON.parse(compact);
                    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
                } catch (error) {
                    return [];
                }
            }
            return compact.split(',').map((item) => item.trim()).filter(Boolean);
        }
        return [];
    }

    static toPublicImagePath(value) {
        if (!value) return null;
        const normalizedValue = String(value).replace(/\\/g, '/');
        const cleanedValue = normalizedValue.replace(/^\/+/, '');
        if (/^https?:\/\//i.test(cleanedValue)) return cleanedValue;
        if (cleanedValue.startsWith('uploads/')) return cleanedValue;
        return `uploads/${cleanedValue}`;
    }

    static async getImagesForPosts(postIds = []) {
        const workspace = process.env.DB_NAME;
        const uniqueIds = [...new Set((postIds || []).map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))];
        if (uniqueIds.length === 0) return {};

        const placeholders = uniqueIds.map(() => '?').join(', ');
        const [rows] = await db.query(
            `SELECT id, post_id, image_url FROM ${workspace}.post_images WHERE post_id IN (${placeholders}) ORDER BY created_at ASC, id ASC`,
            uniqueIds
        );

        const grouped = {};
        for (const row of rows) {
            const postId = Number(row.post_id);
            if (!grouped[postId]) grouped[postId] = [];
            grouped[postId].push({
                id: row.id,
                post_id: row.post_id,
                image_url: Post.toPublicImagePath(row.image_url)
            });
        }

        return grouped;
    }

    static async getImagesForPost(postId) {
        const workspace = process.env.DB_NAME;
        const [rows] = await db.query(
            `SELECT id, post_id, image_url FROM ${workspace}.post_images WHERE post_id = ? ORDER BY created_at ASC, id ASC`,
            [postId]
        );

        return rows.map((row) => ({
            id: row.id,
            post_id: row.post_id,
            image_url: Post.toPublicImagePath(row.image_url)
        }));
    }

    static async attachImages(postId, files = []) {
        const workspace = process.env.DB_NAME;
        const uploadedImages = Array.isArray(files) ? files.filter((file) => file && file.path) : [];
        if (!postId || uploadedImages.length === 0) return [];

        const values = uploadedImages.map((file) => {
            const normalizedPath = file.path.replace(/\\/g, '/');
            const relativePath = normalizedPath.includes('/uploads/')
                ? normalizedPath.slice(normalizedPath.lastIndexOf('/uploads/'))
                : normalizedPath.replace(/^.*?uploads\//, 'uploads/');
            return [Number(postId), relativePath.replace(/^\/+/, '')];
        });

        await db.query(
            `INSERT INTO ${workspace}.post_images (post_id, image_url) VALUES ?`,
            [values]
        );

        return Post.getImagesForPost(postId);
    }

    static async removeImages(postId, imageIds = []) {
        const workspace = process.env.DB_NAME;
        const ids = [...new Set((Array.isArray(imageIds) ? imageIds : []).map(Number).filter((id) => Number.isFinite(id) && id > 0))];
        if (!postId || ids.length === 0) return [];

        const [rows] = await db.query(
            `SELECT id, image_url FROM ${workspace}.post_images WHERE post_id = ? AND id IN (?)`,
            [postId, ids]
        );

        for (const row of rows) {
            const storagePath = Post.toPublicImagePath(row.image_url)
                ? path.join(__dirname, '..', Post.toPublicImagePath(row.image_url))
                : null;
            if (storagePath && fs.existsSync(storagePath)) {
                fs.unlinkSync(storagePath);
            }
        }

        await db.query(
            `DELETE FROM ${workspace}.post_images WHERE post_id = ? AND id IN (?)`,
            [postId, ids]
        );

        return rows;
    }

    // Получение постов с сортировкой и фильтрацией
    static async getAll(user, query = {}, pagination) {
        const workspace = process.env.DB_NAME;
        const {
            sort = 'likes',
            order = 'DESC',
            categories,
            status,
            startDate,
            endDate,
            search,
            author_id: authorId,
            subscribed,
            favorited
        } = query;

        const normalizedStatus = typeof status === 'string' ? status.trim().toLowerCase() : status;
        const safeStatus = ['active', 'inactive'].includes(normalizedStatus) ? normalizedStatus : null;
        const normalizedSort = typeof sort === 'string' ? sort.trim().toLowerCase() : 'likes';
        const safeSort = ['date', 'publish_date', 'likes', 'rating', 'comments'].includes(normalizedSort) ? normalizedSort : 'likes';
        const normalizedOrder = typeof order === 'string' ? order.trim().toUpperCase() : 'DESC';
        const safeOrder = normalizedOrder === 'ASC' ? 'ASC' : 'DESC';
        const userId = Number.isSafeInteger(Number(user?.id)) ? Number(user.id) : null;

        const whereConditions = ['1 = 1'];
        const params = [];
        if (authorId !== undefined) {
            whereConditions.push('p.author_id = ?');
            params.push(Number(authorId));
        }

        if (subscribed === 'true') {
            whereConditions.push(`p.status = 'active'`);
            whereConditions.push(`EXISTS (
                SELECT 1
                FROM ${workspace}.post_subscriptions profile_subscription
                WHERE profile_subscription.post_id = p.id
                  AND profile_subscription.user_id = ?
            )`);
            params.push(userId);
        }

        if (favorited === 'true') {
            whereConditions.push(`EXISTS (
                SELECT 1
                FROM ${workspace}.post_favorites profile_favorite
                WHERE profile_favorite.post_id = p.id
                  AND profile_favorite.user_id = ?
            )`);
            params.push(userId);
        }

        // --- 1. ФИЛЬТРАЦИЯ ПО СТАТУСУ И ПРАВАМ ДОСТУПА ---
        if (user?.role === 'admin') {
            if (safeStatus) {
                whereConditions.push('p.status = ?');
                params.push(safeStatus);
            }
        } else if (user?.id) {
            if (safeStatus === 'active') {
                whereConditions.push("p.status = 'active'");
            } else if (safeStatus === 'inactive') {
                whereConditions.push("p.status = 'inactive' AND p.author_id = ?");
                params.push(user.id);
            } else {
                whereConditions.push("(p.status = 'active' OR p.author_id = ?)");
                params.push(user.id);
            }
        } else {
            whereConditions.push("p.status = 'active'");
        }

        // --- 2. ФИЛЬТРАЦИЯ ПО КАТЕГОРИЯМ ---
        const rawCategories = Array.isArray(categories)
            ? categories
            : typeof categories === 'string'
                ? categories.split(',')
                : [];

        const catList = rawCategories
            .map(item => String(item).trim())
            .filter(Boolean);

        if (catList.length > 0) {
            const isNumeric = catList.every(item => !isNaN(item));
            if (isNumeric) {
                whereConditions.push(`p.id IN (
                    SELECT post_id FROM ${workspace}.post_categories
                    WHERE category_id IN (?)
                )`);
                params.push(catList.map(Number));
            } else {
                whereConditions.push(`p.id IN (
                    SELECT pc.post_id FROM ${workspace}.post_categories pc
                    JOIN ${workspace}.categories c ON pc.category_id = c.id
                    WHERE c.title IN (?)
                )`);
                params.push(catList);
            }
        }

        // --- 3. ФИЛЬТРАЦИЯ ПО ИНТЕРВАЛУ ДАТ ---
        if (startDate) {
            whereConditions.push('p.publish_date >= ?');
            params.push(startDate);
        }
        if (endDate) {
            whereConditions.push('p.publish_date <= ?');
            params.push(endDate);
        }

        const normalizedSearch = typeof search === 'string' ? search.trim() : '';
        if (normalizedSearch) {
            const escapedSearch = normalizedSearch.replace(/[!%_]/g, '!$&');
            const searchPattern = `%${escapedSearch}%`;
            whereConditions.push("(p.title LIKE ? ESCAPE '!' OR p.content LIKE ? ESCAPE '!')");
            params.push(searchPattern, searchPattern);
        }

        // --- 4. СОРТИРОВКА ---
        let orderByClause = `ORDER BY p.rating ${safeOrder}, p.publish_date DESC`;

        if (safeSort === 'date' || safeSort === 'publish_date') {
            orderByClause = `ORDER BY p.publish_date ${safeOrder}`;
        } else if (safeSort === 'likes') {
            orderByClause = `ORDER BY (
                SELECT COUNT(*)
                FROM ${workspace}.post_likes post_like_count
                WHERE post_like_count.post_id = p.id AND post_like_count.type = 'like'
            ) ${safeOrder}, p.rating DESC, p.publish_date DESC`;
        } else if (safeSort === 'rating') {
            orderByClause = `ORDER BY p.rating ${safeOrder}, p.publish_date DESC`;
        } else if (safeSort === 'comments') {
            orderByClause = `ORDER BY comments_count ${safeOrder}, p.publish_date DESC`;
        }

        const whereClause = whereConditions.join(' AND ');

        const [countRows] = await db.query(`
            SELECT COUNT(DISTINCT p.id) AS total
            FROM ${workspace}.posts p
            WHERE ${whereClause}
        `, params);

        const userPostFields = userId == null
            ? 'NULL AS user_vote'
            : `(
                    SELECT pl.type
                    FROM ${workspace}.post_likes pl
                    WHERE pl.post_id = p.id AND pl.user_id = ?
                    LIMIT 1
                ) AS user_vote`;

        const sql = `
            SELECT 
                p.id, p.author_id, p.title, p.publish_date, p.status, p.content, p.rating,
                CASE WHEN u.full_name = 'deleted' THEN 'deleted' ELSE u.login END AS author_login,
                u.full_name AS author_full_name,
                u.profile_picture AS author_avatar,
                ${userPostFields},
                (
                    SELECT COUNT(*)
                    FROM ${workspace}.comments comment_count
                    WHERE comment_count.post_id = p.id AND comment_count.status = 'active'
                ) AS comments_count,
                COALESCE(
                    JSON_ARRAYAGG(
                        IF(c.id IS NOT NULL, JSON_OBJECT('id', c.id, 'title', c.title), NULL)
                    ), 
                    JSON_ARRAY()
                ) AS categories
            FROM ${workspace}.posts p
            LEFT JOIN ${workspace}.users u ON p.author_id = u.id
            LEFT JOIN ${workspace}.post_categories pc ON p.id = pc.post_id
            LEFT JOIN ${workspace}.categories c ON pc.category_id = c.id
            WHERE ${whereClause}
            GROUP BY p.id
            ${orderByClause}
            LIMIT ? OFFSET ?
        `;

        const queryParams = [
            ...(userId == null ? [] : [userId]),
            ...params,
            pagination.limit,
            pagination.offset
        ];
        const [rows] = await db.query(sql, queryParams);
        const postIds = rows.map((post) => post.id).filter((id) => id != null);
        const postImagesById = postIds.length > 0 ? await Post.getImagesForPosts(postIds) : {};

        return {
            data: rows.map(post => {
                const parsed = typeof post.categories === 'string' ? JSON.parse(post.categories) : post.categories;
                return {
                    ...post,
                    comments_count: Number(post.comments_count),
                    categories: (parsed || []).filter(Boolean),
                    images: postImagesById[post.id] || []
                };
            }),
            total: Number(countRows[0].total)
        };
    }

    // GET /api/posts/:post_id
    static async getById(postId, user) {
        const workspace = process.env.DB_NAME;
        const visibility = user?.role === 'admin'
            ? ''
            : user?.id
                ? 'AND (p.status = \'active\' OR p.author_id = ?)'
                : 'AND p.status = \'active\'';
        const params = user?.role === 'admin' ? [postId] : user?.id ? [postId, user.id] : [postId];
        const userId = Number.isSafeInteger(Number(user?.id)) ? Number(user.id) : null;
        const userPostFields = userId == null
            ? 'NULL AS user_vote'
            : `(
                    SELECT pl.type
                    FROM ${workspace}.post_likes pl
                    WHERE pl.post_id = p.id AND pl.user_id = ?
                    LIMIT 1
                ) AS user_vote`;
        if (userId != null) {
            params.unshift(userId);
        }
        const [rows] = await db.query(`
            SELECT 
                p.id, p.author_id, p.title, p.publish_date, p.status, p.content, p.rating,
                CASE WHEN u.full_name = 'deleted' THEN 'deleted' ELSE u.login END AS author_login,
                u.full_name AS author_full_name,
                u.profile_picture AS author_avatar,
                ${userPostFields},
                (
                    SELECT COUNT(*)
                    FROM ${workspace}.comments comment_count
                    WHERE comment_count.post_id = p.id AND comment_count.status = 'active'
                ) AS comments_count,
                COALESCE(
                    JSON_ARRAYAGG(
                        IF(c.id IS NOT NULL, JSON_OBJECT('id', c.id, 'title', c.title, 'description', c.description), NULL)
                    ), 
                    JSON_ARRAY()
                ) AS categories
            FROM ${workspace}.posts p
            LEFT JOIN ${workspace}.users u ON p.author_id = u.id
            LEFT JOIN ${workspace}.post_categories pc ON p.id = pc.post_id
            LEFT JOIN ${workspace}.categories c ON pc.category_id = c.id
            WHERE p.id = ? ${visibility}
            GROUP BY p.id
        `, params);

        if (rows.length === 0) return null;

        const post = rows[0];
        let parsed = typeof post.categories === 'string' ? JSON.parse(post.categories) : post.categories;
        const images = await Post.getImagesForPost(post.id);
        return {
            ...post,
            comments_count: Number(post.comments_count),
            categories: (parsed || []).filter(Boolean),
            images
        };
    }

    // Получить категории, привязанные к этому посту
    async getCategories() {
        if (!this.id) return [];
        const workspace = `${process.env.DB_NAME}`;

        const [categories] = await db.query(
            `SELECT c.id, c.title, c.description 
             FROM ${workspace}.categories c
             JOIN ${workspace}.post_categories pc ON c.id = pc.category_id
             WHERE pc.post_id = ?`,
            [this.id]
        );

        return categories;
    }

    // Привязать список категорий к посту
    async setCategories(categoryIds = []) {
        if (!this.id) return;
        const workspace = `${process.env.DB_NAME}`;

        // 1. Сначала удаляем старые связи поста с категориями
        await db.query(
            `DELETE FROM ${workspace}.post_categories WHERE post_id = ?`,
            [this.id]
        );

        // 2. Добавляем новые связи, если массивов категорий не пуст
        if (Array.isArray(categoryIds) && categoryIds.length > 0) {
            const values = categoryIds.map(catId => [this.id, Number(catId)]);
            await db.query(
                `INSERT INTO ${workspace}.post_categories (post_id, category_id) VALUES ?`,
                [values]
            );
        }
    }

    static async deleteWithRatingCleanup(postId) {
        const workspace = process.env.DB_NAME;
        const connection = await db.getConnection();

        try {
            await connection.beginTransaction();

            const [posts] = await connection.query(
                `SELECT author_id FROM ${workspace}.posts WHERE id = ? FOR UPDATE`,
                [postId]
            );

            if (posts.length === 0) {
                await connection.rollback();
                return false;
            }

            const [ratingRows] = await connection.query(
                `SELECT COALESCE(SUM(CASE WHEN type = 'like' THEN 1 ELSE -1 END), 0) AS rating_delta
                 FROM ${workspace}.post_likes WHERE post_id = ?`,
                [postId]
            );

            await connection.query(
                `UPDATE ${workspace}.users SET rating = rating - ? WHERE id = ?`,
                [ratingRows[0].rating_delta, posts[0].author_id]
            );
            await connection.query(
                `DELETE FROM ${workspace}.post_images WHERE post_id = ?`,
                [postId]
            );
            await connection.query(
                `DELETE FROM ${workspace}.posts WHERE id = ?`,
                [postId]
            );

            await connection.commit();
            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }
}

module.exports = Post;