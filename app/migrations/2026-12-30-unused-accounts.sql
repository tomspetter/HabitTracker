-- Warnings before an unused account is deleted. Run once, before uploading 2.4.0.
-- Adds one empty table; nothing else is touched.
CREATE TABLE IF NOT EXISTS unused_warnings (
    user_id INT NOT NULL PRIMARY KEY,
    warned_on DATE NOT NULL,      -- first letter, 30 days before
    last_warned_on DATE NULL,     -- second letter, 7 days before
    delete_on DATE NOT NULL,      -- the date in the letters
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
