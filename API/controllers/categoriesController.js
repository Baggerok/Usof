const Category = require("../models/categoriesModel");
const { parsePagination, buildPagination } = require("../utils/pagination");

class categoriesController {
    // GET /api/categories
    static async getAllCategories(req, res) {
        try {
            const categories = await Category.getAll();
            return res.json({ success: true, count: categories.length, data: categories });
        } catch (e) {
            console.error("Error in getAllCategories:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // GET /api/categories/:category_id
    static async getCategoryById(req, res) {
        const { category_id } = req.params;
        if (!category_id || isNaN(category_id)) {
            return res.status(400).json({ success: false, message: "Invalid Category ID" });
        }

        try {
            const category = new Category({ id: category_id });
            const found = await category.find(category_id);
            if (!found) {
                return res.status(404).json({ success: false, message: "Category not found" });
            }
            delete category.table;
            return res.json({ success: true, data: category });
        } catch (e) {
            console.error("Error in getCategoryById:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // GET /api/categories/:category_id/posts
    static async getPostsByCategory(req, res) {
        const { category_id } = req.params;
        const pagination = parsePagination(req.query);
        if (!category_id || isNaN(category_id)) {
            return res.status(400).json({ success: false, message: "Invalid Category ID" });
        }
        if (pagination.error) {
            return res.status(400).json({ success: false, message: pagination.error });
        }

        try {
            const category = new Category({ id: category_id });
            const found = await category.find(category_id);
            if (!found) {
                return res.status(404).json({ success: false, message: "Category not found" });
            }

            const result = await Category.getPostsByCategoryId(category_id, pagination);
            return res.json({
                success: true,
                count: result.data.length,
                pagination: buildPagination(pagination.page, pagination.limit, result.total),
                data: result.data
            });
        } catch (e) {
            console.error("Error in getPostsByCategory:", e);
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // POST /api/categories
    static async createCategory(req, res) {
        const { title, description } = req.body;
        if (!title) {
            return res.status(400).json({ success: false, message: "Title is required" });
        }

        try {
            const newCategory = new Category({ title, description: description || null });
            await newCategory.save();
            delete newCategory.table;

            return res.status(201).json({ success: true, data: newCategory });
        } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') {
                return res.status(400).json({ success: false, message: "Category already exists" });
            }
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // PATCH /api/categories/:category_id
    static async updateCategory(req, res) {
        const { category_id } = req.params;
        const { title, description } = req.body;

        if (!category_id || isNaN(category_id)) {
            return res.status(400).json({ success: false, message: "Invalid Category ID" });
        }

        try {
            const category = new Category({ id: category_id });
            const found = await category.find(category_id);

            if (!found) {
                return res.status(404).json({ success: false, message: "Category not found" });
            }

            if (title !== undefined) category.title = title;
            if (description !== undefined) category.description = description;

            await category.save();
            delete category.table;

            return res.json({ success: true, data: category });
        } catch (e) {
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }

    // DELETE /api/categories/:category_id
    static async deleteCategory(req, res) {
        const { category_id } = req.params;
        if (!category_id || isNaN(category_id)) {
            return res.status(400).json({ success: false, message: "Invalid Category ID" });
        }

        try {
            const category = new Category({ id: category_id });
            const found = await category.find(category_id);
            if (!found) {
                return res.status(404).json({ success: false, message: "Category not found" });
            }

            await category.delete();
            return res.json({ success: true, message: "Category deleted" });
        } catch (e) {
            return res.status(500).json({ success: false, message: "Server error" });
        }
    }
}

module.exports = categoriesController;