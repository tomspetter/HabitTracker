-- Remember the day each account was last used.
-- Back up the database first. Run once, before uploading 2.1.0.
-- Adds one empty column; accounts and habits are not touched.

ALTER TABLE users
    ADD COLUMN last_active DATE NULL AFTER email_verified;
