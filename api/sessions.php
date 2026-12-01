<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/reporting.php';
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    \Vladlin\respond(['error' => 'Method not allowed.'], 405);
}
try {
    \Vladlin\api_guard(['GET'], ['days', 'session', 'before']); \Vladlin\respond(\Vladlin\session_listing(\Vladlin\database())); }
catch (InvalidArgumentException $error) { \Vladlin\respond(['error' => $error->getMessage()], 422); }
catch (Throwable $error) {
    error_log('Vladlin session API: ' . get_class($error));
    \Vladlin\respond(['error' => 'Sessions are temporarily unavailable.'], 503);
}
