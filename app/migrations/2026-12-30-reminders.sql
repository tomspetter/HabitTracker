-- Email reminders. Run once, before uploading 2.3.0.
CREATE TABLE IF NOT EXISTS reminders (
    user_id INT NOT NULL PRIMARY KEY,
    hour TINYINT UNSIGNED NOT NULL,       -- 0 to 23, in the person's own time zone
    timezone VARCHAR(64) NOT NULL,
    stop_token CHAR(32) NOT NULL UNIQUE,  -- in the email's stop link; all it can do is turn reminders off
    last_day DATE NULL,                   -- the last day dealt with, whether or not an email was needed
    sent_at DATETIME NULL,                -- when the last email went out, for the daily limit
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
