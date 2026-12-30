<?php
/**
 * Account API (MySQL Version)
 *
 * Handles account management operations:
 * - Change password
 * - Delete account (with all associated data)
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
