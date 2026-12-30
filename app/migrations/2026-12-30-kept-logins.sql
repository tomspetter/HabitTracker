-- Lets people stay logged in on a device for 30 days.
-- Run once, before uploading 2.2.0. Adds one empty table; nothing else is touched.

CREATE TABLE IF NOT EXISTS kept_logins (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,  -- SHA-256; the token itself is only in the browser's cookie
    user_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_kept_user (user_id),
    INDEX idx_kept_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
