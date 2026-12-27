-- Fix failed-login lockout: login_attempts needs one row per email.
-- Back up the database first. Run once on databases created before this date.
-- Only failed-login records are cleared; accounts and habits are not touched.

DELETE FROM login_attempts;

ALTER TABLE login_attempts
    DROP INDEX idx_email,
    ADD UNIQUE KEY unique_email (email);
