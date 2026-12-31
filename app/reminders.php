<?php
/**
 * The "turn off reminders" link in reminder emails. It works without logging in.
 *
 * Opening the link changes nothing, because mail scanners open links too. The
 * button does.
 */

// Coming from an email, the browser holds back its login cookie. Starting a session
// here would replace it, and log the person out of the app.
define('NO_SESSION', true);
require_once __DIR__ . '/config.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

$posted = $_SERVER['REQUEST_METHOD'] === 'POST';
$token = textInput($posted ? $_POST : $_GET, 'stop');
$token = preg_match('/^[0-9a-f]{32}$/D', $token) ? $token : '';

if ($posted && $token !== '') {
    getDBConnection()->prepare("DELETE FROM reminders WHERE stop_token = ?")->execute([$token]);
}
$ask = !$posted && $token !== '';
if ($ask) {
    $stmt = getDBConnection()->prepare("SELECT 1 FROM reminders WHERE stop_token = ?");
    $stmt->execute([$token]);
    $ask = (bool)$stmt->fetchColumn();
}
$title = $ask ? 'Turn off reminders?' : 'Reminders are off';
if ($token === '') {
    http_response_code(400);
    $title = 'That link is incomplete';
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= $title ?> - ChainOfDots</title>
    <link rel="icon" href="favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="tracker.css?v=2.10.0">
    <link rel="stylesheet" href="admin.css?v=2.3.1">
</head>
<body class="tk">
    <header class="tk-top">
        <a href="./"><img src="images/logo-dark.svg" alt="ChainOfDots, open the app"></a>
    </header>
    <main class="tk-glow">
        <div class="tk-head tk-head-small"><h1><?= $title ?></h1></div>
        <div class="tk-panel tk-door">
<?php if ($ask): ?>
            <form method="post" action="reminders.php">
                <input type="hidden" name="stop" value="<?= $token ?>">
                <p>You won’t get any more reminder emails. Your habits stay as they are.</p>
                <button type="submit" class="tk-btn tk-wide">Turn off reminders</button>
            </form>
<?php elseif ($token === ''): ?>
            <p>Copy the whole link from the email, or turn reminders off in Settings.</p>
            <p><a href="./">Open ChainOfDots</a></p>
<?php else: ?>
            <p>You won’t get any more reminder emails from this link. You can turn them back on in Settings any time.</p>
            <p><a href="./">Open ChainOfDots</a></p>
<?php endif ?>
        </div>
    </main>
</body>
</html>
