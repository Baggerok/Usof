const Like = require('../models/likesModel');

class likesController {
    static async getLikes(req, res, targetType) {
        const targetId = req.params.post_id || req.params.comment_id;

        if (!targetId || isNaN(targetId)) {
            return res.status(400).json({ success: false, message: `Invalid ${targetType} ID` });
        }

        try {
            const likes = await Like.getLikes(Number(targetId), targetType);
            return res.json({ success: true, count: likes.length, data: likes });
        } catch (e) {
            console.error("Error in getLikes:", e);
            return res.status(500).json({ success: false, message: "Server error fetching likes" });
        }
    }

    static async addLike(req, res, targetType) {
        const targetId = req.params.post_id || req.params.comment_id;
        const { type, count, author } = req.body;

        if (!targetId || isNaN(targetId)) {
            return res.status(400).json({ success: false, message: `Invalid ${targetType} ID` });
        }

        if (!type || !['like', 'dislike'].includes(type)) {
            return res.status(400).json({ success: false, message: "Type must be 'like' or 'dislike'" });
        }

        if (count !== undefined || author === 'system') {
            return res.status(403).json({ success: false, message: "System vote injection is disabled" });
        }

        try {
            const result = await Like.toggleVote({
                userId: req.user.id,
                targetId: Number(targetId),
                targetType,
                voteType: type
            });

            return res.status(result.status).json({ success: result.status === 200, message: result.message });
        } catch (e) {
            console.error("Error in addLike:", e);
            return res.status(500).json({ success: false, message: "Server error setting vote" });
        }
    }

    static async deleteLike(req, res, targetType) {
        const targetId = req.params.post_id || req.params.comment_id;

        if (!targetId || isNaN(targetId)) {
            return res.status(400).json({ success: false, message: `Invalid ${targetType} ID` });
        }

        try {
            const result = await Like.deleteVote({
                userId: req.user.id,
                targetId: Number(targetId),
                targetType
            });

            return res.status(result.status).json({ success: result.status === 200, message: result.message });
        } catch (e) {
            console.error("Error in deleteLike:", e);
            return res.status(500).json({ success: false, message: "Server error removing vote" });
        }
    }
}

module.exports = likesController;