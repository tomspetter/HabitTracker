<?php
/**
 * Account API (MySQL Version)
 *
 * Handles account management operations:
 * - Change password
 * - Delete account (with all associated data)
 * - Email reminders
 */

require_once __DIR__ . '/../config.php';

header('Content-Type: application/json');

requireLogin();

$action = $_GET['action'] ?? '';
$userId = $_SESSION['user_id'];
$email = $_SESSION['email'];

// Someone with a borrowed session shouldn't be able to guess the password from here
function requirePasswordTry($userId) {
    if (!allowTry('password', (string)$userId, 5, 900)) {
        jsonError('Too many wrong passwords. Try again in 15 minutes.', 429);
    }
}

// ============================================================================
// EMAIL REMINDERS
// ============================================================================

if ($action === 'reminder') {
    require_once __DIR__ . '/../email_service.php';
    if (!EMAIL_ENABLED) {
        echo json_encode(['success' => true, 'available' => false]);
        exit;
    }
    $pdo = getDBConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = readJsonInput();
        requireCsrf($input);
        $hour = $input['hour'] ?? null; // null turns them off
        if ($hour === null) {
            $pdo->prepare("DELETE FROM reminders WHERE user_id = ?")->execute([$userId]);
        } else {
            $zone = textInput($input, 'timezone');
            if (!is_int($hour) || $hour < 0 || $hour > 23) {
                jsonError('Pick a time from the list.');
            }
            if (strlen($zone) > 64 || !in_array($zone, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true)) {
                jsonError('Your browser didn’t share a time zone we know, so reminders can’t be turned on here.');
            }
            // If the hour has already gone by, start tomorrow. Never more than one a day.
            $now = new DateTime('now', new DateTimeZone($zone));
            $lastDay = (int)$now->format('G') >= $hour ? $now->format('Y-m-d') : null;
            $pdo->prepare("
                INSERT INTO reminders (user_id, hour, timezone, stop_token, last_day) VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE hour = VALUES(hour), timezone = VALUES(timezone),
                    last_day = COALESCE(GREATEST(last_day, VALUES(last_day)), last_day, VALUES(last_day))
            ")->execute([$userId, $hour, $zone, bin2hex(random_bytes(16)), $lastDay]);
        }
    }

    $stmt = $pdo->prepare("SELECT hour, timezone FROM reminders WHERE user_id = ?");
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    echo json_encode([
        'success' => true,
        'available' => true,
        'hour' => $row ? (int)$row['hour'] : null,
        'timezone' => $row ? $row['timezone'] : null,
    ]);
    exit;
}

// ============================================================================
// CHANGE PASSWORD
// ============================================================================

if ($action === 'change_password') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Invalid request method']);
        exit;
    }

    $input = readJsonInput();
    requireCsrf($input);
    $currentPassword = textInput($input, 'current_password');
    $newPassword = textInput($input, 'new_password');

    // Validate passwords
    if (empty($currentPassword) || empty($newPassword)) {
        echo json_encode(['success' => false, 'error' => 'All fields are required']);
        exit;
    }

    requireNewPassword($newPassword);

    requirePasswordTry($userId);

    try {
        $pdo = getDBConnection();

        // Get current password hash
        $stmt = $pdo->prepare("SELECT password_hash FROM users WHERE id = :id LIMIT 1");
        $stmt->execute([':id' => $userId]);
        $user = $stmt->fetch();

        if (!$user) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'User not found']);
            exit;
        }

        // Verify current password
        if (!password_verify($currentPassword, $user['password_hash'])) {
            echo json_encode(['success' => false, 'error' => 'Current password is incorrect']);
            exit;
        }

        // Update password
        $newPasswordHash = password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => BCRYPT_COST]);
        $stmt = $pdo->prepare("
            UPDATE users
            SET password_hash = :password_hash
            WHERE id = :id
        ");

        $stmt->execute([
            ':password_hash' => $newPasswordHash,
            ':id' => $userId
        ]);

        clearTries('password', (string)$userId);

        forgetAllLogins($userId, true);

        // Other devices are logged out, because their sessions hold the old password's fingerprint
        session_regenerate_id(true);
        $_SESSION['password_check'] = passwordFingerprint($newPasswordHash);

        echo json_encode(['success' => true, 'message' => 'Password changed successfully']);

    } catch (Exception $e) {
        error_log('Password change error: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to change password']);
    }

    exit;
}

// ============================================================================
// DELETE ACCOUNT
// ============================================================================

if ($action === 'delete_account') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Invalid request method']);
        exit;
    }

    $input = readJsonInput();
    requireCsrf($input);
    $password = textInput($input, 'password');

    // Validate password
    if (empty($password)) {
        echo json_encode(['success' => false, 'error' => 'Password is required']);
        exit;
    }

    requirePasswordTry($userId);

    try {
        $pdo = getDBConnection();

        // Get current password hash
        $stmt = $pdo->prepare("SELECT password_hash FROM users WHERE id = :id LIMIT 1");
        $stmt->execute([':id' => $userId]);
        $user = $stmt->fetch();

        if (!$user) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'User not found']);
            exit;
        }

        // Verify password
        if (!password_verify($password, $user['password_hash'])) {
            echo json_encode(['success' => false, 'error' => 'Incorrect password']);
            exit;
        }

        // Delete user account
        // Note: Habits and habit_entries will be deleted automatically due to CASCADE
        $stmt = $pdo->prepare("DELETE FROM users WHERE id = :id");
        $stmt->execute([':id' => $userId]);

        // Also clean up any pending registrations or verification codes for this email
        $pdo->prepare("DELETE FROM pending_registrations WHERE email = :email")
            ->execute([':email' => $email]);

        $pdo->prepare("DELETE FROM verification_codes WHERE email = :email")
            ->execute([':email' => $email]);

        clearTries('login', $email);
        clearTries('password', (string)$userId);

        forgetLogin();
        endSession();

        echo json_encode([
            'success' => true,
            'message' => 'Account deleted successfully'
        ]);

    } catch (Exception $e) {
        error_log('Account deletion error: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to delete account']);
    }

    exit;
}

// Invalid action
http_response_code(400);
echo json_encode(['success' => false, 'error' => 'Invalid action']);
