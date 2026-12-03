const multer = require('multer');
const path = require('path');
const fs = require('fs');

function ensureUploadDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function fileFilter(req, file, cb) {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
        cb(null, true);
        return;
    }

    cb(new Error('Only image files are allowed!'), false);
}

function createImageUpload({
    directory,
    fieldName = 'images',
    maxFiles = 3,
    prefix = 'upload'
} = {}) {
    const uploadDir = directory || 'uploads/avatars/';
    ensureUploadDirectory(uploadDir);

    const storage = multer.diskStorage({
        destination: (req, file, cb) => {
            cb(null, uploadDir);
        },
        filename: (req, file, cb) => {
            const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
            const ext = path.extname(file.originalname);
            const userId = req.user && Number.isFinite(Number(req.user.id)) ? req.user.id : 'guest';
            cb(null, `${fieldName}-${prefix}-${userId}-${uniqueSuffix}${ext}`);
        }
    });

    return multer({
        storage,
        fileFilter,
        limits: {
            fileSize: 5 * 1024 * 1024,
            files: maxFiles
        }
    });
}

const avatarUploadDir = 'uploads/avatars/';
ensureUploadDirectory(avatarUploadDir);

const upload = createImageUpload({
    directory: avatarUploadDir,
    fieldName: 'avatar',
    maxFiles: 1,
    prefix: 'avatar'
});

module.exports = upload;
module.exports.createImageUpload = createImageUpload;