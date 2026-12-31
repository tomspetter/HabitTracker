#!/bin/bash
# Upload ChainOfDots to the live server with rsync over SSH.
#
#   ./deploy.sh           show what would change, ask, then upload
#   ./deploy.sh --check   only show what would change
#
# Needs a "chainofdots" entry in ~/.ssh/config.
#
# - Only the files listed below are uploaded. Add new ones here.
# - Nothing in the live site or app is deleted.
# - Live settings (app/.htaccess, .env, email_config.php) are never touched.
# - Replaced files are saved first, in ~/deploy-backups on the server. The newest
#   4 backups are kept, and older ones are cleared after a deploy that worked.
# - app/app.js must be up to date with app/src/app.jsx. Run: node build.mjs
# - Database changes in app/migrations/ are not run. Do those by hand, first.

set -euo pipefail
cd "$(dirname "$0")"

SERVER=chainofdots
SITE_DIR=public_html
APP_DIR=app.chainofdots.com
SITE_URL=https://chainofdots.com
APP_URL=https://app.chainofdots.com
KEEP_BACKUPS=4

SITE_FILES=(
    .htaccess .well-known/security.txt
    404.html about.html contact.html index.html privacy.html terms.html
    app-init.js site.css site.js robots.txt sitemap.xml
    apple-touch-icon.png favicon.ico favicon.svg
    fonts/gabarito.woff2
    images/logo-dark.svg images/logo.svg images/preview.png
)
APP_FILES=(
    index.html app.js app-init.js install.js tracker.css manifest.webmanifest
    admin.php admin.css reminders.php send-reminders.php
    cron.php unused-accounts.php
    config.php security.php email_service.php verification_helpers.php
    vendor/react-18.3.1.min.js vendor/react-dom-18.3.1.min.js vendor/papaparse-5.3.2.min.js
    api/.htaccess api/account.php api/auth.php api/data.php
    apple-touch-icon.png favicon.ico favicon.svg
    fonts/gabarito.woff2
    images/logo-dark.svg images/logo.svg
    images/icon-192.png images/icon-512.png images/icon-maskable-512.png
)
# In git, but not needed on the server
NOT_UPLOADED='^(docs/|app/migrations/|app/src/|app/schema\.sql$|app/email_config\.sample\.php$|(README|CHANGELOG|CLAUDE)\.md$|LICENSE$|\.gitignore$|deploy\.sh$|build\.mjs$)'

stop() { echo "Stopped: $*" >&2; exit 1; }
remote() { ssh -n -o BatchMode=yes -o ConnectTimeout=10 "$SERVER" "$@"; }

CHECK_ONLY=no
case "${1:-}" in
    '') ;;
    --check) CHECK_ONLY=yes ;;
    *) stop "unknown option $1. Use --check, or nothing." ;;
esac

# --- Check the lists ---------------------------------------------------------

for file in "${APP_FILES[@]}"; do
    case "$file" in
        .htaccess|.env|email_config.php|*.local.php) stop "app/$file holds live settings and must not be uploaded." ;;
    esac
done

ALL_FILES=("${SITE_FILES[@]}" "${APP_FILES[@]/#/app/}")
for file in "${ALL_FILES[@]}"; do
    git ls-files --error-unmatch -- "$file" >/dev/null 2>&1 || stop "$file is in the upload list but not in git."
done

unlisted=$(git ls-files | grep -vE "$NOT_UPLOADED" | grep -vxF -f <(printf '%s\n' "${ALL_FILES[@]}") || true)
if [ -n "$unlisted" ]; then
    echo "Note: these are in git but not in the upload list, so they won't be uploaded:"
    echo "$unlisted" | sed 's/^/  /'
fi

if [ -n "$(git status --porcelain -- "${ALL_FILES[@]}")" ]; then
    git status --short -- "${ALL_FILES[@]}"
    [ "$CHECK_ONLY" = yes ] || stop "commit these changes first, so what is live is always in git."
fi

# app.js is made from src/app.jsx, so an old one would put old code live
node build.mjs --check || stop "build and commit app/app.js first."

# --- Compare with the server -------------------------------------------------

# sync <local folder> <server folder> <rsync options> < list of files
sync() { rsync -rci --files-from=- -e 'ssh -o BatchMode=yes -o ConnectTimeout=10' $3 "$1/" "$SERVER:$2/"; }
# Names of files whose contents differ
changes() { sync "$1" "$2" -n | sed -n 's/^<f[^ ]* //p'; }

echo "Comparing with the server..."
site_changes=$(printf '%s\n' "${SITE_FILES[@]}" | changes . "$SITE_DIR") || stop "couldn't compare the website."
app_changes=$(printf '%s\n' "${APP_FILES[@]}" | changes app "$APP_DIR") || stop "couldn't compare the app."

if [ -z "$site_changes$app_changes" ]; then
    echo "Everything is already up to date."
    exit 0
fi
[ -z "$site_changes" ] || { echo "Website ($SITE_URL):"; echo "$site_changes" | sed 's/^/  /'; }
[ -z "$app_changes" ] || { echo "App ($APP_URL):"; echo "$app_changes" | sed 's/^/  /'; }
[ "$CHECK_ONLY" = no ] || exit 0

# A PHP typo would take the app down, so check on the server's own PHP first
for file in $(echo "$app_changes" | grep '\.php$' || true); do
    ssh -o BatchMode=yes -o ConnectTimeout=10 "$SERVER" 'php -l' < "app/$file" >/dev/null || stop "PHP error in app/$file. Nothing was uploaded."
done

printf 'Upload these files to the live site? [y/N] '
read -r answer || answer=
case "$answer" in y|Y|yes) ;; *) echo "Nothing was uploaded."; exit 0 ;; esac

# --- Back up, then upload ----------------------------------------------------

backup="deploy-backups/$(date +%Y-%m-%d-%H%M%S)"
paths=
for file in $site_changes; do paths="$paths $SITE_DIR/$file"; done
for file in $app_changes; do paths="$paths $APP_DIR/$file"; done
remote "umask 077; mkdir -p $backup && for f in $paths; do if [ -e \$f ]; then mkdir -p $backup/\$(dirname \$f) && cp -p \$f $backup/\$f || exit 1; fi; done" \
    || stop "couldn't back up the live files. Nothing was uploaded."

# rsync without -p leaves the live folders' permissions alone. cp -p would not.
undo="ssh $SERVER 'rsync -rc ~/$backup/ ~/'"
upload() { echo "$1" | sync "$2" "$3" "" || stop "the upload failed part way. Run this again, or undo it with: $undo"; }
[ -z "$site_changes" ] || upload "$site_changes" . "$SITE_DIR"
[ -z "$app_changes" ] || upload "$app_changes" app "$APP_DIR"

# --- Check the live sites ----------------------------------------------------

echo "Checking the live sites..."
problems=0
expect() { # expect <wanted status codes> <url>
    local code
    code=$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$2") || true
    if [[ " $1 " == *" $code "* ]]; then echo "  ok   $2"; else echo "  FAIL $2 gave $code, expected $1"; problems=1; fi
}
expect 200 "$SITE_URL/"
expect 200 "$SITE_URL/contact.html"
expect 200 "$APP_URL/"
expect 200 "$APP_URL/app.js"
expect 200 "$APP_URL/vendor/react-dom-18.3.1.min.js"
for file in .htaccess .env config.php email_config.php; do expect "403 404" "$APP_URL/$file"; done
if curl -s -m 15 "$APP_URL/api/auth.php?action=check" | grep -q '"loggedIn"'; then
    echo "  ok   the app's API answers"
else
    echo "  FAIL the app's API didn't answer properly"; problems=1
fi

echo "The replaced files are saved on the server in ~/$backup"
echo "To undo: $undo"
[ "$problems" = 0 ] || stop "uploaded, but a check failed. See above."

# Clear old backups. Only folders named like 2026-12-30-124140 count, and those
# names sort by date.
d='[0-9][0-9]'
remote "cd deploy-backups && ls -d $d$d-$d-$d-$d$d$d | sort -r | tail -n +$((KEEP_BACKUPS + 1)) | while read -r old; do rm -rf \"./\$old\" && echo \"Cleared old backup \$old\"; done" \
    || echo "Note: couldn't clear old backups. The deploy itself is fine."
echo "Done."
