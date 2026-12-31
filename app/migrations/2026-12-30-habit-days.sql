-- Lets a habit be for some days of the week only. Run once, before uploading 2.6.0.
-- Adds one empty column. Empty means every day, so habits people have stay as they are.
ALTER TABLE habits
    ADD COLUMN schedule TEXT NULL AFTER color;
