<?php
/**
 * Deletes accounts nobody has used for 12 months, after two warning emails: one 30
 * days before, and one 7 days before. Logging in at any point cancels it.
 *
 * Does nothing until DELETE_UNUSED_ACCOUNTS is true in email_config.php. Then run it
 * once a day with cron:
 *
 *   20 10 * * * php /path/to/app/unused-accounts.php
 *
 * To see what it would do, without emailing or deleting anything:
 *
 *   php unused-accounts.php --report              today
 *   php unused-accounts.php --report 2028-01-15   on that day, if nobody came back
 *
 * It prints nothing unless something went wrong, so cron only emails about problems.
 */

require_once __DIR__ . '/cron.php';

const UNUSED_MONTHS = 12;
const WARN_DAYS = 30;            // first letter, this long before
const LAST_WARN_DAYS = 7;        // second letter, this long before
const MAX_LETTERS_A_DAY = 50;    // with 200 reminders, leaves room for codes in Brevo's 300
const MAX_DELETED_A_RUN = 50;
const MAX_FAILURES = 3;          // in a row, then stop until the next run

function problem($message) {
    fwrite(STDERR, 'Unused accounts: ' . $message . "\n");
}

$report = ($argv[1] ?? '') === '--report';
if (isset($argv[1]) && !$report) {
    problem('unknown option. Use --report, or nothing.');
    exit(1);
}
if (!$report && (!EMAIL_ENABLED || !defined('DELETE_UNUSED_ACCOUNTS') || DELETE_UNUSED_ACCOUNTS !== true)) {
    exit;
}

$pdo = getDBConnection();
$today = $pdo->query("SELECT CURDATE()")->fetchColumn();
if ($report && isset($argv[2])) {
    $day = DateTime::createFromFormat('!Y-m-d', $argv[2]);
    if (!$day || $day->format('Y-m-d') !== $argv[2]) {
        problem('write the day like 2028-01-15');
        exit(1);
    }
    $today = $argv[2];
}

// Two runs at once would send everything twice
$lock = $pdo->prepare("SELECT GET_LOCK(?, 0)");
$lock->execute([substr(DB_NAME . ':unused-accounts', 0, 64)]);
if ((int)$lock->fetchColumn() !== 1) {
    problem('another run is still going');
    exit(1);
}

// Last use was first recorded on 2026-12-30. Someone not seen since is counted from
// then, so nobody is called unused on a guess.
$used = "COALESCE(u.last_active, GREATEST(DATE(u.created_at), '2026-12-30'))";
// Never the account of whoever runs the app
$notOwner = 'u.email <> ' . $pdo->quote(ADMIN_EMAIL);
$notBack = '(u.last_active IS NULL OR u.last_active < w.warned_on)';

/** The accounts that match, in a random order so a few bad addresses can't hold up the rest. */
function accounts($where, $values) {
    global $pdo, $used, $notOwner;
    $stmt = $pdo->prepare("
        SELECT u.id, u.email, DATE(u.created_at) AS joined, $used AS used, w.delete_on
        FROM users u LEFT JOIN unused_warnings w ON w.user_id = u.id
        WHERE $notOwner AND $where ORDER BY RAND()
    ");
    $stmt->execute($values);
    return $stmt->fetchAll();
}

function daysAfter($day, $days) {
    return date('Y-m-d', strtotime("$day $days days"));
}

// Both letters must have gone out, the last at least 7 days ago
$deletable = "$notBack AND w.last_warned_on <= ? AND w.delete_on <= ?";
$deletableValues = [daysAfter($today, -LAST_WARN_DAYS), $today];
$needsLast = "$notBack AND w.last_warned_on IS NULL AND w.delete_on <= ?";
$needsLastValues = [daysAfter($today, LAST_WARN_DAYS)];
// Someone who came back after a warning starts again from their last visit
$needsFirst = "(w.user_id IS NULL OR NOT $notBack) AND $used <= DATE_SUB(?, INTERVAL " . UNUSED_MONTHS . " MONTH)";
$needsFirstValues = [$today];

if ($report) {
    // Dates only, no emails
    foreach ([
        ['would be deleted', $deletable, $deletableValues],
        ['would get the second letter', $needsLast, $needsLastValues],
        ['would get the first letter', $needsFirst, $needsFirstValues],
    ] as list($what, $where, $values)) {
        $rows = accounts($where, $values);
        echo $today, ': ', count($rows), count($rows) === 1 ? ' account ' : ' accounts ', $what, "\n";
        usort($rows, function ($a, $b) { return strcmp($a['used'] . $a['joined'], $b['used'] . $b['joined']); });
        foreach ($rows as $row) {
            echo '  joined ', $row['joined'], ', last used ', $row['used'], $row['used'] === '2026-12-30' ? ' or before' : '', "\n";
        }
    }
    echo 'At most ', MAX_LETTERS_A_DAY, ' letters a day. Nothing was sent or deleted. Deleting is turned ',
        defined('DELETE_UNUSED_ACCOUNTS') && DELETE_UNUSED_ACCOUNTS === true ? 'on' : 'off', ".\n";
    exit;
}

// 1. Forget the warnings of anyone who came back
$pdo->exec("DELETE w FROM unused_warnings w JOIN users u ON u.id = w.user_id WHERE NOT $notBack");

// 2. Delete. The conditions are checked again in the same step, in case they just logged in.
$delete = $pdo->prepare("DELETE u FROM users u JOIN unused_warnings w ON w.user_id = u.id WHERE u.id = ? AND $deletable");
foreach (array_slice(accounts($deletable, $deletableValues), 0, MAX_DELETED_A_RUN) as $row) {
    $delete->execute(array_merge([$row['id']], $deletableValues));
    if ($delete->rowCount() > 0) {
        clearAccountTraces($row['id'], $row['email']);
    }
}

// 3. Send letters, the second ones first because those have a date to keep
$count = $pdo->prepare("SELECT COALESCE(SUM(warned_on = ?), 0) + COALESCE(SUM(last_warned_on = ?), 0) FROM unused_warnings");
$count->execute([$today, $today]);
$left = MAX_LETTERS_A_DAY - (int)$count->fetchColumn();
$failures = 0;

// Each is recorded only once it was sent. If recording fails, someone gets the letter
// again, which is better than losing an account without a warning.
$letters = [
    [$needsLast, $needsLastValues, true, LAST_WARN_DAYS, "UPDATE unused_warnings SET last_warned_on = ?, delete_on = ? WHERE user_id = ?"],
    [$needsFirst, $needsFirstValues, false, WARN_DAYS, "INSERT INTO unused_warnings (warned_on, delete_on, user_id) VALUES (?, ?, ?)"],
];
foreach ($letters as list($where, $values, $last, $days, $sql)) {
    $record = $pdo->prepare($sql);
    foreach (accounts($where, $values) as $row) {
        if ($left <= 0) {
            exit; // the rest go tomorrow, with their date moved to match
        }
        // A letter that goes out late still gives the full notice
        $deleteOn = max((string)$row['delete_on'], daysAfter($today, $days));
        $result = sendUnusedAccountEmail($row['email'], $deleteOn, $last);
        if ($result['success']) {
            $record->execute([$today, $deleteOn, $row['id']]);
            $left--;
            $failures = 0;
            continue;
        }
        problem($result['error']);
        if (++$failures >= MAX_FAILURES) {
            problem('stopped until the next run');
            exit(1);
        }
    }
}
