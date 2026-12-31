<?php
/**
 * Email Service
 *
 * Handles sending emails via Brevo API
 */

// Load email configuration if it exists
if (file_exists(__DIR__ . '/email_config.php')) {
    require_once __DIR__ . '/email_config.php';
} else {
    // Email features disabled if config doesn't exist
    if (!defined('EMAIL_ENABLED')) {
        define('EMAIL_ENABLED', false);
    }
}

/**
 * Send email via Brevo API
 *
 * @param string $to Recipient email address
 * @param string $toName Recipient name
 * @param string $subject Email subject
 * @param string $htmlContent HTML email content
 * @param string|null $textContent Plain text email content (optional)
 * @return array Response with 'success' boolean and 'message' or 'error'
 */
function sendEmail($to, $toName, $subject, $htmlContent, $textContent = null) {
    // Check if email is enabled
    if (!EMAIL_ENABLED) {
        return [
            'success' => false,
            'error' => 'Email functionality is disabled'
        ];
    }

    // Validate email configuration
    if (!defined('BREVO_API_KEY') || BREVO_API_KEY === 'your-brevo-api-key-here') {
        return [
            'success' => false,
            'error' => 'Email not configured. Please set up email_config.php'
        ];
    }

    // Prepare email data
    $emailData = [
        'sender' => [
            'name' => EMAIL_FROM_NAME,
            'email' => EMAIL_FROM_ADDRESS
        ],
        'to' => [
            [
                'email' => $to
            ]
        ],
        'subject' => $subject,
        'htmlContent' => $htmlContent
    ];

    // Only add name if it's not empty
    if (!empty($toName)) {
        $emailData['to'][0]['name'] = $toName;
    }

    // Add plain text content if provided
    if ($textContent) {
        $emailData['textContent'] = $textContent;
    }

    // Send via Brevo API
    $ch = curl_init();

    curl_setopt_array($ch, [
        CURLOPT_URL => BREVO_API_URL,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'accept: application/json',
            'api-key: ' . BREVO_API_KEY,
            'content-type: application/json'
        ],
        CURLOPT_POSTFIELDS => json_encode($emailData)
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);

    // Handle response
    if ($error) {
        return [
            'success' => false,
            'error' => 'cURL error: ' . $error
        ];
    }

    if ($httpCode >= 200 && $httpCode < 300) {
        return [
            'success' => true,
            'message' => 'Email sent successfully',
            'response' => json_decode($response, true)
        ];
    } else {
        $responseData = json_decode($response, true);
        return [
            'success' => false,
            'error' => 'Brevo API error (HTTP ' . $httpCode . '): ' . ($responseData['message'] ?? 'Unknown error'),
            'response' => $responseData
        ];
    }
}

/**
 * Send verification code email (6-digit code)
 *
 * @param string $email User's email address
 * @param string $verificationCode 6-digit verification code
 * @return array Response from sendEmail()
 */
function sendVerificationCodeEmail($email, $verificationCode) {
    $htmlContent = '
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #ff6b35; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
        .content { background-color: #f6f8fa; padding: 30px; border-radius: 0 0 5px 5px; text-align: center; }
        .code-box { background-color: #white; border: 2px dashed #ff6b35; padding: 20px; margin: 30px 0; border-radius: 8px; }
        .code { font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #ff6b35; font-family: "Courier New", monospace; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        .warning { background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 12px; margin: 20px 0; text-align: left; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>' . APP_NAME . '</h1>
        </div>
        <div class="content">
            <h2>Verify Your Email Address</h2>
            <p>Thanks for signing up for ' . APP_NAME . '!</p>
            <p>Enter this verification code to complete your registration:</p>
            <div class="code-box">
                <div class="code">' . htmlspecialchars($verificationCode) . '</div>
            </div>
            <p style="color: #666; font-size: 14px;">This code will expire in 15 minutes.</p>
            <div class="warning">
                <strong>Security Notice:</strong> If you didn\'t create this account, you can safely ignore this email.
            </div>
        </div>
        <div class="footer">
            <p>&copy; ' . date('Y') . ' ' . APP_NAME . ' • <a href="' . APP_URL . '">Visit Website</a> • <a href="https://chainofdots.com/privacy.html">Privacy Policy</a></p>
        </div>
    </div>
</body>
</html>';

    $textContent = "Welcome to " . APP_NAME . "!\n\n"
        . "Your verification code is: " . $verificationCode . "\n\n"
        . "Enter this code on the verification page to complete your registration.\n\n"
        . "This code will expire in 15 minutes.\n\n"
        . "If you didn't create this account, you can safely ignore this email.\n\n"
        . "Best regards,\n"
        . APP_NAME . " Team\n\n"
        . "---\n"
        . "Privacy Policy: https://chainofdots.com/privacy.html";

    return sendEmail($email, '', 'Verify your ' . APP_NAME . ' account', $htmlContent, $textContent);
}

/**
 * Sent when someone signs up with an address that already has an account.
 * The sign-up screen looks the same either way, so it can't be used to find out
 * who has an account.
 */
function sendAccountExistsEmail($email) {
    $lines = [
        'Someone, hopefully you, tried to sign up for ' . APP_NAME . ' with this email address. You already have an account, so there\'s nothing to set up.',
        'Log in at ' . APP_URL . '. If you\'ve forgotten your password, choose "Forgot your password?" on the log in screen.',
        'If this wasn\'t you, you can ignore this email. Nothing has changed.',
    ];
    $html = '<!DOCTYPE html><html><body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">'
        . '<h2>You already have an account</h2><p>' . implode('</p><p>', array_map('htmlspecialchars', $lines)) . '</p></body></html>';
    return sendEmail($email, '', 'You already have a ' . APP_NAME . ' account', $html, implode("\n\n", $lines));
}

/**
 * Send password reset code email (6-digit code)
 *
 * @param string $email User's email address
 * @param string $resetCode 6-digit reset code
 * @return array Response from sendEmail()
 */
function sendPasswordResetEmail($email, $resetCode) {

    $htmlContent = '
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #ff6b35; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
        .content { background-color: #f6f8fa; padding: 30px; border-radius: 0 0 5px 5px; text-align: center; }
        .code-box { background-color: white; border: 2px dashed #ff6b35; padding: 20px; margin: 30px 0; border-radius: 8px; }
        .code { font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #ff6b35; font-family: "Courier New", monospace; }
        .warning { background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 12px; margin: 20px 0; text-align: left; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>' . APP_NAME . '</h1>
        </div>
        <div class="content">
            <h2>Reset Your Password</h2>
            <p>We received a request to reset your password.</p>
            <p>Enter this code to create a new password:</p>
            <div class="code-box">
                <div class="code">' . htmlspecialchars($resetCode) . '</div>
            </div>
            <p style="color: #666; font-size: 14px;">This code will expire in 15 minutes.</p>
            <div class="warning">
                <strong>Security Notice:</strong> If you didn\'t request this password reset, please ignore this email and ensure your account is secure.
            </div>
        </div>
        <div class="footer">
            <p>&copy; ' . date('Y') . ' ' . APP_NAME . ' • <a href="' . APP_URL . '">Visit Website</a> • <a href="https://chainofdots.com/privacy.html">Privacy Policy</a></p>
        </div>
    </div>
</body>
</html>';

    $textContent = "Password Reset Request\n\n"
        . "We received a request to reset your password.\n\n"
        . "Your reset code is: " . $resetCode . "\n\n"
        . "Enter this code on the password reset page to create a new password.\n\n"
        . "This code will expire in 15 minutes.\n\n"
        . "If you didn't request this password reset, please ignore this email and ensure your account is secure.\n\n"
        . "Best regards,\n"
        . APP_NAME . " Team\n\n"
        . "---\n"
        . "Privacy Policy: https://chainofdots.com/privacy.html";

    return sendEmail($email, '', 'Reset your ' . APP_NAME . ' password', $htmlContent, $textContent);
}

/**
 * The daily reminder, for people who asked for it. It never says anything about
 * their habits.
 *
 * @param string $email User's email address
 * @param string $stopToken Turns the reminders off without logging in
 * @return array Response from sendEmail()
 */
function sendReminderEmail($email, $stopToken) {
    // APP_URL can be the website, so APP_LINK is where the app itself is
    $app = rtrim(defined('APP_LINK') ? APP_LINK : APP_URL, '/') . '/';
    $stop = $app . 'reminders.php?stop=' . $stopToken;

    $htmlContent = '<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin: 0; padding: 24px 12px; background: #fafaff; font-family: Arial, sans-serif; line-height: 1.6; color: #1d1a4b;">
    <div style="max-width: 480px; margin: 0 auto; padding: 32px 24px; background: #ffffff; border-radius: 20px; text-align: center;">
        <h1 style="margin: 0 0 8px; font-size: 26px; line-height: 1.25;">Time to add today’s dot</h1>
        <p style="margin: 0 0 24px; font-size: 16px;">You still have something to tick off today.</p>
        <p style="margin: 0;"><a href="' . htmlspecialchars($app) . '" style="display: inline-block; padding: 14px 28px; border-radius: 14px; background: #1d1a4b; color: #ffffff; font-size: 16px; font-weight: bold; text-decoration: none;">Open ' . APP_NAME . '</a></p>
    </div>
    <p style="max-width: 480px; margin: 20px auto 0; font-size: 13px; text-align: center; color: #56538a;">You get this because you turned on reminders in ' . APP_NAME . '.<br><a href="' . htmlspecialchars($stop) . '" style="color: #56538a;">Turn off reminders</a> &nbsp;•&nbsp; <a href="https://chainofdots.com/privacy.html" style="color: #56538a;">Privacy Policy</a></p>
</body>
</html>';

    $textContent = "Time to add today's dot\n\n"
        . "You still have something to tick off today.\n\n"
        . "Open " . APP_NAME . ": " . $app . "\n\n"
        . "---\n"
        . "You get this because you turned on reminders in " . APP_NAME . ".\n"
        . "Turn off reminders: " . $stop . "\n"
        . "Privacy Policy: https://chainofdots.com/privacy.html";

    return sendEmail($email, '', 'Time to add today’s dot', $htmlContent, $textContent);
}

/**
 * Warns someone that their unused account will be deleted.
 *
 * @param string $email User's email address
 * @param string $deleteOn The date, as YYYY-MM-DD
 * @param bool $last True for the second letter, 7 days before
 * @return array Response from sendEmail()
 */
function sendUnusedAccountEmail($email, $deleteOn, $last) {
    $app = rtrim(defined('APP_LINK') ? APP_LINK : APP_URL, '/') . '/';
    $date = date('F j, Y', strtotime($deleteOn));
    $from = defined('LETTERS_FROM') && LETTERS_FROM !== '' ? LETTERS_FROM : APP_NAME;
    $button = 'Keep my account';

    if ($last) {
        $subject = 'Last reminder: your ' . APP_NAME . " account will be deleted on $date";
        $lines = [
            'Hello,',
            'Your ' . APP_NAME . " account and habits will be deleted in 7 days, on **$date**, because you haven’t used it for over a year. This can’t be undone.",
            'To keep everything, log in before then.',
            $button,
            'If you’re finished with it, you don’t need to do anything. This is the last email you’ll get from me.',
            $from,
        ];
    } else {
        $subject = 'Your ' . APP_NAME . " account will be deleted on $date";
        $lines = [
            'Hello,',
            'You haven’t used ' . APP_NAME . " for 12 months. I don’t keep people’s data longer than they need it, so your account and habits will be deleted on **$date**.",
            '**Want to keep it?** Log in before then. That’s all you need to do.',
            $button,
            'Forgotten your password? Choose “Forgot your password?” on the log in screen.',
            '**Finished with it?** You don’t need to do anything. If you’d like a copy of your habits, log in before that date and choose “Download a copy” in Settings. Logging in also keeps your account, so delete it there afterwards if you don’t want it.',
            'Thanks for giving ' . APP_NAME . ' a try.',
            $from,
        ];
    }

    $html = '';
    $text = '';
    foreach ($lines as $line) {
        if ($line === $button) {
            $html .= '<p style="margin: 0 0 20px;"><a href="' . htmlspecialchars($app) . '" style="display: inline-block; padding: 14px 28px; border-radius: 14px; background: #1d1a4b; color: #ffffff; font-weight: bold; text-decoration: none;">' . $button . '</a></p>';
            $text .= "$button: $app\n\n";
        } else {
            $html .= '<p style="margin: 0 0 20px;">' . preg_replace('/\*\*(.+?)\*\*/', '<strong>$1</strong>', htmlspecialchars($line)) . '</p>';
            $text .= str_replace('**', '', $line) . "\n\n";
        }
    }
    $htmlContent = '<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin: 0; padding: 24px 12px; background: #fafaff; font-family: Arial, sans-serif; font-size: 16px; line-height: 1.6; color: #1d1a4b;">
    <div style="max-width: 520px; margin: 0 auto; padding: 32px 24px 12px; background: #ffffff; border-radius: 20px;">' . $html . '</div>
    <p style="margin: 20px auto 0; font-size: 13px; text-align: center;"><a href="https://chainofdots.com/privacy.html" style="color: #56538a;">Privacy Policy</a></p>
</body>
</html>';

    return sendEmail($email, '', $subject, $htmlContent, $text . "---\nPrivacy Policy: https://chainofdots.com/privacy.html");
}

/** Tells whoever runs the app that reminders are getting close to the daily limit. */
function sendReminderAlert($email, $sent) {
    $lines = [
        "$sent reminders went out in the last 24 hours. The limit is " . MAX_REMINDERS_A_DAY . " a day.",
        "After that, extra reminders are skipped for the day. Codes for sign-up and passwords still go out.",
        "It may be time to move reminders to a bigger email plan or another service. You'll get this at most once every 30 days.",
    ];
    $html = '<!DOCTYPE html><html lang="en"><body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1d1a4b;"><p>'
        . implode('</p><p>', array_map('htmlspecialchars', $lines)) . '</p></body></html>';
    return sendEmail($email, '', APP_NAME . " sent $sent reminders in a day", $html, implode("\n\n", $lines));
}

/** Any other call to Brevo's email API. Returns [HTTP status, decoded answer]. */
function brevoRequest($method, $path) {
    $ch = curl_init(preg_replace('#/email$#', '', BREVO_API_URL) . $path);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => ['accept: application/json', 'api-key: ' . BREVO_API_KEY],
    ]);
    $response = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$status, json_decode((string)$response, true) ?: []];
}
