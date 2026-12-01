<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/reporting.php';
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    \Vladlin\respond(['error' => 'Method not allowed.'], 405);
}
try {
    \Vladlin\api_guard(['GET'], ['days']); \Vladlin\respond(\Vladlin\report(\Vladlin\database())); }
catch (InvalidArgumentException $error) { \Vladlin\respond(['error' => $error->getMessage()], 422); }
catch (Throwable $error) {
    error_log('Vladlin report API: ' . get_class($error));
    \Vladlin\respond(['error' => 'Analytics is temporarily unavailable.'], 503);
}
