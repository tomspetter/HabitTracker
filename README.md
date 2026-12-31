# ChainOfDots - Simple Habit Tracking

**Version: 2.10.0**

A beautiful, minimalist habit tracker with a year-at-a-glance view. Track up to 6 daily habits with color-coded circular dots inspired by GitHub's contribution graph.

## Live Demo

**Try it now at [chainofdots.com](https://chainofdots.com)** - Free to sign up and use!

Sign up for a free account and start tracking, or try the sample year on the home page first.

---

![Habit Tracker Preview](images/preview.png)

## Screenshots

**Today, at a glance** — tick a habit and the day joins the chain.

![ChainOfDots tracker](docs/screenshots/tracker.png)

**A year of chains** — for one habit, days in a row link up, and missed days stay as small dots.

![One habit across a year](docs/screenshots/year.png)

**Every habit together** — each day is a wheel with a slice for every habit you finished.

![All habits as daily wheels](docs/screenshots/wheels.png)

**Statistics** — completion, current and longest chains, over 7 days, 30 days or the whole year.

![Statistics](docs/screenshots/stats.png)

**Celebrations** — confetti when a chain reaches 7, 30, 100 or 365.

![Confetti for a chain of 100](docs/screenshots/celebration.png)

**Your days, your pace** — choose the days for each habit, and pause one when life gets busy.

![Editing habits](docs/screenshots/edit-habits.png)

## Features

### Core Tracking
- **Year-at-a-Glance View**: The last 12 months of dots on one page, newest month first
- **6 Color-Coded Habits**: Track up to 6 habits at a time, in rainbow colors (red, orange, yellow, green, blue, purple)
- **Circular Dots**: Clean, minimal circular indicators for each day (matching the "ChainOfDots" brand)
- **Chains**: Current and longest chain for each habit
- **Chosen Days**: Pick the days of the week each habit is for. Days off don't break a chain
- **Celebrations**: Confetti and a kind word when a chain reaches 7, 30, 100 or 365
- **Previous Years**: Look back at any earlier year that has a tick in it. Earlier years can't be changed, except for the last 7 days
- **Pause a Habit**: Take a habit off your screen without losing its dots or its chain, and resume it any time
- **Quick Daily Tracking**: Tick off today's habits with one tap
- **Auto-Save**: Changes save by themselves, and show up on your other devices
- **Email Reminders**: Optional, at an hour each person picks, and only when something is left to tick. Off by default
- **Add to Home Screen**: Opens like an app on a phone

### Statistics & Analytics
- **Time Period Filters**: View stats for last 7 days, 30 days, or full year
- **Completion Rates**: Percentage completion for each habit
- **Overall Summary**: Dots filled in, overall completion, and your strongest habit
- **Visual Progress Bars**: Color-coded progress indicators per habit

### Account Management
- **Email-Based Authentication**: Secure user accounts with email verification
- **Email Verification**: 6-digit verification codes sent via Brevo API
- **Keep Me Logged In**: For 30 days from the last visit, on devices you choose
- **Password Reset**: Secure password recovery with 6-digit verification codes
- **Password Management**: Change your password anytime from settings
- **Data Export**: Download your data as CSV (for spreadsheets) or JSON (complete backup, with chosen days and pauses)
- **Data Import**: Restore from CSV or JSON files
- **Account Deletion**: Permanently delete your account and all data
- **Unused Accounts**: Can be deleted after 12 months, after two warning emails. Off until you turn it on
- **Accounts Page**: Whoever runs the app can see how many people use it, without emails or habit names

### Security & Privacy
- **AES-256 Encryption**: Habit names encrypted server-side with user-specific keys
- **Email Verification**: Required email verification for new account registration
- **Password Reset Flow**: Secure 3-step password recovery with verification codes
- **Bcrypt Password Hashing**: Industry-standard password encryption (never stored in plain text)
- **CSRF Protection**: Protected against cross-site request forgery attacks
- **Rate Limiting**: Login attempt limiting to prevent brute force attacks (5 attempts, 15-min lockout)
- **Input Validation**: Length limits and sanitization on all user inputs (email, passwords, habit names)
- **Security Headers**: X-Frame-Options, CSP, HSTS, Permissions-Policy
- **Code Expiration**: Verification codes expire after 15 minutes
- **Attempt Limiting**: Maximum 5 code attempts per address per 15 minutes (requesting new codes does not reset the count)
- **Session Management**: 1-hour session timeout with automatic renewal, unless a device is kept logged in
- **Server-Side Storage**: Habits are stored on the server, not in the browser
- **Protected Files**: `.htaccess` blocks configuration, SQL and hidden files
- **Account Enumeration Prevention**: Sign-up, login and password reset don't reveal whether an account exists
- **GDPR/PIPEDA Compliant**: Cookie consent, privacy policy, data export/deletion rights

### Design
- **Linked Chains**: Days in a row join up into a chain, with the latest month first
- **Mobile Responsive**: Works on desktop and mobile devices
- **Accessible**: Works by keyboard and screen reader, in high contrast mode, and with reduced motion

## Getting Started

### Requirements

- PHP 7.4 or higher with OpenSSL and PDO MySQL extensions enabled
- MySQL 5.7+ or MariaDB 10.2+
- Web server (Apache recommended for `.htaccess` support)
- Email service account (Brevo/Sendinblue recommended - free tier available)
- cURL extension enabled in PHP

### Installation

1. Download or clone this repository
2. Place files in your web server directory
3. **Set up MySQL database**:
   ```bash
   # Create database
   mysql -u root -p -e "CREATE DATABASE habittracker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

   # Import schema
   mysql -u root -p habittracker < app/schema.sql

   # Verify tables were created
   mysql -u root -p habittracker -e "SHOW TABLES;"
   ```

4. **Generate encryption key** (for habit name encryption):
   ```bash
   openssl rand -base64 32
   # Save this key securely - you'll need it for the environment variables
   ```

5. **Configure environment variables** (database and encryption):

   **For Apache (.htaccess in project root):**
   ```apache
   SetEnv DB_HOST "localhost"
   SetEnv DB_NAME "habittracker"
   SetEnv DB_USER "root"
   SetEnv DB_PASS "your_mysql_password"
   SetEnv HABIT_ENCRYPTION_KEY "your_generated_key_from_step_4"
   ```

   **For nginx (PHP-FPM pool config):**
   ```ini
   env[DB_HOST] = localhost
   env[DB_NAME] = habittracker
   env[DB_USER] = root
   env[DB_PASS] = your_mysql_password
   env[HABIT_ENCRYPTION_KEY] = your_generated_key_from_step_4
   ```

6. **Configure Email Service** (required for registration and password reset):
   ```bash
   cd app/
   cp email_config.sample.php email_config.php
   nano email_config.php  # Edit with your Brevo API key and settings
   ```

   To get a Brevo API key:
   - Sign up at [Brevo](https://www.brevo.com) (free tier: 300 emails/day)
   - Go to **Settings** → **API Keys** → Create a new API key
   - Add your sender email and verify your domain (see DNS setup section below)

7. **Verify configuration**:
   ```bash
   # Test database connection
   php -r "require 'app/config.php'; try { getDBConnection(); echo 'Database: Connected\n'; } catch (Exception \$e) { echo 'Database: Failed\n'; }"

   # Test encryption key
   php -r "echo getenv('HABIT_ENCRYPTION_KEY') ? 'Encryption Key: OK\n' : 'Encryption Key: NOT SET\n';"
   ```

8. Start your web server (or use PHP's built-in server for testing):
   ```bash
   php -S localhost:8000
   ```
9. Open `http://localhost:8000` in your web browser (marketing site)
10. Click "Sign up free", or open the app at `http://localhost:8000/app/`
11. Create your account
12. Check your email for the 6-digit verification code
13. **Optional: email reminders.** Set `APP_LINK` in `email_config.php` to the app's address, then add this to cron:
    ```
    0,15,30,45 * * * * php /path/to/app/send-reminders.php
    ```
14. **Optional: delete unused accounts.** After 12 months unused, people get two warning emails, then their account is deleted. Say so in your privacy policy, set `DELETE_UNUSED_ACCOUNTS` to `true` in `email_config.php`, then add this to cron:
    ```
    20 10 * * * php /path/to/app/unused-accounts.php
    ```
    Add `--report` to see what it would do without emailing or deleting anything.
15. Start tracking your habits!

### Email DNS Setup (for production)

For emails to be trusted and not marked as spam, add these DNS records to your domain:

1. **SPF Record** (authorize Brevo to send on your behalf)
2. **DKIM Record** (cryptographically sign your emails)
3. **DMARC Record** (policy for handling unauthenticated emails)

Brevo provides these records in **Senders & IP** → **Domains** after you add your domain. Add them as TXT records in your DNS settings.

### Updating Your Copy

Back up the database, read "Upgrading" in [CHANGELOG.md](CHANGELOG.md) for each version since yours, and run any new files in `app/migrations/` before uploading. Keep your own `app/.htaccess` and `app/email_config.php`. See the [quick reference](docs/QUICK_REFERENCE.md#updating-your-copy).

## Deploying to a Public Server

⚠️ **Important**: Additional security steps are required for public deployment.

### Prerequisites

- Web server with PHP 7.4+ (Apache/Nginx)
- SSL/TLS certificate (HTTPS is **required**)
- Domain name
- SSH access to server

### Deployment Steps

1. **Enable HTTPS First**

   ```bash
   # Use Let's Encrypt for free SSL
   sudo certbot --apache -d yourdomain.com
   ```

2. **Upload Files**

   ```bash
   # Via Git
   git clone your-repo.git /var/www/yourdomain.com

   # Or via SFTP/SCP
   scp -r HabitTracker/ user@server:/var/www/yourdomain.com/
   ```

3. **Configure MySQL Database**

   ```bash
   # Create production database
   mysql -u root -p -e "CREATE DATABASE habittracker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

   # Import schema
   mysql -u root -p habittracker < app/schema.sql

   # Create database user (recommended)
   mysql -u root -p -e "CREATE USER 'habittracker'@'localhost' IDENTIFIED BY 'strong_password_here';"
   mysql -u root -p -e "GRANT ALL PRIVILEGES ON habittracker.* TO 'habittracker'@'localhost';"
   mysql -u root -p -e "FLUSH PRIVILEGES;"
   ```

4. **Set Environment Variables**

   Generate encryption key and configure environment:
   ```bash
   # Generate encryption key
   openssl rand -base64 32

   # Add to Apache .htaccess or virtual host config:
   SetEnv DB_HOST "localhost"
   SetEnv DB_NAME "habittracker"
   SetEnv DB_USER "habittracker"
   SetEnv DB_PASS "your_db_password"
   SetEnv HABIT_ENCRYPTION_KEY "your_generated_key"
   ```

5. **Set Proper Permissions**

   ```bash
   # Protect configuration files
   sudo chmod 600 app/email_config.php
   sudo chmod 644 app/config.php
   sudo chmod 644 app/schema.sql
   ```

6. **Configure Apache Virtual Host**

   ```apache
   <VirtualHost *:443>
       ServerName yourdomain.com
       DocumentRoot /var/www/yourdomain.com

       SSLEngine on
       SSLCertificateFile /path/to/cert.pem
       SSLCertificateKeyFile /path/to/key.pem

       <Directory /var/www/yourdomain.com>
           AllowOverride All
           Require all granted
       </Directory>

       # Security headers
       Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
       Header always set X-Content-Type-Options "nosniff"
       Header always set X-Frame-Options "DENY"
   </VirtualHost>

   # Redirect HTTP to HTTPS
   <VirtualHost *:80>
       ServerName yourdomain.com
       Redirect permanent / https://yourdomain.com/
   </VirtualHost>
   ```

7. **Update PHP Configuration**

   ```bash
   # Edit php.ini for production
   sudo nano /etc/php/8.x/apache2/php.ini
   ```

   Set these values:

   ```ini
   expose_php = Off
   display_errors = Off
   log_errors = On
   session.cookie_secure = On
   session.cookie_httponly = On
   ```

8. **Test the Deployment**

   - Visit `https://yourdomain.com`
   - Verify HTTPS is working (green padlock)
   - Test registration and login
   - Check that data saves properly

9. **Set Up Backups**
   ```bash
   # Cron job to backup MySQL database daily
   0 2 * * * mysqldump -u habittracker -p'your_password' habittracker | gzip > /backups/habittracker-$(date +\%Y\%m\%d).sql.gz
   ```

### Security Checklist for Production

- [ ] HTTPS enabled and enforced
- [ ] MySQL database created with proper user privileges
- [ ] Encryption key set in environment variables (never in code)
- [ ] Database credentials set in environment variables
- [ ] PHP `display_errors` is Off
- [ ] PHP `expose_php` is Off
- [ ] `.htaccess` files are in place
- [ ] Regular database backups configured
- [ ] Firewall configured (only 80/443 open)
- [ ] Keep PHP, MySQL, and server software updated
- [ ] Monitor server logs regularly

### Recommended: Additional Hardening

For extra security on public servers:

1. **Rate Limiting at Server Level**

   ```apache
   # Add to .htaccess
   <IfModule mod_ratelimit.c>
       SetOutputFilter RATE_LIMIT
       SetEnv rate-limit 400
   </IfModule>
   ```

2. **Fail2Ban Configuration**

   ```bash
   sudo apt install fail2ban
   # Configure to ban IPs after failed login attempts
   ```

3. **Encryption Key Rotation** (Advanced)
   - Implement encryption key rotation for long-term deployments
   - Requires re-encrypting all habit names with new key

See [docs/SECURITY.md](docs/SECURITY.md) for complete security documentation.

## Usage

### Habit Tracking
- **Tick today**: Tap a habit's circle. Tap again to undo
- **Tick another day**: Pick it in the year of dots. It opens at the top, ready to change. Earlier years are for looking only, except the last 7 days
- **Add a habit**: "Add a habit", up to 6 at a time
- **Change a habit**: "Edit habits" is where you rename, recolor, reorder, pause or delete, and choose the days of the week
- **See one habit's chains**: Pick its name above the year of dots
- **See an earlier year**: Pick it above the year of dots. The buttons appear once you have ticks from before the last 12 months

### Navigation
- **Tracker**: Main habit tracking page (default view)
- **Statistics**: View analytics and insights for your habits
- **Settings**: Reminders, staying logged in, password, backups, and deleting your account
- **Log out**: At the top of every page

### Data Management
- **Export as CSV**: Download readable spreadsheet format (open in Excel/Google Sheets)
- **Export as JSON**: Download complete backup in JSON format
- **Restore**: From a CSV or JSON file you downloaded. It replaces the habits you have, and shows what's in the file first
- **Delete Account**: Permanently remove your account and all associated data

## Security & Privacy Features

✅ **Implemented Security Measures:**

### Data Encryption
- **AES-256-CBC encryption** for habit names (server-side)
- **User-specific encryption keys** derived from master key + user ID
- **Unique IVs** (Initialization Vectors) for each encrypted value
- **Environment variable** storage for master encryption key (never in code)
- Even if database is breached, habit names remain encrypted and unreadable

### Authentication & Passwords
- Email verification required for new accounts (6-digit codes)
- Secure password reset flow with verification codes
- **Bcrypt password hashing** - passwords never stored in plain text
- Server-side session management
- Session timeout (1 hour), with an optional "Keep me logged in" for 30 days
- Password length validation (8-72 characters)

### Attack Prevention
- CSRF token protection on all state-changing requests, plus SameSite=Strict cookies
- Login rate limiting (5 attempts, 15-minute lockout)
- Verification code rate limiting (60-second resend cooldown)
- Code expiration (15 minutes for verification, 15 minutes for reset tokens)
- Code reuse prevention (marked as used after verification)
- Maximum 5 code attempts per address per 15 minutes (new codes do not reset it)
- Email enumeration prevention (password reset doesn't reveal if user exists)
- Input validation (email length, habit name length, color values, payload size limits)
- SQL injection protection (prepared statements throughout)
- CSV / formula injection protection (habit names starting with `=` `+` `-` `@` are escaped in exports)
- API restricted to GET, POST and HEAD; a `security.txt` points reporters to the contact page

### Security Headers
- **X-Frame-Options**: Prevents clickjacking attacks
- **X-XSS-Protection**: Set to `0` — this deprecated filter is turned off in favour of CSP
- **X-Content-Type-Options**: Prevents MIME sniffing
- **Referrer-Policy**: Controls referrer information leakage
- **Content-Security-Policy**: Restricts resource loading to trusted sources
- **Permissions-Policy**: Disables unnecessary browser features (geolocation, camera, etc.)
- **Strict-Transport-Security**: HTTPS enforcement (when SSL enabled)

### Data Protection
- Directory browsing disabled
- Sensitive file access blocked (.env, .git, .log, .sql, .md files)
- Habits are stored on the server only
- Request payload size limits (1MB max)
- Habit limits (6 habits at a time, and 50,000 ticked days per account, about 22 years of six daily habits. Older ticks are never deleted to make room)

### GDPR/PIPEDA Compliance
- **Cookie Consent Banner**: Opt-in/opt-out for analytics cookies
- **Privacy Policy**: Comprehensive disclosure of data collection and encryption
- **Terms of Service**: Legal terms for service usage
- **Data Export**: Download all your data in CSV or JSON format
- **Data Deletion**: Complete account and data removal (immediate from database, 14-day backup retention)
- **User Rights**: Access, portability, erasure as required by GDPR
- **Email Privacy**: Privacy policy links in all transactional emails
- **Data Breach Response Plan**: 72-hour notification procedures (GDPR requirement)

See [docs/SECURITY.md](docs/SECURITY.md) for full security details and [privacy.html](privacy.html) for privacy policy.

## What's Next

See [CHANGELOG.md](CHANGELOG.md) for everything that has been added. Ideas for later, with no dates:

- **Dark theme**
- **Two-factor authentication**, optional
- **Encryption key rotation**, with habit names encrypted again

## Technology Stack

### Frontend

- React 18, served by the app itself. No npm packages
- The app is written in `app/src/app.jsx`. After changing it, run `node build.mjs` (Node 18+) to make `app/app.js`, the file browsers run
- Plain CSS (`site.css` for the website, `app/tracker.css` for the app)

### Backend

- PHP 7.4+ with OpenSSL and PDO MySQL extensions (runs on 7.4 through 8.4)
- MySQL 5.7+ database with AES-256-CBC encryption
- Session-based authentication
- Two optional cron jobs, for reminders and unused accounts
- Server-side habit name encryption

## File Structure

```
ChainOfDots/
├── .htaccess           # Root security headers (X-Frame-Options, CSP, etc.)
├── index.html          # Marketing landing page
├── about.html          # About page
├── contact.html        # Contact page
├── privacy.html        # Privacy Policy (GDPR/PIPEDA compliance)
├── terms.html          # Terms of Service
├── site.css            # Website styles
├── site.js             # Points app links at /app/ on local and self-hosted copies
├── app-init.js         # Cookie consent banner (keep in sync with app/app-init.js)
├── app/                # Main application
│   ├── .htaccess       # Environment variables (DB credentials, encryption key) - NOT IN GIT
│   ├── index.html      # The page that loads the app
│   ├── src/app.jsx     # Habit tracker (React). Edit this one
│   ├── app.js          # Made from src/app.jsx by build.mjs
│   ├── vendor/         # React and PapaParse
│   ├── tracker.css     # App styles
│   ├── app-init.js     # Copy of the cookie consent banner
│   ├── install.js      # Lets the app offer its own "Add to home screen" button
│   ├── manifest.webmanifest  # Name and icons for the home screen
│   ├── reminders.php   # The "turn off reminders" link in reminder emails
│   ├── send-reminders.php  # Sends the reminders, run by cron
│   ├── unused-accounts.php # Warns about unused accounts, then deletes them, run by cron
│   ├── cron.php        # Settings the cron jobs share
│   ├── migrations/     # Database changes, for updating an older copy
│   ├── admin.css       # Accounts page styles
│   ├── admin.php       # Account counts for whoever runs the app (set ADMIN_EMAIL)
│   ├── config.php      # Configuration, encryption, and database functions
│   ├── security.php    # Sessions, rate limits and input checks
│   ├── schema.sql      # MySQL database schema
│   ├── verification_helpers.php  # Email verification helpers
│   ├── email_service.php         # Email sending service
│   ├── email_config.php          # Email API configuration (NOT IN GIT)
│   ├── email_config.sample.php   # Email configuration template
│   └── api/
│       ├── .htaccess   # API security headers
│       ├── auth.php    # Authentication endpoints (MySQL)
│       ├── account.php # Account management endpoints (MySQL)
│       └── data.php    # Data storage/export/import endpoints (MySQL)
├── images/
│   ├── logo-dark.svg   # ChainOfDots logo, for light backgrounds
│   ├── logo.svg        # ChainOfDots logo, for dark backgrounds
│   └── preview.png     # Image for social sharing
├── docs/               # Documentation
│   ├── README.md       # Documentation index
│   ├── SECURITY.md     # Security documentation
│   ├── COOKIE-CONSENT.md  # Cookie consent implementation guide
│   ├── QUICK_REFERENCE.md  # Settings, commands and fixes
│   ├── screenshots/    # Pictures in this README
│   ├── .env.example    # Environment variables template
│   └── .htaccess.example   # Apache environment config example
├── build.mjs           # Makes app/app.js from app/src/app.jsx
├── deploy.sh           # Uploads the live site (rsync over SSH)
├── CHANGELOG.md        # What changed in each version
├── CLAUDE.md           # Notes for working on the code with Claude Code
├── README.md           # This file
└── .gitignore          # Excludes sensitive files (app/.htaccess, email_config.php, etc.)
```

## License

**Code:** MIT License - Free to use, modify, and distribute.

**Logo/Branding:** © Tom Spetter - Please use your own branding when forking or deploying your own instance.

## Contributing

This is a personal project. Feel free to fork and modify for your own needs!

## Security Note

✅ **This version implements proper security practices** including password hashing, CSRF protection, and rate limiting. It is suitable for personal use on a local server or trusted hosting environment.

⚠️ **For production deployment**: Always use HTTPS and ensure proper server configuration. See [docs/SECURITY.md](docs/SECURITY.md) for deployment recommendations.
