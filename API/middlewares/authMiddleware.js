const jwt = require("jsonwebtoken");

function getAccessToken(req) {
    if (req.cookies?.accessToken) return req.cookies.accessToken;

    const authHeader = req.headers['authorization'];
    const bearerMatch = typeof authHeader === 'string' && authHeader.match(/^Bearer\s+(.+)$/i);
    return bearerMatch ? bearerMatch[1] : null;
}

function authenticateToken(req, res, next) {
    const token = getAccessToken(req);

    if (!token) {
        return res.status(401).json({ success: false, message: "JWT token is missing" });
    }

    jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, user) => {
        if (err) {
            return res.status(401).json({ success: false, message: "Invalid or expired JWT token" });
        }
        req.user = user;
        next();
    });
}

function optionalAuthenticateToken(req, res, next) {
    const token = getAccessToken(req);

    if (!token) return next();

    jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, user) => {
        if (!err) req.user = user;
        next();
    });
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ 
            success: false, 
            message: "Access denied. Admin rights required!" 
        });
    }
    next();
}

module.exports = { authenticateToken, optionalAuthenticateToken, requireAdmin };