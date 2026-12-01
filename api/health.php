<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/analytics.php';
try {
    \Vladlin\api_guard(['GET', 'HEAD']);
    \Vladlin\database()->query('SELECT 1')->fetchColumn();
    if ($_SERVER['REQUEST_METHOD'] === 'HEAD') {
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        exit;
    }
    \Vladlin\respond(['status' => 'ok', 'database' => 'connected']);
} catch (Throwable $error) {
    \Vladlin\respond(['status' => 'unavailable'], 503);
}
