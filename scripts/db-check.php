<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/app/bootstrap.php';
try {
    $pdo = \Vladlin\database();
    $details = $pdo->query('SELECT VERSION() AS version, DATABASE() AS database_name,
        @@session.time_zone AS timezone, @@character_set_connection AS charset')->fetch();
    echo json_encode(['status' => 'ok', 'php' => PHP_VERSION, 'mysql' => $details],
        JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, "Database check failed. Verify the private .env and database availability.\n");
    exit(1);
}
