# ChainOfDots

A habit tracker: PHP and MySQL behind a React app, plus a small static website. The website is
served from the main folder (chainofdots.com) and the app from `app/` (app.chainofdots.com).
See [README.md](README.md) for features and setup, and [docs/SECURITY.md](docs/SECURITY.md)
for how data is protected.

## Working on it

- Edit the app in `app/src/app.jsx`, never in `app/app.js`. Then run `node build.mjs`, which
  makes `app.js` and updates its number in `app/index.html`. Commit all three
- There is no npm install, framework CLI or test suite in this repository
- PHP has to run on 7.4 as well as 8.x: no `match`, enums, named arguments, nullsafe `?->`
  or `str_contains`
- Local settings go in `app/config.local.php`, which git ignores
- Commit straight to `main`. No pull requests
- Commit, push and deploy only when asked

## Things that are easy to break

- **Browser caches.** CSS and JS are kept for a week. When `app/tracker.css` changes, raise
  `tracker.css?v=` in `app/index.html`, `app/admin.php` and `app/reminders.php`. The same goes
  for `admin.css`, `install.js` and `app-init.js` wherever they are loaded
- **No inline scripts in the app.** The Content-Security-Policy in `app/index.html` blocks them
- **`app-init.js` exists twice**, in the main folder and in `app/`. Keep them identical, and
  never remove the cookie consent block. See [docs/COOKIE-CONSENT.md](docs/COOKIE-CONSENT.md)
- **Which days count is written twice:** `isDue`, `isPaused` and `withDays` in `app.jsx`, and
  `isDueOn`, `isPaused` and `withDays` in `app/security.php`. Change both together
- **Saving sends only what changed**, never the whole copy, so one device can't erase another's
  ticks. Keep it that way
- **`HABIT_ENCRYPTION_KEY` must never change** on a server with data, or habit names can't be read
- **Never delete ticks to make room**, and never put habit names in emails or logs

## Rules people rely on

- Six habits at a time, 30 with paused ones, and 50,000 ticked days per account
- Days off and pauses don't break a chain. An unticked today doesn't either, until it's over
- Earlier years can't be changed, except the last 7 days. Only the app enforces this, so that
  restoring a backup still works
- Celebrations come at 7, 30, 100 and 365 in a row. Confetti respects "reduce motion"
- Everything works by keyboard and screen reader, and nothing relies on color alone

## Releasing

1. Raise the version in `app/config.php` (twice), `app/src/app.jsx` (footer), `README.md` and
   `docs/SECURITY.md`, and add it to `CHANGELOG.md`
2. If the database changes, add a file to `app/migrations/`, update `app/schema.sql`, and say so
   under "Upgrading" in the changelog. Migrations are run by hand, before uploading
3. If stored data changes, update `privacy.html` and the table in `docs/SECURITY.md`
4. Run `node build.mjs --check`, commit and push
5. Run `./deploy.sh --check` to see what would change, then `./deploy.sh`. New files must be
   added to the lists at the top of it

## Writing

Plain, short and friendly, in the app and in the docs. Say "chain" and "dots", not "streak".
Comments say why, not what.
