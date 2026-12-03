
-- =========================================================
-- DUMMY DATA FOR THE APP
-- =========================================================

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE notifications;
TRUNCATE TABLE post_subscriptions;
TRUNCATE TABLE post_favorites;
TRUNCATE TABLE comment_likes;
TRUNCATE TABLE post_likes;
TRUNCATE TABLE comments;
TRUNCATE TABLE post_categories;
TRUNCATE TABLE post_images;
TRUNCATE TABLE categories;
TRUNCATE TABLE posts;
TRUNCATE TABLE tokens;
TRUNCATE TABLE users;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. USERS
INSERT INTO users (id, login, password_hash, full_name, email, profile_picture, rating, email_confirmed, role) VALUES
(1, 'Vadim', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Vadim Admin', 'baggerf12@gmail.com', 'avatars/admin.jpg', 0, TRUE, 'admin'),
(2, 'john_doe', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'John Doe', 'john@example.com', 'avatars/john.jpg', 0, TRUE, 'user'),
(3, 'alice_w', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Alice Wonder', 'alice@example.com', 'avatars/alice.jpg', 0, TRUE, 'user'),
(4, 'bob_builder', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Bob Builder', 'bob@example.com', NULL, 0, TRUE, 'user'),
(5, 'charlie_dev', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Charlie Backend', 'charlie@example.com', 'avatars/charlie.jpg', 0, TRUE, 'user'),
(6, 'eva_coder', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Eva Frontend', 'eva@example.com', 'avatars/eva.jpg', 0, TRUE, 'user'),
(7, 'dev_guru', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Senior Tech Lead', 'guru@example.com', 'avatars/guru.jpg', 0, TRUE, 'admin'),
(8, 'frank_s', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Frank Security', 'frank@example.com', NULL, 0, TRUE, 'user'),
(9, 'grace_h', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'Grace Hopper', 'grace@example.com', 'avatars/grace.jpg', 0, TRUE, 'user'),
(10, 'unverified_guy', '$2b$10$e10vrdZRR1Gu7mU7RRmKNOtUuxIXj8tb2dFQp6sHFbV3pvPvi4o5q', 'New Student', 'newbie@example.com', NULL, 0, FALSE, 'user');

UPDATE users
SET created_at = CASE id
    WHEN 1 THEN NOW() - INTERVAL 365 DAY
    WHEN 2 THEN NOW() - INTERVAL 300 DAY
    WHEN 3 THEN NOW() - INTERVAL 240 DAY
    WHEN 4 THEN NOW() - INTERVAL 180 DAY
    WHEN 5 THEN NOW() - INTERVAL 120 DAY
    WHEN 6 THEN NOW() - INTERVAL 90 DAY
    WHEN 7 THEN NOW() - INTERVAL 60 DAY
    WHEN 8 THEN NOW() - INTERVAL 30 DAY
    WHEN 9 THEN NOW() - INTERVAL 7 DAY
    WHEN 10 THEN NOW() - INTERVAL 1 DAY
END
WHERE id BETWEEN 1 AND 10;

-- 2. CATEGORIES
INSERT INTO categories (id, title, description) VALUES
(1, 'Web Development', 'General topics related to full-stack web technologies'),
(2, 'JavaScript', 'Core JS, Node.js, frameworks, and tools'),
(3, 'Databases', 'SQL, NoSQL, ORMs, query optimization, and DB design'),
(4, 'DevOps & Docker', 'CI/CD pipelines, containerization, and infrastructure'),
(5, 'Cybersecurity', 'API protection, OWASP vulnerabilities, and auth mechanisms'),
(6, 'Frontend & React', 'UI/UX frameworks, CSS tricks, and browser internals'),
(7, 'Career & Advice', 'Job interviews, code reviews, and industry practices'),
(8, 'General', 'Platform announcements and community discussions');

-- 3. POSTS
INSERT INTO posts (id, author_id, title, publish_date, status, content, rating) VALUES
(1, 1, 'Welcome to USOF Developer Platform!', NOW() - INTERVAL 10 DAY, 'active', 'Hello everyone! Welcome to our developer Q&A forum. Ask questions, leave comments, and earn rating.', 0),
(2, 2, 'How to handle connection pools in Express with MySQL?', NOW() - INTERVAL 8 DAY, 'active', 'I am facing issues with connection timeouts when using mysql2 pool. How should I structure my database layer properly?', 0),
(3, 3, 'JWT Tokens vs HttpOnly Cookies for Auth', NOW() - INTERVAL 7 DAY, 'active', 'Which strategy is safer against XSS and CSRF when building REST APIs? Let us discuss security trade-offs.', 0),
(4, 5, 'Understanding SQL Indexes for Fast Queries', NOW() - INTERVAL 6 DAY, 'active', 'Indexes improve SELECT performance but slow down INSERT and UPDATE operations. Here is a detailed breakdown of B-Trees.', 0),
(5, 6, 'React 19 Server Components Explained', NOW() - INTERVAL 5 DAY, 'active', 'Server components allow rendering UI on the server to reduce bundle sizes. Here are code examples and use-cases.', 0),
(6, 7, 'Top 5 Security Flaws in Express.js Applications', NOW() - INTERVAL 4 DAY, 'active', '1. Missing rate limiting\n2. SQL injection\n3. Hardcoded secrets\n4. Unhandled error leaks\n5. Outdated packages.', 0),
(7, 8, 'Setting up Docker Compose for Node + MySQL', NOW() - INTERVAL 3 DAY, 'active', 'How to write a docker-compose.yml file with automatic network creation, volume persistence, and wait-for-it scripts.', 0),
(8, 9, 'How to prepare for Middle Node.js Interview in 2026', NOW() - INTERVAL 2 DAY, 'active', 'Key topics to cover: Event Loop, Streams, Buffers, Async/Await internals, SQL queries, and microservices concepts.', 0),
(9, 4, 'Draft: Work in progress guide on Kubernetes', NOW() - INTERVAL 1 DAY, 'inactive', 'This article is currently hidden and saved as draft...', 0),
(10, 1, 'Platform Rules and Guidelines Update', NOW() - INTERVAL 12 HOUR, 'active', 'Be polite, do not spam, tag your posts with appropriate categories, and support helpful contributors.', 0);

-- 4. POST IMAGES
INSERT INTO post_images (id, post_id, image_url, created_at) VALUES
(1, 1, 'uploads/posts/seed-post-1-1.jpg', NOW() - INTERVAL 10 DAY),
(2, 2, 'uploads/posts/seed-post-2-1.jpg', NOW() - INTERVAL 8 DAY),
(3, 3, 'uploads/posts/seed-post-3-1.jpg', NOW() - INTERVAL 7 DAY),
(4, 5, 'uploads/posts/seed-post-5-1.jpg', NOW() - INTERVAL 5 DAY),
(5, 6, 'uploads/posts/seed-post-6-1.jpg', NOW() - INTERVAL 4 DAY),
(6, 7, 'uploads/posts/seed-post-7-1.jpg', NOW() - INTERVAL 3 DAY),
(7, 8, 'uploads/posts/seed-post-8-1.jpg', NOW() - INTERVAL 2 DAY),
(8, 10, 'uploads/posts/seed-post-10-1.jpg', NOW() - INTERVAL 12 HOUR);

-- 5. POST CATEGORIES
INSERT INTO post_categories (post_id, category_id) VALUES
(1, 8),
(2, 1), (2, 2), (2, 3),
(3, 1), (3, 5),
(4, 3),
(5, 1), (5, 2), (5, 6),
(6, 1), (6, 2), (6, 5),
(7, 4),
(8, 2), (8, 7),
(9, 4),
(10, 8);

-- 6. COMMENTS AND REPLIES
INSERT INTO comments (id, author_id, post_id, parent_id, publish_date, status, content, rating) VALUES
(1, 1, 2, NULL, NOW() - INTERVAL 7 DAY, 'active', 'You should import the pool as a singleton module and use pool.promise().query() in your async handlers.', 0),
(2, 3, 2, NULL, NOW() - INTERVAL 7 DAY, 'active', 'Also make sure you never store plain SQL queries with user inputs. Always use prepared statements with placeholders (?)', 0),
(3, 4, 2, NULL, NOW() - INTERVAL 6 DAY, 'active', 'I had a similar issue, turning off multipleStatements fixed it for me.', 0),
(4, 7, 3, NULL, NOW() - INTERVAL 6 DAY, 'active', 'HttpOnly cookies + SameSite=Strict are best for web browsers. JWT in Auth headers is better for mobile apps.', 0),
(5, 2, 3, NULL, NOW() - INTERVAL 5 DAY, 'active', 'Thanks for clarifying! Should I also use anti-CSRF tokens when using cookies?', 0),
(6, 6, 5, NULL, NOW() - INTERVAL 4 DAY, 'active', 'Great article! SSR with Server Components significantly reduced our bundle size.', 0),
(7, 5, 6, NULL, NOW() - INTERVAL 3 DAY, 'active', 'Using express-rate-limit and helmet middleware solves half of these issues instantly.', 0),
(8, 8, 6, NULL, NOW() - INTERVAL 3 DAY, 'active', 'Don''t forget to use dotenv and never commit .env files to Git!', 0),
(9, 2, 1, NULL, NOW() - INTERVAL 9 DAY, 'active', 'Glad to be here! Looking forward to contributing.', 0),
(10, 3, 8, NULL, NOW() - INTERVAL 1 DAY, 'active', 'Understanding Event Loop phases (timers, poll, check) is always asked by interviewers.', 0),
(11, 10, 8, NULL, NOW() - INTERVAL 12 HOUR, 'inactive', 'This comment was removed by moderator due to spam links.', 0),
(12, 2, 2, 1, NOW() - INTERVAL 6 DAY, 'active', 'Thanks! I will refactor the database module around a shared pool.', 0),
(13, 5, 2, 2, NOW() - INTERVAL 5 DAY, 'active', 'Prepared statements also make the request handlers easier to test.', 0);

-- 7. POST LIKES
INSERT INTO post_likes (user_id, post_id, type) VALUES
(1, 2, 'like'), (3, 2, 'like'), (5, 2, 'like'), (6, 2, 'like'),
(1, 3, 'like'), (2, 3, 'like'), (4, 3, 'like'), (7, 3, 'like'), (9, 3, 'like'),
(2, 4, 'like'), (3, 4, 'like'), (6, 4, 'like'),
(1, 5, 'like'), (2, 5, 'like'), (3, 5, 'like'), (5, 5, 'like'), (7, 5, 'like'),
(2, 6, 'like'), (3, 6, 'like'), (4, 6, 'like'), (5, 6, 'like'), (8, 6, 'like'), (9, 6, 'like'),
(1, 7, 'like'), (3, 7, 'like'),
(1, 8, 'like'), (2, 8, 'like'), (3, 8, 'like'), (5, 8, 'like'), (6, 8, 'like'), (7, 8, 'like'),
(4, 1, 'dislike');

-- 8. COMMENT LIKES
INSERT INTO comment_likes (user_id, comment_id, type) VALUES
(2, 1, 'like'), (3, 1, 'like'), (5, 1, 'like'), (6, 1, 'like'),
(1, 2, 'like'), (5, 2, 'like'),
(1, 3, 'dislike'), (2, 3, 'dislike'),
(1, 4, 'like'), (2, 4, 'like'), (3, 4, 'like'), (5, 4, 'like'), (6, 4, 'like'),
(3, 5, 'like'),
(1, 6, 'like'), (2, 6, 'like'), (7, 6, 'like'),
(1, 7, 'like'), (3, 7, 'like'),
(1, 10, 'like'), (2, 10, 'like'), (6, 10, 'like');

INSERT INTO comment_likes (user_id, comment_id, type) VALUES
(1, 12, 'like'), (3, 12, 'like'), (1, 13, 'like');

-- 8. TOKENS
INSERT INTO tokens (id, user_id, token, type, created_at, expires_at) VALUES
(1, 10, 'verification_token_sample_123', 'EMAIL_VERIFY', NOW(), NOW() + INTERVAL 1 DAY),
(2, 2, 'reset_password_token_sample_456', 'PASSWORD_RESET', NOW(), NOW() + INTERVAL 15 MINUTE),
(3, 1, 'sample_refresh_token_string_789', 'REFRESH', NOW(), NOW() + INTERVAL 30 DAY),
(4, 3, 'sample_refresh_token_string_101', 'REFRESH', NOW(), NOW() + INTERVAL 30 DAY),
(5, 6, 'sample_refresh_token_string_202', 'REFRESH', NOW(), NOW() + INTERVAL 30 DAY);

-- 9. FAVORITES
INSERT INTO post_favorites (id, user_id, post_id, created_at) VALUES
(1, 2, 1, NOW() - INTERVAL 6 DAY),
(2, 3, 2, NOW() - INTERVAL 5 DAY),
(3, 4, 3, NOW() - INTERVAL 4 DAY),
(4, 5, 4, NOW() - INTERVAL 3 DAY),
(5, 6, 5, NOW() - INTERVAL 2 DAY),
(6, 7, 6, NOW() - INTERVAL 1 DAY),
(7, 8, 7, NOW() - INTERVAL 12 HOUR),
(8, 9, 8, NOW() - INTERVAL 6 HOUR);

-- 10. SUBSCRIPTIONS
INSERT INTO post_subscriptions (id, user_id, post_id, created_at) VALUES
(1, 2, 2, NOW() - INTERVAL 7 DAY),
(2, 3, 3, NOW() - INTERVAL 6 DAY),
(3, 4, 4, NOW() - INTERVAL 5 DAY),
(4, 5, 5, NOW() - INTERVAL 4 DAY),
(5, 6, 6, NOW() - INTERVAL 3 DAY),
(6, 7, 7, NOW() - INTERVAL 2 DAY),
(7, 8, 8, NOW() - INTERVAL 1 DAY),
(8, 9, 1, NOW() - INTERVAL 12 HOUR),
(9, 1, 2, NOW() - INTERVAL 2 HOUR),
(10, 1, 10, NOW() - INTERVAL 1 HOUR);

-- 11. NOTIFICATIONS
INSERT INTO notifications (id, user_id, post_id, actor_user_id, type, message, is_read, created_at) VALUES
(1, 2, 2, 3, 'comment', 'alice_w commented on a post you are following', FALSE, NOW() - INTERVAL 2 DAY),
(2, 3, 3, 5, 'comment', 'charlie_dev commented on a post you are following', FALSE, NOW() - INTERVAL 1 DAY),
(3, 5, 5, 6, 'update', 'eva_coder updated a post you subscribed to', FALSE, NOW() - INTERVAL 12 HOUR),
(4, 6, 6, 7, 'comment', 'dev_guru commented on a post you subscribed to', TRUE, NOW() - INTERVAL 6 HOUR),
(5, 1, 10, 2, 'update', 'john_doe updated a post you follow', FALSE, NOW() - INTERVAL 2 HOUR),
(6, 1, 2, 3, 'comment', 'alice_w commented on a post you follow', FALSE, NOW() - INTERVAL 1 HOUR),
(7, 1, 2, 5, 'comment', 'charlie_dev replied to a comment on a post you follow', FALSE, NOW() - INTERVAL 30 MINUTE),
(8, 3, 2, 2, 'update', 'john_doe updated a post you subscribed to', TRUE, NOW() - INTERVAL 15 MINUTE);

-- 12. UPDATE AGGREGATED RATINGS
UPDATE posts p
SET rating = COALESCE((
    SELECT SUM(CASE WHEN pl.type = 'like' THEN 1 WHEN pl.type = 'dislike' THEN -1 ELSE 0 END)
    FROM post_likes pl
    WHERE pl.post_id = p.id
), 0)
WHERE p.id > 0;

UPDATE comments c
SET rating = COALESCE((
    SELECT SUM(CASE WHEN cl.type = 'like' THEN 1 WHEN cl.type = 'dislike' THEN -1 ELSE 0 END)
    FROM comment_likes cl
    WHERE cl.comment_id = c.id
), 0)
WHERE c.id > 0;

UPDATE users u
SET rating =
    COALESCE((SELECT SUM(p.rating) FROM posts p WHERE p.author_id = u.id), 0) +
    COALESCE((SELECT SUM(c.rating) FROM comments c WHERE c.author_id = u.id), 0)
WHERE u.id > 0;