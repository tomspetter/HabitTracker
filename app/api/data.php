<?php
/**
 * Data API (MySQL Version with Encryption)
 *
 * Handles saving and loading habit data for authenticated users.
 * Uses MySQL database with server-side encryption for habit names.
 *
 * ENCRYPTION: Habit names are encrypted before storing in database and
 * decrypted when loading. This is transparent to the frontend.
 */

require_once __DIR__ . '/../config.php';

header('Content-Type: application/json');

requireLogin();

$userId = $_SESSION['user_id']; // User ID from MySQL database
$input = readJsonInput();
$action = $_GET['action'] ?? '';

// ============================================================================
// LOAD HABIT DATA
// ============================================================================

if ($action === 'load') {
    try {
        $pdo = getDBConnection();

        // Load habits for this user
        $stmt = $pdo->prepare("
            SELECT id, name_encrypted, color, schedule, sort_order
            FROM habits
            WHERE user_id = :user_id
            ORDER BY sort_order ASC
        ");
        $stmt->execute([':user_id' => $userId]);
        $habits = $stmt->fetchAll();

        // Decrypt habit names
        $decryptedHabits = [];
        foreach ($habits as $habit) {
            $decryptedName = decryptHabitName($habit['name_encrypted'], $userId);

            if ($decryptedName === false) {
                // Stop here. Saving replaces the whole list, so returning it without
                // this habit would delete the habit on the next save.
                error_log("Failed to decrypt habit ID {$habit['id']} for user $userId");
                http_response_code(500);
                echo json_encode(['success' => false, 'error' => 'Failed to load data']);
                exit;
            }

            $decryptedHabits[] = [
                'id' => (string)$habit['id'],
                'name' => $decryptedName,
                'color' => $habit['color'],
                'schedule' => unpackSchedule($habit['schedule'])
            ];
        }

        // Load habit entries
        // Format: { habitId: { "2025-01-15": true, "2025-01-16": true } }
        $habitData = [];

        if (!empty($decryptedHabits)) {
            $habitIds = array_column($decryptedHabits, 'id');
            $placeholders = implode(',', array_fill(0, count($habitIds), '?'));

            $stmt = $pdo->prepare("
                SELECT habit_id, date, completed
                FROM habit_entries
                WHERE habit_id IN ($placeholders)
            ");
            $stmt->execute($habitIds);
            $entries = $stmt->fetchAll();

            foreach ($entries as $entry) {
                $habitId = (string)$entry['habit_id'];
                $date = $entry['date'];
                $completed = (bool)$entry['completed'];

                if (!isset($habitData[$habitId])) {
                    $habitData[$habitId] = [];
                }

                $habitData[$habitId][$date] = $completed;
            }
        }

        // Return data in the format expected by frontend
        echo json_encode([
            'success' => true,
            'email' => $_SESSION['email'], // so a tab notices if another account logged in
            'data' => [
                'habits' => $decryptedHabits,
                'habitData' => (object)$habitData // Empty object if no data
            ]
        ]);

    } catch (Exception $e) {
        error_log('Error loading habit data: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to load data']);
    }

    exit;
}

// ============================================================================
// CHANGE HABIT DATA
// The browser sends only what changed, never its whole copy, so a tab that is
// behind can't undo what another device did. Sending a change twice is harmless.
// ============================================================================

/**
 * Apply checked changes in order. $newIds links the browser's names for new habits
 * to their real IDs. Returns [$newIds, whether something didn't fit any more, whether
 * the account is full].
 */
function applyChanges($pdo, $userId, $changes, $newIds) {
    $stmt = $pdo->prepare("SELECT id FROM habits WHERE user_id = ? ORDER BY sort_order, id");
    $stmt->execute([$userId]);
    $own = array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)); // only ever touch these
    $behind = false;
    $full = false;
    $ticks = [];

    foreach ($changes as $change) {
        $type = $change['type'];

        if ($type === 'add') {
            if (isset($newIds[$change['habit']])) {
                continue; // sent before, but the answer never arrived
            }
            if (count($own) >= MAX_HABITS) {
                $behind = true;
                continue;
            }
            $pdo->prepare("
                INSERT INTO habits (user_id, name_encrypted, color, schedule, sort_order)
                SELECT ?, ?, ?, ?, COALESCE(MAX(sort_order), -1) + 1 FROM habits WHERE user_id = ?
            ")->execute([$userId, encryptHabitName($change['name'], $userId), $change['color'],
                packSchedule(withDays(null, '', $change['days'] ?? EVERY_DAY)), $userId]);
            $own[] = $newIds[$change['habit']] = (string)$pdo->lastInsertId();
            continue;
        }

        if ($type === 'order') {
            $wanted = array_map(function ($id) use ($newIds) {
                return $newIds[$id] ?? (string)$id;
            }, $change['habits']);
            // Habits this browser doesn't know about go last
            $own = array_values(array_unique(array_merge(array_intersect($wanted, $own), $own)));
            $stmt = $pdo->prepare("UPDATE habits SET sort_order = ? WHERE id = ? AND user_id = ?");
            foreach ($own as $index => $id) {
                $stmt->execute([$index, $id, $userId]);
            }
            continue;
        }

        $id = $newIds[$change['habit']] ?? (string)$change['habit'];
        if (!in_array($id, $own, true)) {
            $behind = true; // deleted on another device
            continue;
        }

        if ($type === 'tick') {
            $ticks["$id $change[date]"] = [$id, $change['date'], $change['done']];
        } elseif ($type === 'edit') {
            if (isset($change['name'])) {
                $pdo->prepare("UPDATE habits SET name_encrypted = ? WHERE id = ? AND user_id = ?")
                    ->execute([encryptHabitName($change['name'], $userId), $id, $userId]);
            }
            if (isset($change['color'])) {
                $pdo->prepare("UPDATE habits SET color = ? WHERE id = ? AND user_id = ?")
                    ->execute([$change['color'], $id, $userId]);
            }
            if (isset($change['days'])) {
                $stmt = $pdo->prepare("SELECT schedule FROM habits WHERE id = ?");
                $stmt->execute([$id]);
                $schedule = withDays(unpackSchedule($stmt->fetchColumn()), $change['from'], $change['days']);
                $pdo->prepare("UPDATE habits SET schedule = ? WHERE id = ? AND user_id = ?")
                    ->execute([packSchedule($schedule), $id, $userId]);
            }
        } elseif ($type === 'delete') {
            // Its ticked days go too, through ON DELETE CASCADE
            $pdo->prepare("DELETE FROM habits WHERE id = ? AND user_id = ?")->execute([$id, $userId]);
            $own = array_values(array_diff($own, [$id]));
        }
    }

    // Look first, then write only real differences: that locks far fewer rows
    $rows = [];
    $find = $pdo->prepare("SELECT id FROM habit_entries WHERE habit_id = ? AND date = ? AND completed = TRUE");
    foreach ($ticks as [$id, $date, $done]) {
        if (!in_array($id, $own, true)) {
            continue; // deleted later in this same list
        }
        $find->execute([$id, $date]);
        $entry = $find->fetchColumn();
        if ($done && !$entry) {
            $rows[] = [$id, $date];
        } elseif (!$done && $entry) {
            $pdo->prepare("DELETE FROM habit_entries WHERE id = ?")->execute([$entry]);
        }
    }
    if ($rows) {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM habit_entries e JOIN habits h ON h.id = e.habit_id WHERE h.user_id = ?");
        $stmt->execute([$userId]);
        $room = max(0, MAX_ENTRIES - (int)$stmt->fetchColumn());
        // Never make room by deleting. What doesn't fit is left out, and the app says so.
        $full = count($rows) > $room;
        insertEntries($pdo, array_slice($rows, 0, $room));
    }

    return [$newIds, $behind || $full, $full];
}

if ($action === 'change') {
    requireCsrf($input);

    $changes = $input['changes'] ?? null;
    if ($problem = changesProblem($changes)) {
        jsonError($problem, 400);
    }

    // Finish even if the page closes, so a new habit's ID is always remembered
    ignore_user_abort(true);

    try {
        [$newIds, $behind, $full] = changeHabits($userId, function ($pdo) use ($userId, $changes) {
            return applyChanges($pdo, $userId, $changes, $_SESSION['new_habits'] ?? []);
        });
        $_SESSION['new_habits'] = array_slice($newIds, -50, null, true);

        echo json_encode([
            'success' => true,
            'newIds' => (object)$newIds,
            'behind' => $behind,
            'limit' => $full ? MAX_ENTRIES : null
        ]);
    } catch (Exception $e) {
        error_log('Error saving habit data: ' . $e->getMessage());
        jsonError('Failed to save data', 500);
    }

    exit;
}

// Before 2.0.1 the app sent its whole copy here, which wiped changes from other
// devices. Tabs still open from then have to be refreshed.
if ($action === 'save') {
    jsonError('ChainOfDots has been updated. Refresh this page to carry on.', 409);
}

// ============================================================================
// EXPORT HABIT DATA
// ============================================================================

if ($action === 'export') {
    try {
        $pdo = getDBConnection();
        $format = $_GET['format'] ?? 'json';

        // Load habits
        $stmt = $pdo->prepare("
            SELECT id, name_encrypted, color, schedule
            FROM habits
            WHERE user_id = :user_id
            ORDER BY sort_order ASC
        ");
        $stmt->execute([':user_id' => $userId]);
        $habits = $stmt->fetchAll();

        // Decrypt habit names
        $decryptedHabits = [];
        foreach ($habits as $habit) {
            $decryptedName = decryptHabitName($habit['name_encrypted'], $userId);

            if ($decryptedName === false) {
                error_log("Failed to decrypt habit ID {$habit['id']} for user $userId during export");
                continue;
            }

            $decryptedHabits[] = [
                'id' => (string)$habit['id'],
                'name' => $decryptedName,
                'color' => $habit['color'],
                'schedule' => unpackSchedule($habit['schedule'])
            ];
        }

        // Load habit entries
        $habitData = [];
        if (!empty($decryptedHabits)) {
            $habitIds = array_column($habits, 'id');
            $placeholders = implode(',', array_fill(0, count($habitIds), '?'));

            $stmt = $pdo->prepare("
                SELECT habit_id, date, completed
                FROM habit_entries
                WHERE habit_id IN ($placeholders)
                ORDER BY date ASC
            ");
            $stmt->execute($habitIds);
            $entries = $stmt->fetchAll();

            foreach ($entries as $entry) {
                $habitId = (string)$entry['habit_id'];
                $date = $entry['date'];
                $completed = (bool)$entry['completed'];

                if (!isset($habitData[$habitId])) {
                    $habitData[$habitId] = [];
                }

                $habitData[$habitId][$date] = $completed;
            }
        }

        // Stop a habit name like "=cmd|..." from running as a formula when the CSV
        // is opened in Excel or Sheets (CSV / formula injection).
        $csvSafe = function ($value) {
            $value = (string)$value;
            if ($value !== '' && strpos("=+-@\t\r", $value[0]) !== false) {
                return "'" . $value;
            }
            return $value;
        };

        if ($format === 'csv') {
            // Export as CSV, with paused habits last. Restoring one keeps the first six
            // active, because CSV has no room for pauses.
            $paused = array_filter($decryptedHabits, function ($habit) { return isPaused($habit['schedule']); });
            $decryptedHabits = array_merge(array_diff_key($decryptedHabits, $paused), $paused);
            $csvData = [];
            $csvData[] = ['Habit ID', 'Habit Name', 'Date', 'Completed'];

            foreach ($decryptedHabits as $habit) {
                $habitId = $habit['id'];
                $habitName = $habit['name'];
                $dates = $habitData[$habitId] ?? [];

                foreach ($dates as $date => $completed) {
                    if ($completed) {
                        $csvData[] = [$habitId, $csvSafe($habitName), $date, 'true'];
                    }
                }
            }

            // Convert to CSV string
            $output = fopen('php://temp', 'r+');
            foreach ($csvData as $row) {
                fputcsv($output, $row);
            }
            rewind($output);
            $csvContent = stream_get_contents($output);
            fclose($output);

            // Set headers for CSV download
            header('Content-Description: File Transfer');
            header('Content-Type: text/csv');
            header('Content-Disposition: attachment; filename="habit-tracker-backup-' . date('Y-m-d') . '.csv"');
            header('Content-Length: ' . strlen($csvContent));
            header('Pragma: public');

            echo $csvContent;

        } else {
            // Export as JSON (default)
            $data = [
                'habits' => $decryptedHabits,
                'habitData' => $habitData,
                'exportDate' => date('Y-m-d H:i:s')
            ];

            $jsonContent = json_encode($data, JSON_PRETTY_PRINT);

            header('Content-Description: File Transfer');
            header('Content-Type: application/json');
            header('Content-Disposition: attachment; filename="habit-tracker-backup-' . date('Y-m-d') . '.json"');
            header('Content-Length: ' . strlen($jsonContent));
            header('Pragma: public');

            echo $jsonContent;
        }

    } catch (Exception $e) {
        error_log('Error exporting data: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to export data']);
    }

    exit;
}

// ============================================================================
// IMPORT HABIT DATA
// ============================================================================

if ($action === 'import') {
    requireCsrf($input);

    // Get imported data
    $importedData = $input['data'] ?? null;

    if (!is_array($importedData)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Invalid data format']);
        exit;
    }

    // Validate structure
    if (!isset($importedData['habits']) || !isset($importedData['habitData'])) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Invalid data structure']);
        exit;
    }

    if (!$importedData['habits']) {
        jsonError('This file has no habits in it', 400);
    }
    if ($problem = habitDataProblem($importedData['habits'], $importedData['habitData'])) {
        jsonError($problem, 400);
    }

    try {
        changeHabits($userId, function ($pdo) use ($userId, $importedData) {
            // Delete all existing data for this user
            $pdo->prepare("DELETE FROM habits WHERE user_id = :user_id")
                ->execute([':user_id' => $userId]);

            // Insert imported habits with encryption
            $habitIdMap = [];
            $insertStmt = $pdo->prepare("
                INSERT INTO habits (user_id, name_encrypted, color, schedule, sort_order)
                VALUES (:user_id, :name_encrypted, :color, :schedule, :sort_order)
            ");

            foreach ($importedData['habits'] as $index => $habit) {
                $oldId = $habit['id'];
                $habitName = $habit['name'];
                $color = $habit['color'] ?? 'blue';

                // Encrypt habit name
                $encryptedName = encryptHabitName($habitName, $userId);

                $insertStmt->execute([
                    ':user_id' => $userId,
                    ':name_encrypted' => $encryptedName,
                    ':color' => $color,
                    ':schedule' => packSchedule($habit['schedule'] ?? null),
                    ':sort_order' => $index
                ]);

                $newId = $pdo->lastInsertId();
                $habitIdMap[$oldId] = $newId;
            }

            // Insert habit entries
            $rows = [];
            foreach ($importedData['habitData'] as $oldHabitId => $dates) {
                $newHabitId = $habitIdMap[$oldHabitId] ?? null;

                if (!$newHabitId) {
                    continue; // Skip if habit wasn't imported
                }

                foreach ($dates as $date => $completed) {
                    if ($completed) {
                        $rows[] = [$newHabitId, $date];
                    }
                }
            }
            insertEntries($pdo, $rows);
        });

        echo json_encode([
            'success' => true,
            'message' => 'Data imported successfully'
        ]);

    } catch (Exception $e) {
        error_log('Error importing data: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to import data']);
    }

    exit;
}

// Invalid action
http_response_code(400);
echo json_encode(['success' => false, 'error' => 'Invalid action']);
