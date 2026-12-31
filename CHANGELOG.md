# Changelog

All notable changes to ChainOfDots will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- The home page, About page and Privacy Policy match how the app works now
- The README and other documentation are up to date, the quick reference is rewritten, and there are pictures of the celebrations and of editing habits

## [2.10.0] - 2026-12-30

### Added
- A celebration when a chain reaches 7, 30, 100 or 365: confetti fountains out of the circle, with much more for 100 and a whole screen of it for 365, and a few words stay until the end of the day. There's no confetti for people who ask their device for less motion

### Fixed
- Very rarely, the app could stay on "Loading your habits…" if the server answered before the page was ready for it

## [2.9.0] - 2026-12-30

### Changed
- Earlier years can be looked at but not changed. The last 7 days always can, so December 31 can still be ticked in early January
- An account holds 50,000 ticked days instead of 25,000, about 22 years of six daily habits
- On phones, the years are one row to swipe

### Fixed
- Reaching that limit now says so, and other changes still save. Before, the app said to check your connection

## [2.8.0] - 2026-12-30

### Added
- Buttons above the year of dots show earlier years, for anyone with ticks from before the last 12 months. Those days can be opened and corrected like any other

## [2.7.0] - 2026-12-30

### Added
- Pause a habit in Edit habits. It leaves the main screen but keeps its dots and its chain, paused time is left out of statistics, and it doesn't count towards the six habits. Resume it any time

## [2.6.0] - 2026-12-30

### Added
- Pick the days of the week each habit is for. Days off don't break a chain, ticking one anyway counts as a bonus, statistics only count the chosen days, and reminders stay quiet when nothing is due. New days apply from today, so earlier chains stay as they were
- JSON backups include the chosen days

### Upgrading
- Run `app/migrations/2026-12-30-habit-days.sql` before uploading

## [2.5.0] - 2026-12-30

### Changed
- The app opens much faster: about 1.2 seconds instead of 5.6 the first time on a simulated slow phone. Its code is now translated before upload instead of in the browser on every visit
- React and PapaParse are served by the app itself, so opening it no longer contacts unpkg.com or cdnjs.cloudflare.com

### Security
- The app page no longer allows inline scripts, or scripts from any other site except Umami

### Upgrading
- The app's code moved from `app/index.html` to `app/src/app.jsx`. If you change it, run `node build.mjs`

## [2.4.0] - 2026-12-30

### Added
- Accounts not used for 12 months can be deleted, after one email 30 days before and another 7 days before. Logging in cancels it. Off until turned on, and `php app/unused-accounts.php --report` shows what it would do

### Upgrading
- Run `app/migrations/2026-12-30-unused-accounts.sql` before uploading
- To turn it on, set `DELETE_UNUSED_ACCOUNTS` and `LETTERS_FROM` in `email_config.php`, and run `app/unused-accounts.php` once a day with cron

## [2.3.1] - 2026-12-30

### Added
- The accounts page shows how many people have reminders on, and how many went out in the last 24 hours
- When 100 reminders go out in a day, `ADMIN_EMAIL` gets an email about it, at most once every 30 days

## [2.3.0] - 2026-12-30

### Added
- Daily email reminders, off until someone turns them on in Settings or after their first tick. They come at an hour the person picks, only when something is left to tick, never name habits, and pause after two weeks without a visit
- Every reminder has a link that turns them off without logging in

### Upgrading
- Run `app/migrations/2026-12-30-reminders.sql` before uploading
- Add `APP_LINK`, the address of the app itself, to `email_config.php`
- Run `app/send-reminders.php` every 15 minutes with cron

## [2.2.0] - 2026-12-30

### Added
- "Keep me logged in", for 30 days from the last visit. It is ticked by default and can be turned off at log in or in Settings. Run `app/migrations/2026-12-30-kept-logins.sql` before uploading
- The app can be added to a phone's home screen
- New people can type or pick their first habit right on the first screen

### Changed
- The tracker says to tap the circle until the first tick, and says what to do next after it
- Empty circles show a faint tick, and "Add a habit" no longer stands out more than the circles

## [2.1.0] - 2026-12-30

### Added
- `admin.php` shows whoever runs the app how many accounts there are and when each was last used. It has no emails, habit names or ways to change anything. Set `ADMIN_EMAIL` to use it
- The day each account was last used is now stored. Run `app/migrations/2026-12-30-last-active.sql` before uploading

## [2.0.1] - 2026-12-30

### Fixed
- One device could erase another's ticks, habits or edits. The app now sends only what changed, instead of its whole copy
- Saves from different accounts could block each other and fail

### Changed
- Returning to an open tab, or coming back online, loads changes made on other devices
- Pages still open from 2.0.0 can't save until they are refreshed

## [2.0.0] - 2026-12-27

### Changed
- **New design** for the whole app and website, with days in a row linked into chains
- The year view shows the latest month first, and habit names stay in reach while scrolling
- Habits can be added, renamed, reordered, recolored and deleted
- Restoring from a file shows what is in it and asks before replacing anything
- Tailwind CSS is no longer used

### Security
- Habit names that start with =, +, - or @ are escaped in CSV exports, so they can't run as spreadsheet formulas
- HSTS tells browsers to stick to HTTPS; the deprecated X-XSS-Protection header is turned off
- The API only answers GET, POST and HEAD
- Added a security.txt for reporting problems
- Pinned the bcrypt cost so a PHP upgrade can't change password hashing or create a login-timing tell; old hashes migrate on login

### Search and sharing
- New favicon, a page for broken links, and shorter titles and descriptions
- `http://` and `www.` addresses redirect to the main secure address
- Shared links to the app show a preview, and the preview image matches the new design
- The home page describes the app to search engines, and the sitemap lists only the website

### Accessibility
- Keyboard and screen reader users keep their place when screens change, dialogs close, or habits are moved
- Missed days are small dots and empty circles have an outline, so nothing relies on color alone
- Windows high contrast mode works, and the cookie banner comes first in keyboard order

### Security
- Verification and reset codes allow 5 tries in 15 minutes. Before, there was no limit
- Reset emails only go to the address on the account
- Changing or resetting a password logs out every other device
- Sessions get a new ID at log in, and the 1-hour timeout is checked on every request
- Limits on how many code emails can be requested
- Sign-up no longer reveals whether an email has an account
- Outside scripts are pinned to exact versions
- The app stops if `HABIT_ENCRYPTION_KEY` is missing, instead of using a default
- Saving and importing check names, colors and dates, and allow 25,000 ticked days instead of 5,000

### Fixed
- Analytics loaded before anyone accepted it. It is now opt-in, and the banner also appears in the app
- Restoring a backup that contained ticked days always failed
- Failed logins now lock an account for 15 minutes after 5 attempts (run `app/migrations/2026-12-27-login-attempts-unique-email.sql`)
- A failed load could be followed by a save that replaced someone's habits with blank ones
- "Last 7 days" counted 8 days, and "Last 30 days" counted 31
- Privacy and Terms links in the app led to a missing page

## [1.1.1] - 2025-01-11

### Added - SEO Optimization
- **Comprehensive Meta Tags** - All marketing pages optimized for search engines and social sharing
  - Title tags highlighting "free forever", "privacy-focused", and "no ads"
  - Meta descriptions emphasizing competitive advantages
  - Open Graph tags for Facebook sharing
  - Twitter Card tags for Twitter sharing
  - Canonical URLs for each page
  - Author and theme-color metadata
- **sitemap.xml** - XML sitemap for search engine crawling
  - All 6 pages listed with proper priority weighting
  - Change frequency indicators
  - Last modified dates
- **robots.txt** - Search engine crawling directives
  - Allow all search engines to crawl public pages
  - Sitemap reference
  - Disallow rules for sensitive API and data directories

### Changed
- **Marketing Page SEO** - Updated all marketing pages with SEO-optimized content
  - `index.html` - Focus on year calendar view, free forever, privacy
  - `about.html` - Emphasizes open source, AES-256 encryption, MIT license
  - `contact.html` - Support and community focus
  - `privacy.html` - GDPR/PIPEDA compliance highlighted
  - `terms.html` - Free forever, data ownership emphasized

## [1.1.0] - 2025-01-11

### Added - GDPR/PIPEDA Compliance
- **Cookie Consent Banner** - GDPR-compliant opt-in/opt-out for analytics cookies
  - Non-intrusive dark theme design matching site aesthetics
  - Renamed to `app-init.js` to bypass ad blockers
  - Granular control: Accept all, essential only, or customize
  - localStorage tracking for user preferences
- **Privacy Policy Page** (`privacy.html`)
  - Comprehensive disclosure of data collection and encryption practices
  - First-person language ("I" vs "we") for authentic sole proprietorship voice
  - Details on AES-256-CBC encryption and bcrypt password hashing
  - Third-party service disclosure (Brevo, Umami)
  - User rights: access, portability, erasure (GDPR Articles 15-20)
  - Data retention policy: immediate deletion, 14-day backup retention
  - Contact information and supervisory authorities (Canada & EU)
- **Terms of Service Page** (`terms.html`)
  - Legal terms for service usage
  - MIT License for code, copyright for branding
  - Acceptable use policy and account termination conditions
- **Privacy Policy Links in Emails**
  - Added to HTML and plain text versions of verification emails
  - Added to password reset emails
  - Footer format: "Privacy Policy: https://chainofdots.com/privacy.html"
- **Data Breach Response Plan**
  - 72-hour GDPR notification procedures documented
  - Contact information for Canadian and EU authorities
  - User notification templates
  - Incident log templates
  - Stored privately (not in public repository)

### Added - Security Enhancements
- **Comprehensive Security Headers** (root `.htaccess`)
  - X-Frame-Options: DENY (clickjacking protection)
  - X-XSS-Protection: 1; mode=block
  - X-Content-Type-Options: nosniff (MIME sniffing protection)
  - Referrer-Policy: strict-origin-when-cross-origin
  - Content-Security-Policy: Restricts resource loading to trusted sources
  - Permissions-Policy: Disables geolocation, camera, microphone, payment APIs
  - Strict-Transport-Security (HSTS) - commented out until SSL enabled
  - Directory browsing disabled
  - Sensitive file blocking (.env, .git, .log, .sql, .md files)
- **Input Validation & Sanitization**
  - Email validation: format + length checks (max 255 characters)
  - Password validation: 8-72 characters (prevents bcrypt DoS)
  - Habit name validation: max 500 characters before encryption
  - Color validation: max 20 characters, prevents injection
  - Payload size limits: 1MB maximum request size
  - Habit count limits: max 10 habits per user
  - Entry count limits: max 5,000 habit entries per save operation
- **Verification Code Security**
  - Code reuse prevention: marked as used after validation
  - Already had: 15-minute expiration, 5 max attempts, 60-second resend cooldown

### Added - Documentation & Organization
- **docs/ Folder** - Centralized documentation directory
  - `docs/README.md` - Documentation index with quick links
  - `docs/SECURITY.md` - Comprehensive security documentation (moved from root)
  - `docs/COOKIE-CONSENT.md` - Cookie consent implementation guide (moved & renamed)
  - `docs/QUICK_REFERENCE.md` - Quick setup guide (moved from app/)
  - `docs/.env.example` - Environment variables template (moved from app/)
  - `docs/.htaccess.example` - Apache config example (moved & renamed from app/)
- **CHANGELOG.md** - This file
- **Version Constant** - `APP_VERSION` in `config.php` for centralized version management

### Changed
- **File Organization** - Moved all documentation to `docs/` folder for cleaner root directory
- **Updated README.md** - All documentation links now point to `docs/` folder
- **Updated File Structure Diagram** - Reflects new `docs/` folder organization

### Security
- All new features follow security best practices
- No breaking changes to existing security implementations
- Enhanced defense-in-depth with multiple layers of protection

---

## [1.0.0] - 2024-10-24

### Added
- **Email-Based Authentication System**
  - Email verification with 6-digit codes (via Brevo API)
  - Secure password reset flow with verification codes
  - Email enumeration prevention
  - Rate limiting and code expiration
- **User Account Management**
  - Server-side authentication with bcrypt password hashing
  - CSRF protection on all state-changing requests
  - Login rate limiting (5 attempts, 15-min lockout)
  - Session management with 1-hour timeout
- **Habit Tracking**
  - Year-at-a-glance calendar (365 days with circular dots)
  - 6 color-coded habits (rainbow palette)
  - Streak tracking (current streak + best streak)
  - Auto-save functionality
- **Statistics & Analytics Page**
  - Time period filters (7 days, 30 days, year)
  - Completion percentages and rates
  - Overall dashboard with best performing habit
  - Color-coded progress bars
- **Account Settings Page**
  - Change password
  - Export data (CSV and JSON formats)
  - Import data (auto-detect CSV/JSON)
  - Delete account with confirmation
- **Marketing Site**
  - Professional landing page with feature highlights
  - About, Contact, and documentation pages
  - ChainOfDots branding and logo
- **Design & UX**
  - Responsive navigation (desktop + mobile hamburger menu)
  - Mobile responsive design
  - GitHub-inspired dark theme
  - Accessible UI with ARIA labels
- **Security Features**
  - AES-256-CBC encryption for habit names (server-side)
  - User-specific encryption keys
  - MySQL database with proper security
  - Protected data directory
  - Session security (httponly, samesite)

### Security
- bcrypt password hashing
- CSRF protection
- Rate limiting
- Email verification required
- Encrypted habit names
- Secure session management

---

## Version Numbering

ChainOfDots follows [Semantic Versioning](https://semver.org/):

- **MAJOR** version (x.0.0) - Incompatible API changes
- **MINOR** version (1.x.0) - New features, backward compatible
- **PATCH** version (1.1.x) - Bug fixes, backward compatible

[1.1.1]: https://github.com/tomspetter/ChainOfDots/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/tomspetter/ChainOfDots/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/tomspetter/ChainOfDots/releases/tag/v1.0.0
