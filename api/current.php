<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/analytics.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    \Vladlin\respond(['error' => 'Method not allowed.'], 405);
}
try {
    \Vladlin\api_guard(['POST'], []);
    $body = \Vladlin\request_body();
    if (array_diff(array_keys($body), ['visitor', 'session', 'document']) || !\Vladlin\uuid($body['visitor'] ?? null)
        || !\Vladlin\uuid($body['session'] ?? null)
        || (array_key_exists('document', $body) && !\Vladlin\uuid($body['document']))) \Vladlin\respond(['error' => 'Invalid session.'], 422);
    $db = \Vladlin\database();
    $db->beginTransaction();
    $query = $db->prepare('SELECT s.id FROM sessions s JOIN visitors v ON v.id = s.visitor_id
        WHERE s.session_key = ? AND v.visitor_key = ?');
    $query->execute([$body['session'], $body['visitor']]);
    $id = $query->fetchColumn();
    $current = $id === false ? null : \Vladlin\current_session($db, (int)$id, $body['document'] ?? null);
    $db->commit();
    \Vladlin\respond(['current' => $current]);
} catch (InvalidArgumentException $error) {
    \Vladlin\respond(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    \Vladlin\respond(['error' => 'Current session is temporarily unavailable.'], 503);
}
