<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/reporting.php';
try {
    \Vladlin\api_guard(['GET', 'POST'], ['days', 'event', 'limit', 'before']);
    $body = $_SERVER['REQUEST_METHOD'] === 'POST' ? \Vladlin\request_body() : null;
    $db = \Vladlin\database();
    if ($_SERVER['REQUEST_METHOD'] === 'POST') \Vladlin\respond(\Vladlin\ingest($db, $body));
    if ($_SERVER['REQUEST_METHOD'] === 'GET') \Vladlin\respond(\Vladlin\event_listing($db));
    header('Allow: GET, POST');
    \Vladlin\respond(['error' => 'Method not allowed.'], 405);
} catch (InvalidArgumentException $error) {
    \Vladlin\respond(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('Vladlin event API: ' . get_class($error));
    \Vladlin\respond(['error' => 'Analytics is temporarily unavailable.'], 503);
}
