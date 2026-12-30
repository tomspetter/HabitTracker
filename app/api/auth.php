<?php
/**
 * Authentication API (MySQL Version)
 *
 * Handles user registration with email verification, login, logout, and session management.
 * Uses MySQL database instead of JSON files.
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../verification_helpers.php';
require_once __DIR__ . '/../email_service.php';

header('Content-Type: application/json');

// Get JSON input
$input = readJsonInput();
$action = $_GET['action'] ?? '';

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Find user by email
 */
function getUserByEmail($email) {
    $pdo = getDBConnection();
    $stmt = $pdo->prepare("SELECT * FROM users WHERE email = :email LIMIT 1");
    $stmt->execute([':email' => $email]);
    return $stmt->fetch();
}

/** Send an email and stop with a plain message if it fails. Details go to the log only. */
function requireSent($result) {
    if (!$result['success']) {
        error_log('Email failed: ' . $result['error']);
        jsonError("We couldn\u{2019}t send the email. Try again in a few minutes.");
    }
}

// ============================================================================
// REGISTER - Step 1: Send verification code
// ============================================================================

if ($action === 'register') {
    requireCsrf($input);

    $email = requireEmail($input);
    $password = textInput($input, 'password');
    requireNewPassword($password);

    if (!EMAIL_ENABLED) {
        jsonError('Email verification is not configured. Please contact the administrator.');
    }
    requireEmailAllowance($email);

    $passwordHash = password_hash($password, PASSWORD_BCRYPT, ['cost' => BCRYPT_COST]);
    $existing = getUserByEmail($email);

    // Same response either way, so this can't be used to find out who has an account
    if ($existing) {
        requireSent(sendAccountExistsEmail($existing['email']));
    } else {
        $verificationCode = generateVerificationCode();
        storePendingRegistration($email, $passwordHash);
        storeVerificationCode($email, $verificationCode, 'registration', 15);
        requireSent(sendVerificationCodeEmail($email, $verificationCode));
    }

    // The account gets the password chosen in this browser, even if someone else
    // starts a sign-up for the same address in the meantime
    $_SESSION['pending'] = ['email' => $email, 'password_hash' => $passwordHash];

    echo json_encode([
        'success' => true,
        'message' => 'Verification code sent to your email',
        'email' => $email
    ]);
    exit;
}

// ============================================================================
// VERIFY - Step 2: Verify code and complete registration
// ============================================================================

if ($action === 'verify') {
    requireCsrf($input);

    $email = requireEmail($input);
    $pending = $_SESSION['pending'] ?? null;

    if (!$pending || strcasecmp($pending['email'], $email) !== 0) {
        jsonError('This sign-up has expired. Go back and start again.');
    }

    $verification = verifyCode($email, trim(textInput($input, 'code')), 'registration');
    if (!$verification['valid']) {
        jsonError($verification['error']);
    }

    try {
        $pdo = getDBConnection();

        // Create user account
        $userHash = md5($email);
        $stmt = $pdo->prepare("
            INSERT INTO users (email, password_hash, user_hash, email_verified, created_at)
            VALUES (:email, :password_hash, :user_hash, TRUE, NOW())
        ");

        $stmt->execute([
            ':email' => $email,
            ':password_hash' => $pending['password_hash'],
            ':user_hash' => $userHash
        ]);

        $userId = $pdo->lastInsertId();

        // Remove pending registration
        removePendingRegistration($email);

        $user = getUserByEmail($email);
        $token = startUserSession($user, ($input['keep'] ?? false) === true ? keepLogin($user['id']) : null);

        echo json_encode([
            'success' => true,
            'message' => 'Account created successfully',
            'csrf_token' => $token,
            'user' => [
                'email' => $email,
                'user_hash' => $userHash
            ]
        ]);

    } catch (PDOException $e) {
        error_log('Registration error: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['error' => 'Failed to create account. Please try again.']);
    }

    exit;
}

// ============================================================================
// RESEND - Resend verification code
// ============================================================================

if ($action === 'resend') {
    requireCsrf($input);

    $email = requireEmail($input);
    if (!allowTry('resend', $email, 1, 60)) {
        jsonError('Wait a minute before asking for another code.', 429);
    }
    requireEmailAllowance($email);

    if (getPendingRegistration($email)) {
        $verificationCode = generateVerificationCode();
        storeVerificationCode($email, $verificationCode, 'registration', 15);
        requireSent(sendVerificationCodeEmail($email, $verificationCode));
    } elseif ($existing = getUserByEmail($email)) {
        requireSent(sendAccountExistsEmail($existing['email']));
    }

    echo json_encode([
        'success' => true,
        'message' => "We\u{2019}ve sent another email."
    ]);
    exit;
}

// ============================================================================
// LOGIN
// ============================================================================

if ($action === 'login') {
    requireCsrf($input);

    $email = trim(textInput($input, 'email'));
    $password = textInput($input, 'password');

    if ($email === '' || $password === '') {
        jsonError('Email and password are required');
    }

    // 5 tries per address, and a wider limit per connection for guessing across accounts
    if (!allowTry('login-ip', $_SERVER['REMOTE_ADDR'] ?? '', 100, LOGIN_LOCKOUT_TIME)
        || !allowTry('login', $email, MAX_LOGIN_ATTEMPTS, LOGIN_LOCKOUT_TIME)) {
        jsonError('Too many login attempts. Please try again in 15 minutes.', 429);
    }

    // Check a password even if there's no account, so both cases take the same time
    $user = filter_var($email, FILTER_VALIDATE_EMAIL) ? getUserByEmail($email) : false;
    $hash = $user ? $user['password_hash'] : '$2y$10$7iYAAxetiTBi2aFBtA/9Oed9Ky8wkuQra.EBkLjjjZApundNSX8SG';

    if (!password_verify($password, $hash) || !$user) {
        jsonError('Invalid email or password');
    }

    clearTries('login', $email);

    // If this account's hash is at a different cost (e.g. made before the cost was
    // pinned), quietly bring it to the pinned cost now that we have the password.
    if (password_needs_rehash($user['password_hash'], PASSWORD_BCRYPT, ['cost' => BCRYPT_COST])) {
        try {
            getDBConnection()->prepare("UPDATE users SET password_hash = :h WHERE id = :id")
                ->execute([':h' => password_hash($password, PASSWORD_BCRYPT, ['cost' => BCRYPT_COST]), ':id' => $user['id']]);
        } catch (Exception $e) {
            error_log('Password rehash failed: ' . $e->getMessage());
        }
    }

    forgetLogin(); // whoever was remembered here before
    $token = startUserSession($user, ($input['keep'] ?? false) === true ? keepLogin($user['id']) : null);

    echo json_encode([
        'success' => true,
        'csrf_token' => $token,
        'user' => [
            'email' => $user['email'],
            'user_hash' => $user['user_hash']
        ]
    ]);
    exit;
}

// ============================================================================
// LOGOUT
// ============================================================================

if ($action === 'logout') {
    forgetLogin();
    endSession();
    echo json_encode(['success' => true]);
    exit;
}

// ============================================================================
// CHECK SESSION
// ============================================================================

if ($action === 'check') {
    if (isLoggedIn()) {
        echo json_encode([
            'loggedIn' => true,
            'user' => [
                'email' => $_SESSION['email'],
                'user_hash' => $_SESSION['user_hash']
            ],
            'kept' => !empty($_SESSION['kept']),
            'csrf_token' => csrfToken()
        ]);
    } else {
        echo json_encode(['loggedIn' => false]);
    }
    exit;
}

// ============================================================================
// KEEP ME LOGGED IN - change it later, from Settings
// ============================================================================

if ($action === 'keep') {
    requireLogin();
    requireCsrf($input);

    forgetLogin();
    $_SESSION['kept'] = false;
    if (($input['keep'] ?? false) === true) {
        $keepToken = keepLogin($_SESSION['user_id']);
        if ($keepToken === null) {
            jsonError('That didn’t work. Try again in a minute.', 500);
        }
        $_SESSION['kept'] = true;
        $_SESSION['csrf_token'] = hash_hmac('sha256', 'csrf', $keepToken);
    }

    echo json_encode(['success' => true, 'kept' => $_SESSION['kept'], 'csrf_token' => csrfToken()]);
    exit;
}

// ============================================================================
// FORGOT PASSWORD - Step 1: Send reset code
// ============================================================================

if ($action === 'forgot-password') {
    requireCsrf($input);

    $email = requireEmail($input);
    if (!EMAIL_ENABLED) {
        jsonError('Password reset is not available. Please contact the administrator.');
    }
    requireEmailAllowance($email);

    // Always the same answer, sent before the lookup, so neither the words nor the
    // timing give away whether there's an account
    echo json_encode([
        'success' => true,
        'message' => 'If an account exists with this email, a password reset code has been sent'
    ]);
    finishResponse();

    // Use the address on the account, never the one that was typed
    if ($user = getUserByEmail($email)) {
        $resetCode = generateVerificationCode();
        storeVerificationCode($user['email'], $resetCode, 'password_reset', 15);
        $emailResult = sendPasswordResetEmail($user['email'], $resetCode);
        if (!$emailResult['success']) {
            error_log('Failed to send password reset email: ' . $emailResult['error']);
        }
    }
    exit;
}

// ============================================================================
// VERIFY RESET CODE - Step 2: Verify the reset code
// ============================================================================

if ($action === 'verify-reset-code') {
    requireCsrf($input);

    $email = requireEmail($input);
    $code = trim(textInput($input, 'code'));

    // Verify the code
    $verification = verifyCode($email, $code, 'password_reset');

    if (!$verification['valid']) {
        echo json_encode(['error' => $verification['error']]);
        exit;
    }

    // Code is valid - generate a temporary token for the password reset form
    $resetToken = bin2hex(random_bytes(32));

    // Store the reset token temporarily (reuse verification code storage with short expiry)
    $stored = storeVerificationCode($email, $resetToken, 'reset_token', 15); // 15 minute window to set new password

    if (!$stored) {
        error_log("Failed to store reset_token for $email");
        http_response_code(500);
        echo json_encode(['error' => 'Failed to generate reset token. Please try again.']);
        exit;
    }

    echo json_encode([
        'success' => true,
        'message' => 'Code verified',
        'reset_token' => $resetToken
    ]);
    exit;
}

// ============================================================================
// RESET PASSWORD - Step 3: Set new password
// ============================================================================

if ($action === 'reset-password') {
    requireCsrf($input);

    $email = requireEmail($input);
    $resetToken = trim(textInput($input, 'reset_token'));
    $newPassword = textInput($input, 'new_password');
    requireNewPassword($newPassword);

    // Verify the reset token
    $verification = verifyCode($email, $resetToken, 'reset_token');

    if (!$verification['valid']) {
        // Log the specific error for debugging
        error_log("Password reset failed for $email: " . ($verification['error'] ?? 'Unknown error'));
        echo json_encode(['error' => 'Invalid or expired reset token. Please start over.']);
        exit;
    }

    // Find user
    $user = getUserByEmail($email);

    if (!$user) {
        echo json_encode(['error' => 'User not found']);
        exit;
    }

    try {
        // Update password
        $pdo = getDBConnection();
        $stmt = $pdo->prepare("
            UPDATE users
            SET password_hash = :password_hash
            WHERE email = :email
        ");

        $stmt->execute([
            ':password_hash' => password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => BCRYPT_COST]),
            ':email' => $email
        ]);

        // Clear all verification codes for this email
        clearVerificationCodes($email);
        clearTries('login', $email);
        forgetAllLogins($user['id']);

        echo json_encode([
            'success' => true,
            'message' => 'Password has been reset successfully'
        ]);

    } catch (PDOException $e) {
        error_log('Password reset error: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['error' => 'Failed to reset password. Please try again.']);
    }

    exit;
}

// ============================================================================
// RESEND RESET CODE
// ============================================================================

if ($action === 'resend-reset-code') {
    requireCsrf($input);

    $email = requireEmail($input);
    if (!allowTry('resend', $email, 1, 60)) {
        jsonError('Wait a minute before asking for another code.', 429);
    }
    requireEmailAllowance($email);

    // Always the same answer, sent before the lookup, so neither the words nor the
    // timing give away whether there's an account
    echo json_encode([
        'success' => true,
        'message' => 'If an account exists with this email, a new code is on its way.'
    ]);
    finishResponse();

    // Use the address on the account, never the one that was typed
    if ($user = getUserByEmail($email)) {
        $resetCode = generateVerificationCode();
        storeVerificationCode($user['email'], $resetCode, 'password_reset', 15);
        $emailResult = sendPasswordResetEmail($user['email'], $resetCode);
        if (!$emailResult['success']) {
            error_log('Failed to send password reset email: ' . $emailResult['error']);
        }
    }
    exit;
}

// ============================================================================
// GET CSRF TOKEN
// ============================================================================

if ($action === 'csrf') {
    echo json_encode(['csrf_token' => csrfToken()]);
    exit;
}

// Invalid action
http_response_code(400);
echo json_encode(['error' => 'Invalid action']);
