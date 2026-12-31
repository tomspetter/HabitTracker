# Security Policy

This describes ChainOfDots 2.10.0, as it runs at [app.chainofdots.com](https://app.chainofdots.com/) and in this repository. If you host your own copy, see [Hosting it yourself](#hosting-it-yourself): some protections depend on how your server is set up.

## Reporting a Vulnerability

Please report security problems privately, not in a public GitHub issue. Email info@chainofdots.com, or use the options on the [contact page](https://chainofdots.com/contact.html). The site also has a [security.txt](https://chainofdots.com/.well-known/security.txt).

Please include:
- What the problem is and what someone could do with it
- Steps to reproduce it
- A suggested fix, if you have one

This is a personal project. I aim to reply within 7 days, and fixes are best effort, with anything that affects personal data first.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 2.10.x  | Yes |
| 2.0.x to 2.9.x | Please upgrade |
| 1.x     | No. Please upgrade: 2.0.0 fixes security problems in these versions |
| Before 1.0 | No. Do not use |

See [Upgrading from an older version](#upgrading-from-an-older-version) and the [changelog](../CHANGELOG.md).

## What Is Protected in a Database Breach

| Data | Stored as |
| ---- | --------- |
| Habit names | Encrypted (AES-256-CBC) |
| Passwords | Hashed (bcrypt) |
| Emails and IP addresses used for rate limits | Hashed (HMAC-SHA256) |
| Account email addresses | Plain text, needed for log in and email |
| Dates, colors, chosen days of the week, pauses and habit order | Plain text |
| Sign-up date, and the day the account was last used | Plain text |
| Devices kept logged in | Hashed (SHA-256) |
| Reminder hour and time zone, for people who turned reminders on | Plain text |
| When an unused account was warned, and the day it will be deleted | Plain text |
| Verification codes and reset tokens | Plain text, valid for 15 minutes and usable once |

### Habit name encryption
- Each user has their own key, derived from the master key and their user ID with HMAC-SHA256
- Every value gets its own random IV
- The master key comes from the `HABIT_ENCRYPTION_KEY` environment variable. If it is missing, loading and saving habits stops with an error instead of using a default
- Encryption happens on the server, so this is not end-to-end encryption. Anyone with both the database and the master key can read habit names

## Accounts and Sessions

### Passwords
- 8 to 72 characters, because bcrypt ignores anything after 72 bytes
- Hashed with bcrypt at a pinned cost (`BCRYPT_COST`), so a PHP upgrade can't change it. Hashes at another cost are updated at the next log in
- Changing the password or deleting the account requires the current password

### Sessions
- The session cookie is HttpOnly, SameSite=Strict, and Secure over HTTPS
- Sessions end after 1 hour of inactivity, checked on every request, unless the device is kept logged in
- The session ID changes at log in and after a password change, and IDs the server didn't create are refused
- Changing or resetting a password logs out every other device
- Requests that change data or an account need a CSRF token

### Keep me logged in
- A box at log in and sign-up, ticked by default, that can also be changed in Settings. It lasts 30 days from the last visit
- The browser gets a random 256-bit token in an HttpOnly, SameSite=Strict cookie, Secure over HTTPS. The database only holds its SHA-256 hash, so a leaked database can't be used to log in
- Logging out forgets the device. Changing the password forgets every other device, and resetting it forgets all of them
- The trade-off: anyone who can use an unlocked device can open the app. Changing the password, deleting the account and opening the admin page still need the password

### Email reminders
- Off until someone turns them on. The emails never mention habits
- The link that turns them off works without logging in. Its random 128-bit token can't do anything else, and opening it changes nothing until the button is pressed, because mail scanners open links too
- `send-reminders.php` only runs from the command line. It sends at most 200 emails a day, so sign-up and password codes still get through
- Pressing "Unsubscribe" in a mail app makes Brevo block every email from the app. The job turns that person's reminders off, then lifts the block so they can still reset their password

### Unused accounts
- An account not used for 12 months is deleted after two emails, 30 and 7 days before. Logging in cancels it
- An account is only deleted if both emails were sent, the last at least 7 days ago, and nobody has logged in since the first. This is checked again in the same step that deletes it
- `unused-accounts.php` only runs from the command line, and only once `DELETE_UNUSED_ACCOUNTS` is turned on. It never deletes the account in `ADMIN_EMAIL`, and handles at most 50 emails and 50 deletions a day

### Email verification and password reset
- New accounts must confirm their email with a 6-digit code
- Resetting a password takes an emailed code, then a one-time token to set the new password
- Codes and tokens expire after 15 minutes and work once
- Reset emails only go to the address on the account, not the one that was typed

### The admin page
- `admin.php` only opens for the account named in `ADMIN_EMAIL`, which is set on the server. For everyone else it answers "Page not found"
- It asks for the password every time, with the same limit on tries as changing a password
- It shows counts, sign-up dates and last-used dates. It never fetches emails or habit names, and can't change anything

### Hiding who has an account
- Sign-up and password reset give the same answer whether or not an account exists
- Log in gives the same error for a wrong password and an unknown email, and checks a password either way so both take the same time
- Reset requests are answered before the account is looked up

## Rate Limits

| Action | Limit |
| ------ | ----- |
| Log in, per email | 5 tries, then a 15-minute wait |
| Log in, per IP address | 100 tries in 15 minutes |
| Current password, when changing it or deleting the account | 5 tries, then a 15-minute wait |
| Verification codes and reset tokens, per email | 5 tries of each kind, then a 15-minute wait. A new code doesn't reset this |
| Resending a code | Once a minute |
| Emails requested, per address | 5 in 15 minutes, and 10 a day |
| Emails requested, per IP address | 20 in 15 minutes |

## Input and Output

- All database queries that include user input use prepared statements
- Requests over 1 MB are refused
- Saving and importing have the same limits: up to 30 habits with paused ones (the app itself stops at 6 active ones), names up to 500 bytes, up to 50,000 ticked days, and only real dates and valid colors
- Each save can only change habits that belong to the logged-in account
- Habit names starting with `=`, `+`, `-` or `@` are escaped in CSV exports, so they can't run as spreadsheet formulas
- The API only answers GET, POST and HEAD
- Error details go to the server log, not to the browser
- React and PapaParse are fixed versions served by the app itself. Babel, which translates the app's code before upload, is a fixed version checked against its hash

## Security Headers

The website and the app are served from separate addresses, and don't send exactly the same headers.

| Header | Website | App page | API |
| ------ | ------- | -------- | --- |
| `Strict-Transport-Security: max-age=31536000` | Yes | Yes | Yes |
| `X-Frame-Options: DENY` | Yes | Yes | Yes |
| `X-Content-Type-Options: nosniff` | Yes | Yes | Yes |
| `Referrer-Policy: strict-origin-when-cross-origin` | Yes | Yes | Yes |
| `Permissions-Policy` | Yes | Yes | Yes |
| `Content-Security-Policy` | Yes | Yes, in the page | Yes |
| `X-XSS-Protection: 0` | Yes | No | Yes |

- The app sets its Content-Security-Policy with a `<meta>` tag in `app/index.html`, so it works on any server. It only allows script files from the app itself and Umami, and no inline scripts. Header scanners don't see it and may report it as missing
- `X-XSS-Protection` is `0` on purpose: the old browser filter is deprecated and can cause problems of its own
- HTTP requests are redirected to HTTPS
- Directory listings are off, and dotfiles, configuration, `.sql`, `.log` and `.md` files are blocked

## Known Limitations

- The Content-Security-Policy on the website allows inline scripts, which makes it weaker against script injection. The app page doesn't
- There is no two-factor authentication
- There is no list of active sessions or log in history. Changing the password logs out other devices
- Encrypted habit names have no separate integrity check, because AES-CBC doesn't include one
- Exported files are not encrypted. Keep them somewhere safe

## Hosting It Yourself

On your own computer, plain HTTP on localhost is fine. Before putting it on a public server:

1. **Use HTTPS.** The session cookie is only marked Secure over HTTPS.
2. **Set up `app/.htaccess`** from [.htaccess.example](.htaccess.example). It holds the encryption key and the app's security rules. The main `.htaccess` doesn't apply if the app has its own subdomain.
3. **On nginx, recreate the rules.** nginx ignores `.htaccess` files, so the headers, HTTPS redirect, method limits and blocked files all need to go in your server config.
4. **Create a master key** with `openssl rand -base64 32`. Keep a copy in a password manager, apart from database backups. If it is lost, habit names can't be recovered.
5. **Use a separate MySQL user** with access to this database only.
6. **Set up email.** Copy `app/email_config.sample.php` to `app/email_config.php`, add a Brevo API key, and set up SPF, DKIM and DMARC for your domain. Without email, nobody can sign up or reset a password.
7. **Protect files with secrets.** `app/email_config.php` and `app/.htaccess` should be readable only by you and the web server. Both are ignored by git.
8. **Set PHP for production:**
   ```ini
   display_errors = Off
   log_errors = On
   expose_php = Off
   session.cookie_secure = On
   ```
9. **Back up the database**, store copies off the server, and test restoring one.
10. **Keep PHP, MySQL and the server updated**, and only open the ports you need.

Then check the headers with [securityheaders.com](https://securityheaders.com), and confirm that `config.php` in the app folder can't be opened in a browser.

If the app is behind a proxy or CDN, make sure PHP sees the visitor's real IP address. Otherwise everyone shares the same per-IP limits.

### Upgrading from an older version

- Back up the database, then run the files in `app/migrations/` that are newer than your version. "Upgrading" in the [changelog](../CHANGELOG.md) says which. None of them change existing habits or ticks
- From 1.x, that includes `2026-12-27-login-attempts-unique-email.sql`. Failed-login lockouts need it
- Make sure `HABIT_ENCRYPTION_KEY` is set. Keep the same key, or existing habit names can't be read

## GDPR & PIPEDA Compliance

This covers the official ChainOfDots site. If you host your own copy, you are responsible for its privacy compliance and need your own privacy policy.

- **Policies**: [Privacy Policy](https://chainofdots.com/privacy.html) and [Terms of Service](https://chainofdots.com/terms.html)
- **Access and correction**: people can see and edit their habits in the app
- **Portability**: export as CSV or JSON
- **Erasure**: deleting an account removes it from the database immediately, and from backups within 14 days
- **Analytics**: Umami loads only after someone accepts it in the cookie banner. See [COOKIE-CONSENT.md](COOKIE-CONSENT.md)
- **Browser storage**: localStorage holds the cookie banner choices (`chainofdots_cookie_consent` and `chainofdots_analytics_consent`), not habit data
- **Email**: Brevo receives the email address and the message, including any code. It never receives habits or passwords
- **Hosting**: data is stored in Canada
- **Breach response**: a plan with 72-hour notification steps is kept privately, outside this repository

Privacy questions: info@chainofdots.com

## Disclaimer

This software is provided "as is" under the [MIT License](../LICENSE). Use at your own risk.
