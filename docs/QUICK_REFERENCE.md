# Quick Reference

Commands and settings for running your own copy. For the full walk-through, see the [main README](../README.md#getting-started).

## Settings

| Name | Needed | What it is |
| ---- | ------ | ---------- |
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS` | Yes | The MySQL database |
| `HABIT_ENCRYPTION_KEY` | Yes | Encrypts habit names. Make one with `openssl rand -base64 32` |
| `ADMIN_EMAIL` | No | The account that can open `admin.php`, and that gets the alert when many reminders go out |

**Keep a copy of the encryption key somewhere safe, apart from your backups, and never change it.** Without it, habit names can't be read.

### Apache (`app/.htaccess`)

Start from [.htaccess.example](.htaccess.example), which also has the app's security rules.

```apache
SetEnv DB_HOST "localhost"
SetEnv DB_NAME "habittracker"
SetEnv DB_USER "db_username"
SetEnv DB_PASS "db_password"
SetEnv HABIT_ENCRYPTION_KEY "your-generated-key-here"
```

### nginx (PHP-FPM pool config)

```ini
env[DB_HOST] = localhost
env[DB_NAME] = habittracker
env[DB_USER] = db_username
env[DB_PASS] = db_password
env[HABIT_ENCRYPTION_KEY] = your-generated-key-here
```

### Your own computer (`app/config.local.php`)

Git ignores this file.

```php
<?php
putenv('DB_HOST=localhost');
putenv('DB_NAME=habittracker');
putenv('DB_USER=root');
putenv('DB_PASS=');
putenv('HABIT_ENCRYPTION_KEY=your-generated-key-here');
```

### Email (`app/email_config.php`)

Copy `app/email_config.sample.php` and fill it in. Nobody can sign up or reset a password without it.

## Database

```bash
# Create it
mysql -u root -p -e "CREATE DATABASE habittracker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p habittracker < app/schema.sql

# Check the tables
mysql -u root -p habittracker -e "SHOW TABLES;"
```

| Table | Holds |
| ----- | ----- |
| `users` | Accounts |
| `habits` | Habits, with encrypted names, chosen days and pauses |
| `habit_entries` | Ticked days |
| `kept_logins` | Devices that stay logged in |
| `reminders` | Who wants a daily email, and when |
| `unused_warnings` | Accounts that were warned before being deleted |
| `pending_registrations`, `verification_codes` | Emailed codes |
| `login_attempts` | Rate limits |

## Updating Your Copy

1. Back up the database
2. Read "Upgrading" in the [changelog](../CHANGELOG.md) for every version since yours
3. Run the new files in `app/migrations/`, in the order the changelog lists them, each one once:
   ```bash
   mysql -u root -p habittracker < app/migrations/2026-12-30-habit-days.sql
   ```
4. Upload the new files. Keep your own `app/.htaccess` and `app/email_config.php`

A new copy made from `app/schema.sql` doesn't need any migrations.

## Changing the App

Edit `app/src/app.jsx`, then:

```bash
node build.mjs           # makes app/app.js, the file browsers run
node build.mjs --check   # says whether it is up to date
```

Needs Node 18 or newer, and nothing else.

## Daily Jobs (Optional)

```
# Reminders, every 15 minutes. Needs APP_LINK in email_config.php
0,15,30,45 * * * * php /path/to/app/send-reminders.php

# Unused accounts, once a day. Does nothing until DELETE_UNUSED_ACCOUNTS is true
20 10 * * * php /path/to/app/unused-accounts.php
```

`php app/unused-accounts.php --report` shows what it would do, without emailing or deleting anything. Expired codes and rate limits clear themselves.

## Backups

```bash
# Back up
mysqldump -u root -p habittracker | gzip > backup_$(date +%Y%m%d_%H%M%S).sql.gz

# Restore
gunzip < backup_20261230_020000.sql.gz | mysql -u root -p habittracker
```

## Checks

```bash
# PHP extensions
php -r "foreach (['openssl', 'pdo_mysql', 'curl'] as \$e) echo \$e, extension_loaded(\$e) ? ': OK' : ': MISSING', PHP_EOL;"

# Database, with the settings available to the command line
php -r "require 'app/config.php'; try { getDBConnection(); echo 'Connected', PHP_EOL; } catch (Exception \$e) { echo 'Failed', PHP_EOL; }"

# Habit names should look scrambled
mysql -u root -p habittracker -e "SELECT id, LEFT(name_encrypted, 30) AS name FROM habits LIMIT 3;"
```

## If Something Goes Wrong

- **Habits don't load or save.** Check that `HABIT_ENCRYPTION_KEY` is set where the web server can see it, then restart Apache or PHP-FPM. The PHP error log says more
- **"Database connection failed".** Check that MySQL is running, and that the name, user and password are right
- **Habit names can't be read.** The encryption key isn't the one they were saved with. Put the old key back
- **No emails.** Check the Brevo key and that the sender address is verified, then look in Brevo's log
- **The app looks old after an update.** Browsers keep CSS and JS for a week. Check that the numbers after `?v=` in `app/index.html` changed
