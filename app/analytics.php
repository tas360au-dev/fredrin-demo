<?php
declare(strict_types=1);
namespace Vladlin;
require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/security.php';

const SECTIONS = ['about', 'projects', 'experience', 'skills', 'contact', 'analytics', 'error'];
const PROJECTS = ['your-next-project', 'tas360', 'tas360-atlas', 'bentar8', 'bentar8processor', 'balibase',
    'urban-cms', 'compass', 'hamilton-centre', 'bridge-partners', 'previous-portfolio', 'enlang'];
const ACHIEVEMENTS = ['found_404', 'light_mode', 'custom_theme', 'meo_finale'];
const EVENT_NAMES = ['session_start', 'section_view', 'engagement_update', 'project_view',
    'project_link_click', 'experience_toggle', 'contact_click', 'recognition_click',
    'meo_interaction', 'meo_finale_started', 'meo_finale_reached', 'meo_coding_update', 'theme_changed', 'theme_editor_opened',
    'theme_editor_closed', 'theme_saved', 'sidebar_changed', 'page_error', 'error_return',
    'achievement_completed'];

function respond(array $body, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function request_body(): array
{
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
        respond(['error' => 'JSON required.'], 415);
    }
    $raw = file_get_contents('php://input', false, null, 0, 65537);
    if ($raw === false || strlen($raw) > 65536) respond(['error' => 'Batch too large.'], 413);
    try {
        $shape = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
        $body = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
    }
    catch (\JsonException) { respond(['error' => 'Invalid JSON.'], 400); }
    if (!($shape instanceof \stdClass)) respond(['error' => 'Object required.'], 400);
    if (property_exists($shape, 'events')) {
        if (!is_array($shape->events)) respond(['error' => 'Events array required.'], 422);
        foreach ($shape->events as $index => $event) {
            if (!($event instanceof \stdClass) || (property_exists($event, 'properties')
                && !($event->properties instanceof \stdClass))) {
                respond(['error' => 'Event and properties must be objects.', 'invalid_index' => $index], 422);
            }
        }
    }
    return $body;
}

function uuid(mixed $value): bool
{
    return is_string($value) && (bool) preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $value);
}

function timestamp(mixed $ms): string
{
    if (!is_int($ms) || $ms < (time() - 7 * 86400) * 1000 || $ms > (time() + 300) * 1000) {
        throw new \InvalidArgumentException('Event timestamp outside the accepted window.');
    }
    return gmdate('Y-m-d H:i:s', intdiv($ms, 1000)) . sprintf('.%03d', $ms % 1000);
}

function validated_event(array $event): array
{
    if (array_diff(array_keys($event), ['id', 'name', 'section', 'at', 'properties'])
        || !uuid($event['id'] ?? null) || !in_array($event['name'] ?? null, EVENT_NAMES, true)
        || $event['name'] === 'achievement_completed'
        || !in_array($event['section'] ?? null, SECTIONS, true)) {
        throw new \InvalidArgumentException('Invalid event.');
    }
    $properties = $event['properties'] ?? [];
    if (!is_array($properties)) throw new \InvalidArgumentException('Invalid properties.');
    $enum = fn($values) => fn($value) => in_array($value, $values, true);
    $integer = fn($max) => fn($value) => is_int($value) && $value >= 0 && $value <= $max;
    $rules = match ($event['name']) {
        'section_view' => ['previous' => $enum(array_merge(SECTIONS, ['none']))],
        'engagement_update' => ['document_id' => __NAMESPACE__ . '\\uuid', 'active_ms' => $integer(86400000)],
        'project_view' => ['project' => $enum(PROJECTS)],
        'project_link_click' => ['project' => $enum(PROJECTS),
            'link_type' => $enum(['website', 'case_study', 'overview', 'prototype', 'wireframes', 'unavailable'])],
        'experience_toggle' => ['role' => $enum(['experience-1','experience-2','experience-3','experience-4','experience-5','experience-6']),
            'open' => 'is_bool'],
        'contact_click' => ['method' => $enum(['email', 'linkedin', 'whatsapp']),
            'placement' => $enum(['contact', 'sidebar', 'profile'])],
        'recognition_click' => ['recognition' => $enum(['orpetron'])],
        'meo_interaction' => ['stage' => $enum(['phrase', 'finale', 'return', 'busy']), 'phrase' => $integer(10),
            'placement' => $enum(['about', 'analytics'])],
        'meo_coding_update' => ['document_id' => __NAMESPACE__ . '\\uuid', 'coding_ms' => $integer(86400000)],
        'theme_changed' => ['base' => $enum(['light', 'dark']), 'source' => $enum(['header', 'editor'])],
        'theme_editor_closed' => ['saved' => 'is_bool', 'changed' => 'is_bool'],
        'theme_saved' => ['changed_tokens' => $integer(500)],
        'sidebar_changed' => ['action' => $enum(['resize', 'collapse', 'expand']), 'width' => $integer(420)],
        'page_error', 'error_return' => ['page' => $enum(['404', 'urban_unavailable']),
            'from_section' => $enum(array_merge(SECTIONS, ['unknown'])),
            'from_project' => $enum(array_merge(PROJECTS, ['none'])),
            'entry' => $enum(['internal_link', 'direct_or_unknown'])],
        default => [],
    };
    if (array_diff(array_keys($properties), array_keys($rules))) {
        throw new \InvalidArgumentException('Unknown event property.');
    }
    foreach ($rules as $key => $validator) {
        if ($event['name'] === 'meo_interaction' && $key === 'placement' && !array_key_exists($key, $properties)) continue;
        if (!array_key_exists($key, $properties) || !$validator($properties[$key])) {
            throw new \InvalidArgumentException('Invalid event property.');
        }
    }
    if ($event['name'] === 'project_link_click' &&
        (($properties['project'] === 'urban-cms') !== ($properties['link_type'] === 'unavailable')
        || in_array($properties['project'], ['enlang', 'your-next-project'], true))) {
        throw new \InvalidArgumentException('Invalid project destination.');
    }
    return [...$event, 'properties' => $properties, 'time' => timestamp($event['at'] ?? null)];
}

function blank_summary(): array
{
    return ['events' => 0, 'views' => [], 'active' => [], 'project_views' => [], 'project_clicks' => [],
        'link_types' => [], 'contacts' => [], 'placements' => [], 'experience' => [],
        'meo' => 0, 'meo_coding_ms' => 0, 'theme_opens' => 0, 'theme_changes' => 0, 'theme_saves' => 0,
        'theme_cancels' => 0, 'sidebar_actions' => 0, 'errors' => [], 'error_returns' => [],
        'achievements' => [], 'last_section' => null, 'after_project_contact' => false,
        'activity_days' => [], 'continued_after_meo' => false, 'switched_to_light' => false, 'meo_finale_reached' => false];
}

/** Hide retired achievements in previously stored summaries and timelines. */
function saved_summary(string $json): array
{
    $summary = json_decode($json, true);
    $active = array_values(array_intersect($summary['achievements'], ACHIEVEMENTS));
    $summary['events'] -= count($summary['achievements']) - count($active);
    $summary['achievements'] = $active;
    return $summary;
}

function visible_event_condition(string $alias = ''): string
{
    $prefix = $alias === '' ? '' : $alias . '.';
    $names = "'" . implode("','", ACHIEVEMENTS) . "'";
    return "({$prefix}section <> 'analytics' OR {$prefix}event_name IN
        ('meo_interaction', 'meo_coding_update', 'meo_finale_started', 'meo_finale_reached', 'achievement_completed'))
        AND NOT ({$prefix}event_name = 'achievement_completed' AND "
        . "COALESCE(JSON_UNQUOTE(JSON_EXTRACT({$prefix}properties, '$.achievement')), '') NOT IN ($names))";
}

/**
 * Credit time in server receipt order. One session has one wall-clock budget
 * per metric, shared by every document and section. A one-second allowance
 * covers the initial upload delay; rotating document IDs grants no new time.
 */
function credit_session_time(\PDO $db, int $sessionId): void
{
    $query = $db->prepare('SELECT id, event_name, section, properties, received_at, credited_ms
        FROM events WHERE session_id = ? ORDER BY received_at, id');
    $query->execute([$sessionId]);
    $rows = $query->fetchAll();
    if (!$rows) return;
    $origin = strtotime($rows[0]['received_at'] . ' UTC') * 1000
        + (int)substr($rows[0]['received_at'], 20, 3);
    $reported = [];
    $credited = ['engagement_update' => 0, 'meo_coding_update' => 0];
    $update = $db->prepare('UPDATE events SET credited_ms = ? WHERE id = ?');
    foreach ($rows as $row) {
        $name = $row['event_name'];
        if (!array_key_exists($name, $credited)) continue;
        $p = json_decode($row['properties'], true);
        $key = $name . ':' . $p['document_id'] . ($name === 'engagement_update' ? ':' . $row['section'] : '');
        $value = $p[$name === 'engagement_update' ? 'active_ms' : 'coding_ms'];
        $delta = max(0, $value - ($reported[$key] ?? 0));
        $reported[$key] = max($value, $reported[$key] ?? 0);
        $received = strtotime($row['received_at'] . ' UTC') * 1000
            + (int)substr($row['received_at'], 20, 3);
        $budget = max(0, $received - $origin) + 1000;
        $amount = $name === 'engagement_update' && $row['section'] === 'analytics'
            ? 0 : min($delta, max(0, $budget - $credited[$name]));
        $credited[$name] += $amount;
        if ($row['credited_ms'] === null || (int)$row['credited_ms'] !== $amount)
            $update->execute([$amount, $row['id']]);
    }
}

/** A period contains actions occurring in it, including older sessions. */
function session_summary(\PDO $db, int $sessionId, ?string $from = null): array
{
    $query = $db->prepare('SELECT event_name, section, properties, occurred_at, credited_ms FROM events
        WHERE session_id = ? AND ' . visible_event_condition() . ' ORDER BY occurred_at, id');
    $query->execute([$sessionId]);
    $summary = blank_summary();
    $openedProject = false;
    $sawMeo = false;
    $days = [];
    $boundary = $from === null ? null : strtotime($from . ' UTC') * 1000;
    while ($event = $query->fetch()) {
        $p = json_decode($event['properties'], true);
        $section = $event['section'];
        $included = $from === null || $event['occurred_at'] >= $from;
        $name = $event['event_name'];
        $at = strtotime($event['occurred_at'] . ' UTC') * 1000
            + (int)substr($event['occurred_at'], 20, 3);
        $timeEvent = in_array($name, ['engagement_update', 'meo_coding_update'], true);
        $credit = $timeEvent ? (int)$event['credited_ms'] : 0;
        $start = $at - $credit;
        if ($boundary !== null) $credit = max(0, $at - max($boundary, $start));
        if ($timeEvent && $credit > 0) {
            $firstDay = gmdate('Y-m-d', intdiv(max($start, $boundary ?? $start), 1000));
            $lastDay = gmdate('Y-m-d', intdiv($at - 1, 1000));
            for ($day = $firstDay; $day <= $lastDay; $day = gmdate('Y-m-d', strtotime($day . ' UTC') + 86400))
                $days[$day] = true;
        }
        if ($included) {
            $summary['events']++;
            $days[substr($event['occurred_at'], 0, 10)] = true;
        }
        // Preserve earlier path context, but count only contacts selected in the period.
        if ($name === 'project_link_click' && $p['link_type'] !== 'unavailable') $openedProject = true;
        if ($name === 'meo_interaction') $sawMeo = true;
        if (!$included && !$timeEvent) continue;
        switch ($name) {
            case 'section_view':
                $summary['views'][$section] = ($summary['views'][$section] ?? 0) + 1;
                if (!in_array($section, ['analytics', 'error'], true)) {
                    $summary['last_section'] = $section;
                    if ($sawMeo && $section !== 'about') $summary['continued_after_meo'] = true;
                }
                break;
            case 'engagement_update':
                $summary['active'][$section] = ($summary['active'][$section] ?? 0) + $credit;
                break;
            case 'project_view':
                $summary['project_views'][$p['project']] = ($summary['project_views'][$p['project']] ?? 0) + 1;
                break;
            case 'project_link_click':
                if ($p['link_type'] !== 'unavailable') {
                    $summary['project_clicks'][$p['project']] = ($summary['project_clicks'][$p['project']] ?? 0) + 1;
                    $summary['link_types'][$p['link_type']] = ($summary['link_types'][$p['link_type']] ?? 0) + 1;
                }
                break;
            case 'contact_click':
                $summary['contacts'][$p['method']] = ($summary['contacts'][$p['method']] ?? 0) + 1;
                $summary['placements'][$p['placement']] = ($summary['placements'][$p['placement']] ?? 0) + 1;
                if ($openedProject) $summary['after_project_contact'] = true;
                break;
            case 'experience_toggle':
                if ($p['open']) $summary['experience'][$p['role']] = ($summary['experience'][$p['role']] ?? 0) + 1;
                break;
            case 'meo_coding_update': $summary['meo_coding_ms'] += $credit; break;
            case 'meo_interaction': $summary['meo']++; break;
            case 'theme_editor_opened': $summary['theme_opens']++; break;
            case 'theme_changed':
                $summary['theme_changes']++;
                if ($p['base'] === 'light') $summary['switched_to_light'] = true;
                break;
            case 'meo_finale_reached': $summary['meo_finale_reached'] = true; break;
            case 'theme_saved': if ($p['changed_tokens'] > 0) $summary['theme_saves']++; break;
            case 'theme_editor_closed': if (!$p['saved']) $summary['theme_cancels']++; break;
            case 'sidebar_changed': $summary['sidebar_actions']++; break;
            case 'page_error': $summary['errors'][$p['page']] = ($summary['errors'][$p['page']] ?? 0) + 1; break;
            case 'error_return': $summary['error_returns'][$p['page']] = ($summary['error_returns'][$p['page']] ?? 0) + 1; break;
            case 'achievement_completed': $summary['achievements'][] = $p['achievement']; break;
        }
    }
    $summary['activity_days'] = array_keys($days);
    sort($summary['activity_days']);
    return $summary;
}

function public_event(array $row): array
{
    $properties = json_decode($row['properties'], true);
    unset($properties['document_id']);
    return ['id' => (int)$row['id'], 'name' => $row['event_name'], 'section' => $row['section'],
        'at' => str_replace(' ', 'T', $row['occurred_at']) . 'Z', 'properties' => (object)$properties];
}

/**
 * A coherent receipt for one document: the session's immutable baseline,
 * credited session total, and raw document maximum already processed by the server.
 * Subtract the raw maximum from local time so rejected/unverified time is not retried.
 */
function meo_session_clock(\PDO $db, int $id, string $document): ?array
{
    $query = $db->prepare("SELECT s.meo_baseline_ms,
        CAST(s.summary->>'$.meo_coding_ms' AS UNSIGNED) AS session_ms,
        (SELECT COALESCE(MAX(CAST(e.properties->>'$.coding_ms' AS UNSIGNED)), 0)
            FROM events e WHERE e.session_id = s.id AND e.event_name = 'meo_coding_update'
            AND e.properties->>'$.document_id' = ?) AS own_document_ms
        FROM sessions s WHERE s.id = ?");
    $query->execute([$document, $id]);
    $row = $query->fetch();
    if (!$row || $row['meo_baseline_ms'] === null) return null;
    return ['baseline_ms' => (int)$row['meo_baseline_ms'], 'session_ms' => (int)$row['session_ms'],
        'own_document_ms' => (int)$row['own_document_ms']];
}

function current_session(\PDO $db, int $id, ?string $document = null): array
{
    $query = $db->prepare('SELECT summary, started_at, device, browser FROM sessions WHERE id = ?');
    $query->execute([$id]);
    $row = $query->fetch();
    $events = $db->prepare('SELECT id, event_name, section, occurred_at, properties
        FROM events WHERE session_id = ? AND event_name NOT IN ("engagement_update", "meo_coding_update")
        AND ' . visible_event_condition() . ' ORDER BY occurred_at DESC, id DESC LIMIT 5');
    $events->execute([$id]);
    return ['summary' => saved_summary($row['summary']), 'started_at' => str_replace(' ', 'T', $row['started_at']) . 'Z',
        'device' => $row['device'], 'browser' => $row['browser'],
        'meo_clock' => $document === null ? null : meo_session_clock($db, $id, $document),
        'events' => array_map(__NAMESPACE__ . '\\public_event', $events->fetchAll())];
}

function achievement_time(\PDO $db, int $sessionId, string $achievement): string
{
    $condition = match ($achievement) {
        'found_404' => "event_name = 'page_error' AND properties->>'$.page' = '404'",
        'light_mode' => "event_name = 'theme_changed' AND properties->>'$.base' = 'light'",
        'custom_theme' => "event_name = 'theme_saved' AND CAST(properties->>'$.changed_tokens' AS UNSIGNED) > 0",
        'meo_finale' => "event_name = 'meo_finale_reached'",
    };
    $query = $db->prepare('SELECT occurred_at FROM events WHERE session_id = ? AND ' . $condition
        . ' AND ' . visible_event_condition() . ' ORDER BY occurred_at, id LIMIT 1');
    $query->execute([$sessionId]);
    return (string)$query->fetchColumn();
}

function ingest(\PDO $db, array $body): array
{
    if (array_diff(array_keys($body), ['visitor', 'session', 'started_at', 'device', 'browser', 'events', 'document'])
        || !uuid($body['visitor'] ?? null) || !uuid($body['session'] ?? null)
        || (array_key_exists('document', $body) && !uuid($body['document']))
        || !in_array($body['device'] ?? null, ['desktop', 'mobile', 'tablet', 'unknown'], true)
        || !in_array($body['browser'] ?? null, ['chrome', 'safari', 'firefox', 'edge', 'other'], true)
        || !is_array($body['events'] ?? null) || !array_is_list($body['events'])
        || count($body['events']) < 1 || count($body['events']) > 50) {
        throw new \InvalidArgumentException('Invalid event batch.');
    }
    $started = timestamp($body['started_at'] ?? null);
    $events = [];
    foreach ($body['events'] as $index => $event) {
        try {
            if (!is_array($event)) throw new \InvalidArgumentException('Invalid event.');
            $events[] = validated_event($event);
        } catch (\InvalidArgumentException $error) {
            respond(['error' => $error->getMessage(), 'invalid_index' => $index], 422);
        }
    }
    $last = max(array_column($events, 'time'));
    $first = min($started, min(array_column($events, 'time')));
    rate_limit(count($events), false);
    $db->beginTransaction();
    try {
        $query = $db->prepare('INSERT INTO visitors (visitor_key, first_seen, last_seen) VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE last_seen = GREATEST(last_seen, ?)');
        $query->execute([$body['visitor'], $first, $last, $last]);
        $query = $db->prepare('SELECT id FROM visitors WHERE visitor_key = ? FOR UPDATE');
        $query->execute([$body['visitor']]);
        $visitor = (int)$query->fetchColumn();
        $query = $db->prepare('SELECT COUNT(*) FROM sessions WHERE visitor_id = ? AND CAST(summary->>\'$.events\' AS UNSIGNED) > 0');
        $query->execute([$visitor]);
        $returning = (int)$query->fetchColumn() > 0 ? 1 : 0;
        $query = $db->prepare('INSERT INTO sessions
            (session_key, visitor_id, started_at, last_seen, device, browser, returning_visitor, summary)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id');
        $query->execute([$body['session'], $visitor, $first, $last, $body['device'], $body['browser'],
            $returning, json_encode(blank_summary())]);
        $query = $db->prepare('SELECT id, visitor_id, meo_baseline_ms FROM sessions WHERE session_key = ? FOR UPDATE');
        $query->execute([$body['session']]);
        $session = $query->fetch();
        if ((int)$session['visitor_id'] !== $visitor) throw new \InvalidArgumentException('Session does not belong to visitor.');
        $id = (int)$session['id'];
        if ($session['meo_baseline_ms'] === null) {
            // The session row is locked: simultaneous tabs initialize it only once.
            $query = $db->prepare("SELECT COALESCE(SUM(CAST(summary->>'$.meo_coding_ms' AS UNSIGNED)), 0)
                FROM sessions WHERE id <> ?");
            $query->execute([$id]);
            $baseline = (int)$query->fetchColumn();
            $query = $db->prepare('UPDATE sessions SET meo_baseline_ms = ? WHERE id = ?');
            $query->execute([$baseline, $id]);
        }
        $query = $db->prepare('SELECT COUNT(*) FROM events WHERE session_id = ?');
        $query->execute([$id]);
        $storedCount = (int)$query->fetchColumn();
        $query = $db->prepare('SELECT 1 FROM events WHERE session_id = ? AND dedup_key = ?');
        $query->execute([$id, 'session_start']);
        $hasStart = (bool)$query->fetchColumn();
        $insert = $db->prepare('INSERT INTO events
            (event_key, session_id, event_name, section, occurred_at, properties, dedup_key)
            VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id');
        $ownership = $db->prepare('SELECT session_id FROM events WHERE event_key = ?');
        foreach ($events as $event) {
            $ownership->execute([$event['id']]);
            $owner = $ownership->fetchColumn();
            if ($owner !== false && (int)$owner !== $id) throw new \InvalidArgumentException('Event belongs to another session.');
            // Replays (including session_start's semantic deduplication) must still
            // be acknowledged when a session has reached its event limit.
            if ($owner === false && !($event['name'] === 'session_start' && $hasStart)) {
                if ($storedCount >= 5000) {
                    $db->rollBack();
                    respond(['error' => 'Session event limit reached.', 'code' => 'session_event_limit'], 429);
                }
            }
            $insert->execute([$event['id'], $id, $event['name'], $event['section'], $event['time'],
                json_encode((object)$event['properties']), $event['name'] === 'session_start' ? 'session_start' : null]);
            if ($insert->rowCount() === 1) $storedCount++;
            if ($event['name'] === 'session_start') $hasStart = true;
        }
        credit_session_time($db, $id);
        $summary = session_summary($db, $id);
        $achievements = [];
        if (($summary['errors']['404'] ?? 0) > 0) $achievements[] = 'found_404';
        if ($summary['switched_to_light']) $achievements[] = 'light_mode';
        if ($summary['theme_saves'] > 0) $achievements[] = 'custom_theme';
        if ($summary['meo_finale_reached']) $achievements[] = 'meo_finale';
        foreach (array_diff($achievements, $summary['achievements']) as $achievement) {
            $key = bin2hex(random_bytes(16));
            $uuid = substr($key, 0, 8) . '-' . substr($key, 8, 4) . '-4' . substr($key, 13, 3)
                . '-a' . substr($key, 17, 3) . '-' . substr($key, 20, 12);
            $insert->execute([$uuid, $id, 'achievement_completed', 'analytics', achievement_time($db, $id, $achievement),
                json_encode(['achievement' => $achievement]), 'achievement:' . $achievement]);
        }
        if ($achievements) $summary = session_summary($db, $id);
        $query = $db->prepare('UPDATE sessions SET last_seen = GREATEST(last_seen, ?), summary = ? WHERE id = ?');
        $query->execute([$last, json_encode($summary), $id]);
        // Build the receipt under the same lock/snapshot as the accepted batch.
        $current = current_session($db, $id, $body['document'] ?? null);
        $db->commit();
        return ['accepted' => array_column($events, 'id'), 'current' => $current];
    } catch (\Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        throw $error;
    }
}
