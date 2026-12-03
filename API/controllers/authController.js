const crypto = require('crypto');
const bcrypt = require('bcrypt');
const nodemailer = require('nodemailer');
const jwt = require("jsonwebtoken");

const User = require('../models/usersModel');
const Token = require('../models/tokensModel');

const VERIFY_TYPE = "EMAIL_VERIFY";
const PASSWORD_TYPE = "PASSWORD_RESET";
const REFRESH_TYPE = "REFRESH";
const ACCESS_TOKEN_TTL = 15 * 60 * 1000;
const REFRESH_TOKEN_TTL = 30 * 24 * 60 * 60 * 1000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

class AuthController {
    static async sendEmailVerificationLink(userId, email) {
        const verificationToken = await createAndSaveToken(userId, VERIFY_TYPE);
        const confirmUrl = `${FRONTEND_URL}/verify-email?token=${verificationToken.token}`;
        const emailHtml = `
            <h2>Email Verification</h2>
            <p>Please confirm your new email address by clicking the link below:</p>
            <a href="${confirmUrl}">${confirmUrl}</a>
        `;

        await sendEmail(email, "Email Verification", emailHtml);
    }

    static async register(req, res) {
        const { login, email, password, password_confirmation, full_name } = req.body || {};

        if (![login, email, password, password_confirmation, full_name].every(value => typeof value === 'string' && value.trim())) {
            return res.status(400).json({
                success: false,
                message: "Please provide login, email, password, password_confirmation and full_name"
            });
        }

        if (password !== password_confirmation) {
            return res.status(400).json({ 
                success: false, 
                message: "Passwords do not match" 
            });
        }

        try {
            const password_hash = await bcrypt.hash(password, 10);

            const newUser = new User({
                login,
                email,
                full_name,
                password_hash,
            });

            await newUser.save();

            const verificationToken = await createAndSaveToken(newUser.id, VERIFY_TYPE);

            const confirmUrl = `${FRONTEND_URL}/verify-email?token=${verificationToken.token}`;
            const emailHtml = `
                <h2>Email Verification</h2>
                <p>Please confirm your email by clicking the link below:</p>
                <a href="${confirmUrl}">${confirmUrl}</a>
            `;

            await sendEmail(email, "Email Verification", emailHtml);

            return res.status(201).json({ 
                success: true,
                message: 'User created! Please check your email to verify your account.'
            });
        } catch (e) {
            console.error("Registration error:", e);

            if (e.code === 'ER_DUP_ENTRY' || e.errno === 1062) {
                const field = e.message.includes('login') ? 'Login' : 'Email';
                return res.status(400).json({
                    success: false,
                    message: `User with such ${field} already exists!`
                });
            }

            return res.status(500).json({
                success: false,
                message: "Server error during registration"
            });
        }
    }

    static async login(req, res) {
        const { LoginOrEmail, password } = req.body || {};

        if (typeof LoginOrEmail !== 'string' || !LoginOrEmail.trim() ||
            typeof password !== 'string' || !password) {
            return res.status(400).json({
                success: false,
                message: "Please provide LoginOrEmail and password!"
            });
        }

        try {
            const tempUser = new User({ loginOrEmail: LoginOrEmail.trim() });
            const userData = await tempUser.findByLoginOrEmail();

            if (!userData) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid username or password!"
                });
            }

            const isPasswordValid = await bcrypt.compare(password, userData.password_hash);

            if (!isPasswordValid) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid username or password!"
                });
            }

            if (!userData.email_confirmed) {
                const verificationToken = await createAndSaveToken(userData.id, VERIFY_TYPE);

                const confirmUrl = `${FRONTEND_URL}/verify-email?token=${verificationToken.token}`;
                const emailHtml = `
                    <h2>Email Verification</h2>
                    <p>Please confirm your email by clicking the link below:</p>
                    <a href="${confirmUrl}">${confirmUrl}</a>
                `;

                await sendEmail(userData.email, "Email Verification", emailHtml);

                return res.status(401).json({
                    success: false,
                    message: "Email not confirmed. A verification link has been sent to your email."
                });
            }

            const jwtUser = {
                id: userData.id,
                login: userData.login,
                full_name: userData.full_name,
                profile_picture: userData.profile_picture,
                email: userData.email,
                role: userData.role
            };

            const accessToken = jwt.sign(jwtUser, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });

            const refreshTokenValue = crypto.randomBytes(64).toString('hex');
            const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL);

            const refreshTokenModel = new Token({
                user_id: userData.id,
                token: refreshTokenValue,
                type: REFRESH_TYPE,
                expires_at: refreshExpiresAt
            });
            await refreshTokenModel.save();

            setAccessTokenCookie(res, accessToken);
            res.cookie('refreshToken', refreshTokenValue, getCookieOptions(REFRESH_TOKEN_TTL));

            return res.json({
                success: true,
                message: "Logged in successfully!",
                data: jwtUser
            });
        } catch (e) {
            console.error("Login error:", e.message);
            return res.status(500).json({
                success: false,
                message: "Server error during login"
            });
        }
    }

    static async currentUser(req, res) {
        try {
            const user = new User({ id: req.user.id });
            const userData = await user.find(req.user.id);

            if (!userData) {
                return res.status(404).json({
                    success: false,
                    message: "User not found"
                });
            }

            return res.json({
                success: true,
                data: {
                    id: userData.id,
                    login: userData.login,
                    full_name: userData.full_name,
                    profile_picture: userData.profile_picture,
                    email: userData.email,
                    role: userData.role
                }
            });
        } catch (e) {
            console.error("Current user lookup error:", e);
            return res.status(500).json({
                success: false,
                message: "Server error while loading current user"
            });
        }
    }

    static async logout(req, res) {
        const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

        if (refreshToken) {
            try {
                const mailTokenInstance = new Token({ token: refreshToken });
                const tokenRecord = await mailTokenInstance.findByTokenAndType(refreshToken, REFRESH_TYPE);

                if (tokenRecord) {
                    await new Token({ id: tokenRecord.id }).delete();
                }
            } catch (e) {
                console.error("Logout DB cleanup error:", e);
            }
        }

        const cookieOptions = { path: '/' };
        res.clearCookie('accessToken', cookieOptions);
        res.clearCookie('refreshToken', cookieOptions);

        const legacyCookieOptions = { path: '/api/auth' };
        res.clearCookie('accessToken', legacyCookieOptions);
        res.clearCookie('refreshToken', legacyCookieOptions);
        return res.json({ success: true, message: "Logged out successfully" });
    }

    static async refreshToken(req, res) {
        const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
        const clearAuthCookies = () => {
            res.clearCookie('accessToken', { path: '/' });
            res.clearCookie('refreshToken', { path: '/' });
        };

        if (!refreshToken) {
            clearAuthCookies();
            return res.status(401).json({ success: false, message: "Refresh token is missing" });
        }

        try {
            const mailTokenInstance = new Token({ token: refreshToken });
            const tokenRecord = await mailTokenInstance.findByTokenAndType(refreshToken, REFRESH_TYPE);

            if (!tokenRecord) {
                clearAuthCookies();
                return res.status(403).json({ success: false, message: "Invalid refresh token" });
            }

            if (new Date(tokenRecord.expires_at) < new Date()) {
                await new Token({ id: tokenRecord.id }).delete();
                clearAuthCookies();

                return res.status(403).json({ success: false, message: "Refresh token has expired" });
            }

            const user = new User({ id: tokenRecord.user_id });
            const userData = await user.find(tokenRecord.user_id);
            if (!userData) {
                await new Token({ id: tokenRecord.id }).delete();
                clearAuthCookies();
                return res.status(403).json({ success: false, message: "Refresh token user no longer exists" });
            }

            const jwtUser = {
                id: userData.id,
                login: userData.login,
                full_name: userData.full_name,
                profile_picture: userData.profile_picture,
                email: userData.email,
                role: userData.role
            };
            const newAccessToken = jwt.sign(jwtUser, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });
            const newRefreshToken = crypto.randomBytes(64).toString('hex');
            const refreshedToken = new Token({
                ...tokenRecord,
                token: newRefreshToken,
                expires_at: new Date(Date.now() + REFRESH_TOKEN_TTL)
            });
            await refreshedToken.save();

            setAccessTokenCookie(res, newAccessToken);
            res.cookie('refreshToken', newRefreshToken, getCookieOptions(REFRESH_TOKEN_TTL));

            return res.json({
                success: true
            });
        } catch (e) {
            console.error("Refresh token error:", e);
            return res.status(500).json({ success: false, message: "Server error during token refresh" });
        }
    }

    static async requestPasswordReset(req, res) {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Please provide an email address!" 
            });
        }

        try {
            const tempUser = new User({ email });
            const userData = await tempUser.findByEmail();

            if (!userData) {
                return res.status(404).json({
                    success: false,
                    message: "User with this email does not exist!" 
                });
            }

            if (!userData.email_confirmed) {
                const verificationToken = await createAndSaveToken(userData.id, VERIFY_TYPE);

                const confirmUrl = `${FRONTEND_URL}/verify-email?token=${verificationToken.token}`;
                const emailHtml = `
                    <h2>Email Verification</h2>
                    <p>Please confirm your email by clicking the link below:</p>
                    <a href="${confirmUrl}">${confirmUrl}</a>
                `;

                await sendEmail(userData.email, "Email Verification", emailHtml);

                return res.status(401).json({
                    success: false,
                    message: "Email not confirmed. A verification link has been sent to your email."
                });
            }

            const resetToken = await createAndSaveToken(userData.id, PASSWORD_TYPE);
            const confirmUrl = `${FRONTEND_URL}/reset-password/${resetToken.token}`;

            const emailHtml = `
                <h2>Password Reset</h2>
                <p>Reset your password by clicking the link below:</p>
                <a href="${confirmUrl}">${confirmUrl}</a>
            `;

            await sendEmail(userData.email, "Password Reset Request", emailHtml);

            return res.json({
                success: true,
                message: "Password reset link has been sent to your email."
            });
        } catch (e) {
            console.error("Password reset error:", e);
            return res.status(500).json({
                success: false,
                message: "Server error during password reset request"
            });
        }
    }

    static async confirmPasswordReset(req, res) {
        const { confirm_token } = req.params;
        const { newpassword, confirmpassword } = req.body;

        if (!confirm_token) {
            return res.status(400).json({
                success: false,
                message: "Token is missing"
            });
        }

        if (!newpassword) {
            return res.status(400).json({
                success: false,
                message: "Please provide a new password!"
            });
        }

        if (confirmpassword && newpassword !== confirmpassword) {
            return res.status(400).json({
                success: false,
                message: "Passwords do not match"
            });
        }

        try {
            const tokenInstance = new Token({ token: confirm_token });
            const tokenRecord = await tokenInstance.findByTokenAndType(confirm_token, PASSWORD_TYPE);

            if (!tokenRecord) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or expired password reset token"
                });
            }

            const now = new Date();
            if (new Date(tokenRecord.expires_at) < now) {
                const expiredTokenRecord = new Token({ 
                    user_id: tokenRecord.user_id, 
                    type: tokenRecord.type 
                });
                await expiredTokenRecord.deleteByUserIdAndType();

                return res.status(400).json({
                    success: false,
                    message: "Password reset token has expired. Please request a new one."
                });
            }

            const user = new User({ id: tokenRecord.user_id });
            await user.find(tokenRecord.user_id);

            const password_hash = await bcrypt.hash(newpassword, 10);
            user.password_hash = password_hash;
            await user.save();

            const tokenToDelete = new Token({ 
                user_id: tokenRecord.user_id, 
                type: tokenRecord.type 
            });
            await tokenToDelete.deleteByUserIdAndType();

            return res.json({
                success: true,
                message: "Password has been successfully reset!"
            });
        } catch (e) {
            console.error("Confirm password reset error:", e);
            return res.status(500).json({
                success: false,
                message: "Server error during password reset confirmation"
            });
        }
    }

    static async verifyEmail(req, res) {
        const { token } = req.query;

        if (!token) {
            return res.status(400).json({ 
                success: false, 
                message: "Token is missing" 
            });
        }

        try {
            const tokenInstance = new Token({ token });
            const tokenRecord = await tokenInstance.findByTokenAndType(token, VERIFY_TYPE);

            if (!tokenRecord) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid token or email already confirmed"
                });
            }

            const now = new Date();
            if (new Date(tokenRecord.expires_at) < now) {
                const expiredTokenRecord = new Token({ 
                    user_id: tokenRecord.user_id, 
                    type: tokenRecord.type 
                });
                await expiredTokenRecord.deleteByUserIdAndType();

                return res.status(400).json({
                    success: false,
                    message: "Verification token has expired. Please try logging in to receive a new link."
                });
            }

            const user = new User({ id: tokenRecord.user_id });
            const found = await user.find(tokenRecord.user_id);
            if (!found) {
                return res.status(404).json({
                    success: false,
                    message: "User associated with this verification link was not found"
                });
            }

            user.email_confirmed = 1;
            await user.save();

            const tokenToDelete = new Token({ 
                user_id: tokenRecord.user_id, 
                type: VERIFY_TYPE 
            });
            await tokenToDelete.deleteByUserIdAndType();

            return res.json({
                success: true,
                message: "Email has been successfully verified!"
            });
        } catch (e) {
            console.error("Email verification error:", e);
            if (e.code === 'ER_DUP_ENTRY' || e.errno === 1062) {
                return res.status(409).json({
                    success: false,
                    message: "This email address is no longer available. Request confirmation for a different address."
                });
            }
            return res.status(500).json({
                success: false,
                message: "Server error during email verification"
            });
        }
    }

    
}

function getCookieOptions(maxAge) {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/',
        maxAge
    };
}

function setAccessTokenCookie(res, token) {
    res.cookie('accessToken', token, getCookieOptions(ACCESS_TOKEN_TTL));
}

async function createAndSaveToken(userID, tokenType) {
    const oldTokens = new Token({ user_id: userID, type: tokenType });
    await oldTokens.deleteByUserIdAndType();
    
    await Token.deleteExpired(); 

    const tokenValue = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 1 * 60 * 60 * 1000);

    const generatedToken = new Token({
        user_id: userID,
        token: tokenValue,
        type: tokenType,
        expires_at: expiresAt,
    });

    await generatedToken.save();
    return generatedToken;
}

async function sendEmail(receiver, topic, content) {
    const transporter = nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    try {
        const info = await transporter.sendMail({
            from: `"Usof Team" <${process.env.SMTP_USER}>`,
            to: receiver,
            subject: topic,
            html: content,
        });

        console.log("Message sent: %s", info.messageId);
    } catch (err) {
        console.error("Error while sending mail:", err);
        throw err;
    }
}

module.exports = AuthController;