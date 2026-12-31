<?php
/**
 * Shared security helpers for the API: input, CSRF, sessions and rate limits.
 * Loaded by config.php.
 */

// ============================================================================
// RESPONSES AND INPUT
// ============================================================================

function jsonError($message, $status = 200) {
    http_response_code($status);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

/** Decoded JSON body, refused if it is over 1MB. */
function readJsonInput() {
    $limit = 1024 * 1024;
    $raw = file_get_contents('php://input', false, null, 0, $limit + 1);
    if (strlen($raw) > $limit) {
        jsonError('Request payload too large', 413);
    }
    $input = json_decode($raw, true);
    return is_array($input) ? $input : [];
}

/** A text field from the request. Anything that isn't text counts as missing. */
function textInput($input, $name) {
    return isset($input[$name]) && is_string($input[$name]) ? $input[$name] : '';
}

/**
 * The email in the request, or an error response.
 * Plain ASCII only: the database treats letters like "é" and "e" as equal, so a
 * lookalike address must never get as far as a lookup.
 */
function requireEmail($input) {
    $email = trim(textInput($input, 'email'));
    if ($email === '') {
        jsonError('Email is required');
    }
    if (strlen($email) > 255 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonError('Invalid email address');
    }
    return $email;
}

/** Password rules. bcrypt ignores everything after 72 bytes. */
function requireNewPassword($password) {
    if (strlen($password) < 8) {
        jsonError('Password must be at least 8 characters');
    }
    if (strlen($password) > 72) {
        jsonError('Password must be 72 characters or less');
    }
}

/** Send the response now and keep running, so slow work can't be timed from outside. */
function finishResponse() {
    session_write_close();
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    } elseif (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
    }
}

// ============================================================================
// CSRF
// ============================================================================

function csrfToken() {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function requireCsrf($input) {
    if (empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], textInput($input, 'csrf_token'))) {
        jsonError('Invalid CSRF token', 403);
    }
}

// ============================================================================
// SESSIONS
// ============================================================================

/** Ties a session to the current password, so changing it logs out everyone else. */
function passwordFingerprint($passwordHash) {
    return hash('sha256', $passwordHash);
}

/** Remember the day an account was used: once a day, and only the date. */
function recordUse() {
    $today = date('Y-m-d');
    if (($_SESSION['use_recorded'] ?? '') === $today) {
        return;
    }
    try {
        // updated_at is about the account's details, so leave it as it is
        getDBConnection()->prepare("UPDATE users SET last_active = CURDATE(), updated_at = updated_at WHERE id = :id")
            ->execute([':id' => $_SESSION['user_id']]);
        $_SESSION['use_recorded'] = $today;
    } catch (PDOException $e) {
        error_log('Recording last use failed: ' . $e->getMessage()); // never a reason to stop someone
    }
}

/**
 * Start a logged-in session with a new session ID and CSRF token.
 * $keepToken is set on a device that stays logged in. Its CSRF token is made from
 * that, so a tab left open still works after its session is renewed.
 */
function startUserSession($user, $keepToken = null) {
    session_regenerate_id(true);
    $_SESSION = [
        'user_id' => $user['id'],
        'user_hash' => $user['user_hash'],
        'email' => $user['email'],
        'password_check' => passwordFingerprint($user['password_hash']),
        'last_activity' => time(),
        'kept' => $keepToken !== null,
    ];
    if ($keepToken !== null) {
        $_SESSION['csrf_token'] = hash_hmac('sha256', 'csrf', $keepToken);
    }
    recordUse();
    return csrfToken();
}

function endSession() {
    $_SESSION = [];
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

// "Keep me logged in". The browser holds a random token in a cookie, and the
// database only its hash, so a leaked database can't be used to log in.

const KEEP_COOKIE = 'chainofdots_login';

function setKeepCookie($token, $expires) {
    setcookie(KEEP_COOKIE, $token, [
        'expires' => $expires,
        'path' => '/',
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
}

/** The token in this browser's cookie, or null. */
function keepToken() {
    $token = $_COOKIE[KEEP_COOKIE] ?? '';
    return is_string($token) && preg_match('/^[0-9a-f]{64}$/D', $token) ? $token : null;
}

/** Remember this device. Returns its token, or null if that didn't work. */
function keepLogin($userId) {
    $token = bin2hex(random_bytes(32));
    try {
        $pdo = getDBConnection();
        $pdo->exec("DELETE FROM kept_logins WHERE expires_at < NOW()");
        $pdo->prepare("INSERT INTO kept_logins (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))")
            ->execute([hash('sha256', $token), $userId, KEEP_LOGIN_DAYS]);
    } catch (PDOException $e) {
        error_log('Keeping a login failed: ' . $e->getMessage()); // they are still logged in for now
        return null;
    }
    setKeepCookie($token, time() + KEEP_LOGIN_DAYS * 86400);
    return $token;
}

/** Stop remembering this device. */
function forgetLogin() {
    if ($token = keepToken()) {
        try {
            getDBConnection()->prepare("DELETE FROM kept_logins WHERE token_hash = ?")->execute([hash('sha256', $token)]);
        } catch (PDOException $e) {
            error_log('Forgetting a login failed: ' . $e->getMessage());
        }
    }
    if (isset($_COOKIE[KEEP_COOKIE])) {
        setKeepCookie('', 1);
    }
    unset($_COOKIE[KEEP_COOKIE]);
}

/** Stop remembering an account's devices, except this one if $exceptThis. */
function forgetAllLogins($userId, $exceptThis = false) {
    $token = $exceptThis ? keepToken() : null;
    getDBConnection()->prepare("DELETE FROM kept_logins WHERE user_id = ? AND token_hash <> ?")
        ->execute([$userId, $token ? hash('sha256', $token) : '']);
}

/** Log back in on a remembered device. */
function resumeLogin() {
    $token = keepToken();
    if (!$token) {
        return false;
    }
    try {
        $stmt = getDBConnection()->prepare("
            SELECT u.* FROM kept_logins k JOIN users u ON u.id = k.user_id
            WHERE k.token_hash = ? AND k.expires_at > NOW()
        ");
        $stmt->execute([hash('sha256', $token)]);
        $user = $stmt->fetch();
    } catch (PDOException $e) {
        error_log('Resuming a login failed: ' . $e->getMessage());
        return false;
    }
    if (!$user) {
        forgetLogin();
        return false;
    }
    if (session_status() !== PHP_SESSION_ACTIVE) {
        session_start();
    }
    startUserSession($user, $token);
    return true;
}

/** Once a day, count the 30 days again from now. */
function extendKeptLogin() {
    $today = date('Y-m-d');
    $token = keepToken();
    if (empty($_SESSION['kept']) || !$token || ($_SESSION['kept_until_set'] ?? '') === $today) {
        return;
    }
    try {
        $stmt = getDBConnection()->prepare("UPDATE kept_logins SET expires_at = DATE_ADD(NOW(), INTERVAL ? DAY) WHERE token_hash = ?");
        $stmt->execute([KEEP_LOGIN_DAYS, hash('sha256', $token)]);
        setKeepCookie($token, time() + KEEP_LOGIN_DAYS * 86400);
        $_SESSION['kept_until_set'] = $today;
    } catch (PDOException $e) {
        error_log('Extending a login failed: ' . $e->getMessage());
    }
}

/** True if someone is logged in, or this device was told to keep them logged in. */
function isLoggedIn() {
    if (!hasValidSession() && !resumeLogin()) {
        return false;
    }
    extendKeptLogin();
    return true;
}

/**
 * True while the session is logged in, was used within the last hour, and the
 * account still exists with the same password.
 */
function hasValidSession() {
    if (!isset($_SESSION['user_id'], $_SESSION['email'])) {
        return false;
    }

    $valid = isset($_SESSION['last_activity'], $_SESSION['password_check'])
        && time() - $_SESSION['last_activity'] <= SESSION_TIMEOUT;

    if ($valid) {
        $stmt = getDBConnection()->prepare("SELECT password_hash FROM users WHERE id = :id");
        $stmt->execute([':id' => $_SESSION['user_id']]);
        $hash = $stmt->fetchColumn();
        $valid = $hash !== false && hash_equals($_SESSION['password_check'], passwordFingerprint($hash));
    }

    if (!$valid) {
        endSession();
        return false;
    }

    $_SESSION['last_activity'] = time();
    recordUse();
    return true;
}

/** Authentication check for protected endpoints. */
function requireLogin() {
    if (!isLoggedIn()) {
        jsonError('Not authenticated', 401);
    }
}

// ============================================================================
// RATE LIMITS
// Counters live in the login_attempts table. Names are hashed, so the table
// doesn't hold anyone's email or IP address.
// ============================================================================

function rateKey($name, $who) {
    return $name . ':' . hash_hmac('sha256', strtolower($who), DB_PASS . DB_NAME);
}

/**
 * Count one try and say whether it is allowed. Counting comes first, so sending
 * many requests at once doesn't get around the limit.
 */
function allowTry($name, $who, $max, $seconds) {
    $pdo = getDBConnection();
    $key = rateKey($name, $who);

    // An expired row starts again at 1. The limit's last try restarts the clock, so
    // the wait is always the full time.
    $pdo->prepare("
        INSERT INTO login_attempts (email, attempt_count, last_attempt_at, locked_until)
        VALUES (:key, 1, NOW(), DATE_ADD(NOW(), INTERVAL :seconds SECOND))
        ON DUPLICATE KEY UPDATE
            attempt_count = IF(locked_until < NOW(), 1, attempt_count + 1),
            locked_until = IF(attempt_count IN (1, :max), DATE_ADD(NOW(), INTERVAL :seconds_again SECOND), locked_until)
    ")->execute([':key' => $key, ':seconds' => $seconds, ':max' => $max, ':seconds_again' => $seconds]);

    // SUM keeps this correct even if the table is missing its unique key.
    $stmt = $pdo->prepare("SELECT SUM(attempt_count) FROM login_attempts WHERE email = :key AND locked_until >= NOW()");
    $stmt->execute([':key' => $key]);
    $allowed = (int)$stmt->fetchColumn() <= $max;

    // Now and then, clear out expired rows. Not every time: it slows down busy moments.
    if (random_int(1, 20) === 1) {
        try {
            $pdo->exec("DELETE FROM login_attempts WHERE locked_until < NOW()
                OR (locked_until IS NULL AND last_attempt_at < DATE_SUB(NOW(), INTERVAL 1 DAY))");
        } catch (PDOException $e) {
            // Another request is busy with the table. The next cleanup gets it.
        }
    }

    return $allowed;
}

function clearTries($name, $who) {
    getDBConnection()->prepare("DELETE FROM login_attempts WHERE email = :key")
        ->execute([':key' => rateKey($name, $who)]);
}

/** What a deleted account leaves behind. Everything else goes with its row in users. */
function clearAccountTraces($userId, $email) {
    $pdo = getDBConnection();
    $pdo->prepare("DELETE FROM pending_registrations WHERE email = ?")->execute([$email]);
    $pdo->prepare("DELETE FROM verification_codes WHERE email = ?")->execute([$email]);
    clearTries('login', $email);
    clearTries('password', (string)$userId);
}

/** Limits on emails we send: per address, and per connection. */
function requireEmailAllowance($email) {
    $allowed = allowTry('mail-ip', $_SERVER['REMOTE_ADDR'] ?? '', 20, 900)
        && allowTry('mail', $email, 5, 900)
        && allowTry('mail-day', $email, 10, 86400);
    if (!$allowed) {
        jsonError('Too many codes requested. Try again in 15 minutes.', 429);
    }
}

// ============================================================================
// HABIT DATA
// ============================================================================

function habitNameProblem($name) {
    if (!is_string($name) || trim($name) === '') {
        return 'Every habit needs a name';
    }
    return strlen($name) > 500 ? 'Habit name is too long (max 500 characters)' : null;
}

function habitColorProblem($color) {
    return is_string($color) && preg_match('/^(#[0-9a-f]{3,8}|[a-z]{1,20})$/iD', $color) ? null : 'Invalid color value';
}

// The days of the week a habit is for are written like "1111100", Monday first. A habit's
// schedule is a list of [from, days], oldest first, so a change never alters the days
// before it. The first one's "from" is empty: since forever. No schedule means every day.
// A paused habit's last days are "0000000".
const EVERY_DAY = '1111111';

function habitDaysProblem($days) {
    return is_string($days) && preg_match('/^[01]{7}$/D', $days) ? null : 'Invalid days';
}

function scheduleProblem($schedule) {
    if ($schedule === null) {
        return null;
    }
    if (!is_array($schedule) || !$schedule || count($schedule) > MAX_SCHEDULE) {
        return 'Invalid days';
    }
    $last = null;
    foreach (array_values($schedule) as $part) {
        $from = is_array($part) ? ($part[0] ?? null) : null;
        if (!is_string($from) || habitDaysProblem($part[1] ?? null)
            || ($last === null ? $from !== '' : dateProblem($from) || $from <= $last)) {
            return 'Invalid days';
        }
        $last = $from;
    }
    return null;
}

/** The schedule after choosing new days from a date on, or from the start if that is ''. */
function withDays($schedule, $from, $days) {
    $schedule = array_values(array_filter($schedule ?: [['', EVERY_DAY]], function ($part) use ($from) {
        return $part[0] < $from;
    }));
    if (!$schedule || end($schedule)[1] !== $days) {
        $schedule[] = [$schedule ? $from : '', $days];
    }
    if (count($schedule) > MAX_SCHEDULE) { // years of changes: let go of the oldest
        $schedule = array_slice($schedule, -MAX_SCHEDULE);
        $schedule[0][0] = '';
    }
    return $schedule;
}

function isPaused($schedule) {
    return $schedule && strpos(end($schedule)[1], '1') === false;
}

function isDueOn($schedule, $date) {
    $days = EVERY_DAY;
    foreach ($schedule ?: [] as $part) {
        if ($part[0] <= $date) {
            $days = $part[1];
        }
    }
    return $days[(int)date('N', strtotime($date)) - 1] === '1';
}

/** To and from the database, where every day is NULL. */
function packSchedule($schedule) {
    return !$schedule || (count($schedule) === 1 && $schedule[0][1] === EVERY_DAY) ? null
        : json_encode(array_map(function ($part) { return [$part[0], $part[1]]; }, array_values($schedule)));
}

function unpackSchedule($stored) {
    return $stored === null ? null : json_decode($stored, true);
}

function dateProblem($date) {
    return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', (string)$date, $d) && checkdate((int)$d[2], (int)$d[3], (int)$d[1])
        ? null : 'Invalid date';
}

/** Checks a list of changes from the browser. Returns an error, or null if fine. */
function changesProblem($changes) {
    if (!is_array($changes) || !$changes || count($changes) > MAX_CHANGES) {
        return 'Invalid data format';
    }
    $isId = function ($id) {
        return (is_string($id) || is_int($id)) && preg_match('/^[a-z0-9-]{1,40}$/D', (string)$id);
    };
    foreach ($changes as $change) {
        $type = is_array($change) ? ($change['type'] ?? null) : null;
        $habit = $change['habit'] ?? null;
        $problem = null;
        if ($type === 'order') {
            $ids = $change['habits'] ?? null;
            if (!is_array($ids) || count($ids) > MAX_HABITS || count(array_filter($ids, $isId)) !== count($ids)) {
                return 'Invalid data format';
            }
            continue;
        }
        if (!$isId($habit)) {
            return 'Invalid data format';
        }
        if ($type === 'tick') {
            $problem = !is_string($change['date'] ?? null) || !is_bool($change['done'] ?? null)
                ? 'Invalid data format' : dateProblem($change['date']);
        } elseif ($type === 'add') {
            // Made up by the browser, and never mistaken for a real ID
            $problem = strpos((string)$habit, 'new-') !== 0 ? 'Invalid data format'
                : (habitNameProblem($change['name'] ?? null) ?: habitColorProblem($change['color'] ?? null)
                    ?: (isset($change['days']) ? habitDaysProblem($change['days']) : null));
        } elseif ($type === 'edit') {
            $problem = (isset($change['name']) ? habitNameProblem($change['name']) : null)
                ?: (isset($change['color']) ? habitColorProblem($change['color']) : null)
                ?: (isset($change['days']) ? habitDaysProblem($change['days']) : null);
            if (!$problem && isset($change['days']) && ($change['from'] ?? null) !== '') {
                $problem = is_string($change['from'] ?? null) ? dateProblem($change['from']) : 'Invalid date';
            }
        } elseif ($type !== 'delete') {
            $problem = 'Invalid data format';
        }
        if ($problem) {
            return $problem;
        }
    }
    return null;
}

/** Checks a whole set of habits and ticked days, as in a backup. Returns an error, or null if fine. */
function habitDataProblem($habits, $habitData) {
    if (!is_array($habits) || !is_array($habitData)) {
        return 'Invalid data format';
    }
    if (count($habits) > MAX_HABITS) {
        return 'Too many habits (maximum ' . MAX_HABITS . ' allowed)';
    }
    foreach ($habits as $habit) {
        if (!is_array($habit) || !isset($habit['id']) || !is_scalar($habit['id'])) {
            return 'Invalid data format';
        }
        if ($problem = habitNameProblem($habit['name'] ?? null) ?: habitColorProblem($habit['color'] ?? 'blue')
            ?: scheduleProblem($habit['schedule'] ?? null)) {
            return $problem;
        }
    }
    $total = 0;
    foreach ($habitData as $days) {
        if (!is_array($days)) {
            return 'Invalid data format';
        }
        $total += count($days);
        foreach ($days as $date => $done) {
            if ($problem = dateProblem($date)) {
                return $problem;
            }
        }
    }
    if ($total > MAX_ENTRIES) {
        return 'Too many habit entries (maximum ' . MAX_ENTRIES . ' allowed)';
    }
    return null;
}

/**
 * Run $work as one transaction, with this account's saves taking turns.
 * If the database picks it to break a deadlock, it is undone and tried again.
 */
function changeHabits($userId, $work) {
    $pdo = getDBConnection();
    for ($try = 1; ; $try++) {
        try {
            $pdo->beginTransaction();
            $pdo->prepare("SELECT id FROM users WHERE id = ? FOR UPDATE")->execute([$userId]);
            $result = $work($pdo);
            $pdo->commit();
            return $result;
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $deadlock = $e instanceof PDOException && ($e->errorInfo[1] ?? 0) === 1213;
            if (!$deadlock || $try === 5) {
                throw $e;
            }
            usleep(random_int(10, 50) * 1000 * $try);
        }
    }
}

/** Insert ticked days. $rows is a list of [habit_id, date]. */
function insertEntries($pdo, $rows) {
    foreach (array_chunk($rows, 500) as $chunk) {
        $places = implode(',', array_fill(0, count($chunk), '(?, ?, TRUE)'));
        $pdo->prepare("INSERT INTO habit_entries (habit_id, date, completed) VALUES $places
            ON DUPLICATE KEY UPDATE completed = VALUES(completed)")->execute(array_merge(...$chunk));
    }
}
