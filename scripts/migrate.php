<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/app/analytics.php';
try {
    $db = \Vladlin\database();
    $lock = 'vladlin:' . substr(hash('sha256', \Vladlin\config()['DB_NAME']), 0, 32);
    $query = $db->prepare('SELECT GET_LOCK(?, 10)');
    $query->execute([$lock]);
    if ((int) $query->fetchColumn() !== 1) throw new RuntimeException('Migration lock unavailable.');
    try {
        $db->exec('CREATE TABLE IF NOT EXISTS schema_migrations (
            name VARCHAR(128) PRIMARY KEY, checksum CHAR(64) NOT NULL,
            applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        foreach (glob(dirname(__DIR__) . '/database/*.sql') as $file) {
            $name = basename($file);
            $checksum = hash_file('sha256', $file);
            $query = $db->prepare('SELECT checksum FROM schema_migrations WHERE name = ?');
            $query->execute([$name]);
            $stored = $query->fetchColumn();
            if ($stored !== false) {
                if (!hash_equals($stored, $checksum)) throw new RuntimeException('Applied migration changed: ' . $name);
                echo 'Already applied: ' . $name . PHP_EOL;
                continue;
            }
            // MySQL DDL commits implicitly; each migration must be restartable.
            $db->exec(file_get_contents($file));
            $query = $db->prepare('INSERT INTO schema_migrations (name, checksum) VALUES (?, ?)');
            $query->execute([$name, $checksum]);
            echo 'Applied: ' . $name . PHP_EOL;
        }
        $pending = $db->query("SELECT id FROM sessions WHERE JSON_EXTRACT(summary, '$.activity_days') IS NULL
            OR id IN (SELECT DISTINCT session_id FROM events
                WHERE event_name IN ('engagement_update', 'meo_coding_update') AND credited_ms IS NULL)")->fetchAll();
        foreach ($pending as $row) {
            $db->beginTransaction();
            try {
                $lockSession = $db->prepare('SELECT id FROM sessions WHERE id = ? FOR UPDATE');
                $lockSession->execute([$row['id']]);
                \Vladlin\credit_session_time($db, (int)$row['id']);
                $summary = \Vladlin\session_summary($db, (int)$row['id']);
                $update = $db->prepare('UPDATE sessions SET summary = ? WHERE id = ?');
                $update->execute([json_encode($summary), $row['id']]);
                $db->commit();
            } catch (Throwable $error) {
                if ($db->inTransaction()) $db->rollBack();
                throw $error;
            }
        }
        if ($pending) echo 'Refreshed verified time and activity days: ' . count($pending) . ' sessions' . PHP_EOL;
    } finally {
        $query = $db->prepare('SELECT RELEASE_LOCK(?)');
        $query->execute([$lock]);
    }
} catch (Throwable $error) {
    fwrite(STDERR, 'Migration failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}
