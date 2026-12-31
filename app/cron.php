<?php
/**
 * What every scheduled job needs first. Nothing here can be opened from the web.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Cron doesn't get the settings Apache reads from .htaccess, so read the ones needed here
if (getenv('DB_HOST') === false && is_readable(__DIR__ . '/.htaccess')) {
    preg_match_all('/^\s*SetEnv\s+(DB_\w+|ADMIN_EMAIL)\s+(?:"([^"\r\n]*)"|(\S+))/m', file_get_contents(__DIR__ . '/.htaccess'), $found, PREG_SET_ORDER);
    foreach ($found as $setting) {
        putenv($setting[1] . '=' . ($setting[3] ?? $setting[2]));
    }
}

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/email_service.php';
