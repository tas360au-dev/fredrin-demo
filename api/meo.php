<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/reporting.php';
if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    \Vladlin\respond(['error' => 'Method not allowed.'], 405);
}
try {
    \Vladlin\api_guard(['GET', 'POST'], []);
    $body = $_SERVER['REQUEST_METHOD'] === 'POST' ? \Vladlin\request_body() : [];
    if ($body && (array_diff(array_keys($body), ['visitor', 'session', 'document'])
        || !\Vladlin\uuid($body['visitor'] ?? null) || !\Vladlin\uuid($body['session'] ?? null)
        || !\Vladlin\uuid($body['document'] ?? null))) {
        \Vladlin\respond(['error' => 'Invalid session.'], 422);
    }
    $db = \Vladlin\database();
    $db->beginTransaction();
    $row = $db->query("SELECT COUNT(*) AS sessions,
        COALESCE(SUM(CAST(summary->>'$.meo_coding_ms' AS UNSIGNED)), 0) AS coding_ms,
        COALESCE(SUM(CAST(summary->>'$.meo' AS UNSIGNED)), 0) AS pets,
        COUNT(DISTINCT CASE WHEN CAST(summary->>'$.meo' AS UNSIGNED) > 0 THEN visitor_id END) AS admirers,
        COALESCE(SUM(CASE WHEN CAST(summary->>'$.meo' AS UNSIGNED) >= 10 THEN 1 ELSE 0 END), 0) AS conversion_sessions
        FROM sessions WHERE CAST(summary->>'$.events' AS UNSIGNED) > 0")->fetch();
    $clock = null;
    if ($body) {
        $query = $db->prepare('SELECT s.id FROM sessions s JOIN visitors v ON v.id = s.visitor_id
            WHERE s.session_key = ? AND v.visitor_key = ?');
        $query->execute([$body['session'], $body['visitor']]);
        $id = $query->fetchColumn();
        if ($id !== false) $clock = \Vladlin\meo_session_clock($db, (int)$id, $body['document']);
    }
    $db->commit();
    $sessions = (int)$row['sessions'];
    $coding = (int)$row['coding_ms'];
    $pets = (int)$row['pets'];
    \Vladlin\respond(['coding_ms' => $coding, 'pets' => $pets, 'admirers' => (int)$row['admirers'],
        'distractions_per_minute' => $coding > 0 ? $pets * 60000 / $coding : null,
        'conversion_sessions' => (int)$row['conversion_sessions'],
        'conversion_rate' => $sessions > 0 ? 100 * (int)$row['conversion_sessions'] / $sessions : null,
        'sessions' => $sessions, 'own_document_ms' => $clock['own_document_ms'] ?? 0, 'meo_clock' => $clock, 'updated_at' => gmdate('c')]);
} catch (InvalidArgumentException $error) {
    \Vladlin\respond(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    error_log('Vladlin Meo API: ' . get_class($error));
    \Vladlin\respond(['error' => 'Meo analytics is temporarily unavailable.'], 503);
}
