<?php
/**
 * Sends the reminder emails people asked for. Run it every 15 minutes with cron:
 *
 *   0,15,30,45 * * * * php /path/to/app/send-reminders.php
 *
 * Every 15 minutes because some time zones are 30 or 45 minutes off the hour.
 * It prints nothing unless something went wrong, so cron only emails about problems.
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

const LATE_HOURS = 2;       // if the job was down, still send this late, but no later
const PAUSE_DAYS = 14;      // no visit for this long: pause until they come back
const MAX_FAILURES = 3;     // in a row, then stop until the next run

function problem($message) {
    fwrite(STDERR, 'Reminders: ' . $message . "\n");
}

if (!EMAIL_ENABLED) {
    exit;
}

$pdo = getDBConnection();

// Someone who presses "Unsubscribe" in their mail app is blocked by Brevo from every
// email, codes for a forgotten password included. Turn off their reminders, which is
// what they meant, and let the codes they ask for through again.
list($status, $answer) = brevoRequest('GET', '/blockedContacts?limit=100&sort=desc');
if ($status !== 200) {
    problem("couldn't get the unsubscribe list from Brevo (HTTP $status)");
}
$off = $pdo->prepare("DELETE r FROM reminders r JOIN users u ON u.id = r.user_id WHERE u.email = ?");
foreach ($status === 200 ? ($answer['contacts'] ?? []) : [] as $contact) {
    $sender = $contact['senderEmail'] ?? '';
    if ($sender !== '' && strcasecmp($sender, EMAIL_FROM_ADDRESS) !== 0) {
        continue; // unsubscribed from something else that uses this Brevo account
    }
    $off->execute([$contact['email']]);
    if (($contact['reason']['code'] ?? '') === 'unsubscribedViaEmail') {
        list($status) = brevoRequest('DELETE', '/blockedContacts/' . rawurlencode($contact['email']));
        if ($status !== 204) {
            problem("couldn't let password emails through again after an unsubscribe (HTTP $status)");
        }
    }
}

$sent = (int)$pdo->query("SELECT COUNT(*) FROM reminders WHERE sent_at > DATE_SUB(NOW(), INTERVAL 1 DAY)")->fetchColumn();
$left = MAX_REMINDERS_A_DAY - $sent;

// Warn whoever runs the app well before the limit, at most once every 30 days
if ($sent >= REMINDER_ALERT_AT && ADMIN_EMAIL !== '' && allowTry('reminder-alert', ADMIN_EMAIL, 1, 30 * 86400)) {
    $result = sendReminderAlert(ADMIN_EMAIL, $sent);
    if (!$result['success']) {
        clearTries('reminder-alert', ADMIN_EMAIL); // try again on the next run
        problem($result['error']);
    }
}

$failures = 0;

$claim = $pdo->prepare("UPDATE reminders SET last_day = :day WHERE user_id = :id AND hour = :hour AND timezone = :zone AND (last_day IS NULL OR last_day < :before)");
$undone = $pdo->prepare("
    SELECT COUNT(*) FROM habits h
    LEFT JOIN habit_entries e ON e.habit_id = h.id AND e.date = ? AND e.completed = 1
    WHERE h.user_id = ? AND e.id IS NULL
");

foreach ($pdo->query("SELECT DISTINCT timezone FROM reminders")->fetchAll(PDO::FETCH_COLUMN) as $zone) {
    try {
        $now = new DateTime('now', new DateTimeZone($zone));
    } catch (Exception $e) {
        problem("unknown time zone $zone");
        continue;
    }
    $today = $now->format('Y-m-d');
    $hour = (int)$now->format('G');

    $due = $pdo->prepare("
        SELECT r.*, u.email FROM reminders r JOIN users u ON u.id = r.user_id
        WHERE r.timezone = ? AND r.hour BETWEEN ? AND ? AND (r.last_day IS NULL OR r.last_day < ?)
          AND u.last_active >= DATE_SUB(CURDATE(), INTERVAL " . PAUSE_DAYS . " DAY)
        ORDER BY r.hour, r.sent_at
    ");
    $due->execute([$zone, max(0, $hour - LATE_HOURS), $hour, $today]);

    foreach ($due->fetchAll() as $row) {
        if ($left <= 0) {
            problem('the limit of ' . MAX_REMINDERS_A_DAY . ' a day is reached, so some were not sent');
            exit(1);
        }
        // Claim the day first, so two runs at once can't both send
        $claim->execute([':day' => $today, ':before' => $today, ':id' => $row['user_id'], ':hour' => $row['hour'], ':zone' => $zone]);
        if ($claim->rowCount() !== 1) {
            continue;
        }
        $undone->execute([$today, $row['user_id']]);
        if ((int)$undone->fetchColumn() === 0) {
            continue; // all ticked, or no habits
        }

        $result = sendReminderEmail($row['email'], $row['stop_token']);
        if ($result['success']) {
            $pdo->prepare("UPDATE reminders SET sent_at = NOW() WHERE user_id = ?")->execute([$row['user_id']]);
            $left--;
            $failures = 0;
            continue;
        }
        // Give the day back, so the next run tries again
        $pdo->prepare("UPDATE reminders SET last_day = ? WHERE user_id = ?")->execute([$row['last_day'], $row['user_id']]);
        problem($result['error']);
        if (++$failures >= MAX_FAILURES) {
            problem('stopped until the next run');
            exit(1);
        }
    }
}
