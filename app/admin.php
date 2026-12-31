<?php
/**
 * How many people use ChainOfDots, for whoever runs it.
 *
 * Set ADMIN_EMAIL in app/.htaccess to the address of your own account, log in to
 * the app, then open /admin.php. For everyone else this page doesn't exist.
 *
 * It only reads, and only counts and dates: no emails, habit names or IDs are
 * fetched. The password is asked for every time and nothing is remembered.
 */

require_once __DIR__ . '/config.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

if (ADMIN_EMAIL === '' || !isLoggedIn() || strcasecmp($_SESSION['email'], ADMIN_EMAIL) !== 0) {
    http_response_code(404);
    exit('<!DOCTYPE html><html lang="en"><title>Page not found</title><h1>Page not found</h1></html>');
}

const ACTIVE_DAYS = 30;   // used within this many days counts as active
const UNUSED_DAYS = 365;  // not used for this long counts as unused

/** The accounts, most recently used first. */
function accountDates() {
    // Before 2.1.0 nobody's last use was recorded. Until they come back, the last
    // time their habits were saved is the best guess.
    return getDBConnection()->query("
        SELECT joined, used, exact, DATEDIFF(CURDATE(), used) AS days_ago, DATEDIFF(CURDATE(), joined) AS age
        FROM (
            SELECT DATE(u.created_at) AS joined,
                   u.last_active IS NOT NULL AS exact,
                   COALESCE(u.last_active, GREATEST(DATE(u.created_at), COALESCE(MAX(DATE(h.updated_at)), DATE(u.created_at)))) AS used
            FROM users u
            LEFT JOIN habits h ON h.user_id = u.id
            GROUP BY u.id, u.created_at, u.last_active
        ) accounts
        ORDER BY used DESC, joined DESC
    ")->fetchAll();
}

/** How many people have reminders on, and how many reminders went out in the last day. */
function reminderCounts() {
    return getDBConnection()->query("
        SELECT COUNT(*) AS people, COALESCE(SUM(sent_at > DATE_SUB(NOW(), INTERVAL 1 DAY)), 0) AS sent FROM reminders
    ")->fetch();
}

function niceDate($date) {
    return date('M j, Y', strtotime($date));
}

$error = '';
$accounts = null;
$reminders = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // The same limit as changing a password, so this isn't a second place to guess it
    if (!hash_equals(csrfToken(), textInput($_POST, 'csrf_token'))) {
        $error = 'This page was open too long. Try again.';
    } elseif (!allowTry('password', (string)$_SESSION['user_id'], 5, 900)) {
        $error = 'Too many wrong passwords. Try again in 15 minutes.';
    } else {
        $stmt = getDBConnection()->prepare("SELECT password_hash FROM users WHERE id = :id");
        $stmt->execute([':id' => $_SESSION['user_id']]);
        if (password_verify(textInput($_POST, 'password'), (string)$stmt->fetchColumn())) {
            clearTries('password', (string)$_SESSION['user_id']);
            $accounts = accountDates();
            $reminders = reminderCounts();
        } else {
            $error = 'That password isn’t right.';
        }
    }
}

$count = function ($test) use (&$accounts) {
    return number_format(count(array_filter($accounts, $test)));
};
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Accounts - ChainOfDots</title>
    <link rel="icon" href="favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="tracker.css?v=2.10.0">
    <link rel="stylesheet" href="admin.css?v=2.3.1">
</head>
<body class="tk">
    <header class="tk-top">
        <a href="./"><img src="images/logo-dark.svg" alt="ChainOfDots, back to the app"></a>
    </header>
<?php if ($accounts === null): ?>
    <main class="tk-glow">
        <div class="tk-head tk-head-small"><h1>Accounts</h1></div>
        <div class="tk-panel tk-door">
            <form method="post" action="admin.php">
                <input type="hidden" name="csrf_token" value="<?= htmlspecialchars(csrfToken()) ?>">
                <div class="tk-field">
                    <label for="password">Enter your password to see this page</label>
                    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus<?= $error ? ' aria-invalid="true" aria-describedby="error"' : '' ?>>
                </div>
<?php if ($error): ?>
                <p class="tk-error" id="error" role="alert"><?= htmlspecialchars($error) ?></p>
<?php endif ?>
                <button type="submit" class="tk-btn tk-wide">Show accounts</button>
            </form>
        </div>
    </main>
<?php else: ?>
    <main class="tk-glow">
        <div class="tk-head tk-head-small"><h1><?= $n = number_format(count($accounts)) ?> <?= $n === '1' ? 'account' : 'accounts' ?></h1></div>
        <div class="tk-panel ad-panel">
            <dl class="ad-totals">
                <div><dt>Used in the last 7 days</dt><dd><?= $count(function ($a) { return $a['days_ago'] < 7; }) ?></dd></div>
                <div><dt>Used in the last 30 days</dt><dd><?= $count(function ($a) { return $a['days_ago'] < ACTIVE_DAYS; }) ?></dd></div>
                <div><dt>Joined in the last 30 days</dt><dd><?= $count(function ($a) { return $a['age'] < 30; }) ?></dd></div>
                <div><dt>Not used for a year</dt><dd><?= $count(function ($a) { return $a['days_ago'] >= UNUSED_DAYS; }) ?></dd></div>
                <div><dt>Have reminders on</dt><dd><?= number_format($reminders['people']) ?></dd></div>
                <div><dt>Reminders sent in the last 24 hours, of <?= MAX_REMINDERS_A_DAY ?> allowed</dt><dd><?= number_format($reminders['sent']) ?></dd></div>
            </dl>
            <table class="ad-table">
                <caption class="tk-hidden">Every account, most recently used first</caption>
                <thead><tr><th scope="col">Joined</th><th scope="col">Last used</th><th scope="col">Status</th></tr></thead>
                <tbody>
<?php foreach ($accounts as $a):
    $status = $a['days_ago'] < ACTIVE_DAYS ? 'Active' : ($a['days_ago'] < UNUSED_DAYS ? 'Quiet' : 'Unused'); ?>
                    <tr>
                        <td><?= niceDate($a['joined']) ?></td>
                        <td><?= $a['exact'] ? '' : 'About ' ?><?= $a['days_ago'] < 1 && $a['exact'] ? 'Today' : niceDate($a['used']) ?></td>
                        <td><span class="ad-status ad-<?= strtolower($status) ?>"><?= $status ?></span></td>
                    </tr>
<?php endforeach ?>
                </tbody>
            </table>
            <p class="ad-note">Active means used in the last 30 days, and unused means not for a year. “About” is an estimate from when habits were last saved, for people who haven’t been back since version 2.1.0.</p>
        </div>
    </main>
<?php endif ?>
</body>
</html>
