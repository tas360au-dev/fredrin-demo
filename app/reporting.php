<?php
declare(strict_types=1);
namespace Vladlin;
require_once __DIR__ . '/analytics.php';

function period(): array
{
    $days = query_integer('days', 7, 0, 30);
    if (!in_array($days, [0, 1, 7, 30], true)) throw new \InvalidArgumentException('Invalid period.');
    $from = $days === 0 ? null : gmdate('Y-m-d 00:00:00', time() - ($days - 1) * 86400);
    return [$days, $from];
}

function increment(array &$target, string|int $key, int $amount = 1): void
{
    $target[$key] = ($target[$key] ?? 0) + $amount;
}

function basic_facts(array $data): array
{
    $sessions = $data['overview']['sessions'];
    if (!$sessions) return [];
    $sessionWord = $sessions === 1 ? 'session' : 'sessions';
    $sectionNames = ['about' => 'About', 'projects' => 'Projects', 'experience' => 'Experience',
        'skills' => 'Skills', 'contact' => 'Contact', 'analytics' => 'Analytics'];
    $projectNames = ['tas360' => 'Tas360', 'tas360-atlas' => 'Tas360 Atlas', 'bentar8' => 'Bentar8', 'bentar8processor' => 'Bentar8Processor',
        'balibase' => 'BaliBase', 'compass' => 'Compass', 'hamilton-centre' => 'Hamilton Centre',
        'bridge-partners' => 'Bridge Partners', 'previous-portfolio' => 'Previous Portfolio'];
    $facts = [];
    $topViews = max(array_column($data['sections'], 'sessions'));
    $topSections = array_keys(array_filter($data['sections'], fn($stats) => $stats['sessions'] === $topViews));
    $facts[] = ['title' => count($topSections) > 1 ? 'Most visited sections' : 'Most visited section',
        'description' => $topViews ? implode(', ', array_map(fn($name) => $sectionNames[$name], $topSections))
            . ': ' . $topViews . '/' . $sessions . ' ' . $sessionWord . (count($topSections) > 1 ? ' each.' : '.')
            : 'No portfolio sections have been opened yet.',
        'sample' => $sessions, 'action' => null, 'target' => 'sections', 'kind' => 'fact'];
    $topOpens = max(array_column($data['projects'], 'open_sessions'));
    $topProjects = array_keys(array_filter($data['projects'], fn($stats) => $stats['open_sessions'] === $topOpens));
    $facts[] = ['title' => $topOpens ? (count($topProjects) > 1 ? 'Most opened projects' : 'Most opened project') : 'No projects opened yet',
        'description' => $topOpens ? implode(', ', array_map(fn($name) => $projectNames[$name], $topProjects))
            . ': links opened in ' . $topOpens . '/' . $sessions . ' ' . $sessionWord . (count($topProjects) > 1 ? ' each.' : '.')
            : 'No available project links have been selected in this period.',
        'sample' => $sessions, 'action' => null, 'target' => 'projects', 'kind' => 'fact'];
    $facts[] = ['title' => 'From viewing to contacting',
        'description' => 'Contact viewed: ' . $data['sections']['contact']['sessions'] . '/' . $sessions
            . ' ' . $sessionWord . '. Email, LinkedIn or WhatsApp selected: ' . $data['overview']['contact_sessions']
            . '/' . $sessions . ' ' . $sessionWord . '.',
        'sample' => $sessions, 'action' => null, 'target' => 'contacts', 'kind' => 'fact'];
    return $facts;
}

function report(\PDO $db): array
{
    [$days, $from] = period();
    $query = $db->prepare('SELECT id, visitor_id, started_at, last_seen, device, browser, returning_visitor, summary
        FROM sessions' . ($from ? ' WHERE last_seen >= ?' : '') . ' ORDER BY started_at');
    $query->execute($from ? [$from] : []);
    $data = ['period' => $days, 'timezone' => 'UTC', 'updated_at' => gmdate('c'),
        'overview' => ['visitors' => 0, 'sessions' => 0, 'returning_visitors' => 0, 'events' => 0,
            'project_sessions' => 0, 'contact_sessions' => 0, 'active_ms' => 0,
            'after_project_contact' => 0],
        'days' => [], 'sections' => [], 'projects' => [], 'contacts' => [], 'placements' => [],
        'link_types' => [], 'devices' => [], 'browsers' => [], 'achievements' => [],
        'experience' => [], 'exits' => [], 'errors' => [], 'error_returns' => [],
        'interactive' => ['meo_clicks' => 0, 'meo_sessions' => 0, 'theme_opens' => 0,
            'theme_changes' => 0, 'theme_saves' => 0, 'theme_cancels' => 0, 'sidebar_actions' => 0],
        'insights' => []];
    foreach (['about', 'projects', 'experience', 'skills', 'contact'] as $section) {
        $data['sections'][$section] = ['sessions' => 0, 'views' => 0, 'active_ms' => 0];
    }
    foreach (PROJECTS as $project) {
        $data['projects'][$project] = ['visible_sessions' => 0, 'open_sessions' => 0, 'clicks' => 0];
    }
    $visitors = $returning = [];
    $meoGroups = ['meo' => ['sessions' => 0, 'continued' => 0], 'other' => ['sessions' => 0, 'continued' => 0]];
    while ($row = $query->fetch()) {
        $s = $from && $row['started_at'] < $from
            ? session_summary($db, (int)$row['id'], $from) : saved_summary($row['summary']);
        if (!$s['events'] && !array_sum($s['active']) && !$s['meo_coding_ms']) continue;
        $visitors[$row['visitor_id']] = true;
        if ($row['returning_visitor']) $returning[$row['visitor_id']] = true;
        $overview = &$data['overview'];
        $overview['sessions']++;
        $overview['events'] += $s['events'];
        $projectConversion = count($s['project_clicks']) > 0;
        $contactConversion = count($s['contacts']) > 0;
        $overview['project_sessions'] += (int)$projectConversion;
        $overview['contact_sessions'] += (int)$contactConversion;
        $overview['after_project_contact'] += (int)$s['after_project_contact'];
        foreach ($s['activity_days'] as $day) increment($data['days'], $day);
        foreach ($data['sections'] as $section => &$stats) {
            $views = $s['views'][$section] ?? 0;
            $active = $s['active'][$section] ?? 0;
            $stats['sessions'] += (int)($views > 0 || $active > 0);
            $stats['views'] += $views;
            $stats['active_ms'] += $active;
            $overview['active_ms'] += $active;
        }
        unset($stats);
        foreach ($data['projects'] as $project => &$stats) {
            $stats['visible_sessions'] += (int)(($s['project_views'][$project] ?? 0) > 0);
            $stats['open_sessions'] += (int)(($s['project_clicks'][$project] ?? 0) > 0);
            $stats['clicks'] += $s['project_clicks'][$project] ?? 0;
        }
        unset($stats);
        foreach (['contacts', 'placements', 'link_types', 'experience', 'errors', 'error_returns'] as $key) {
            foreach ($s[$key] as $label => $count) increment($data[$key], $label, $count);
        }
        foreach ($s['achievements'] as $name) increment($data['achievements'], $name);
        foreach (['devices' => 'device', 'browsers' => 'browser'] as $group => $field) {
            $label = $row[$field];
            $data[$group][$label] ??= ['sessions' => 0, 'project_sessions' => 0, 'contact_sessions' => 0];
            $data[$group][$label]['sessions']++;
            $data[$group][$label]['project_sessions'] += (int)$projectConversion;
            $data[$group][$label]['contact_sessions'] += (int)$contactConversion;
        }
        $data['interactive']['meo_clicks'] += $s['meo'];
        $data['interactive']['meo_sessions'] += (int)($s['meo'] > 0);
        foreach (['theme_opens', 'theme_changes', 'theme_saves', 'theme_cancels', 'sidebar_actions'] as $key) {
            $data['interactive'][$key] += $s[$key];
        }
        $group = $s['meo'] > 0 ? 'meo' : 'other';
        $meoGroups[$group]['sessions']++;
        $continued = $s['meo'] > 0 ? $s['continued_after_meo']
            : count(array_diff(array_keys($s['views']), ['about', 'analytics', 'error'])) > 0;
        $meoGroups[$group]['continued'] += (int)$continued;
        if ($row['last_seen'] <= gmdate('Y-m-d H:i:s', time() - 1800) && $s['last_section']) {
            increment($data['exits'], $s['last_section']);
        }
    }
    unset($overview);
    ksort($data['days']);
    $data['overview']['visitors'] = count($visitors);
    $data['overview']['returning_visitors'] = count($returning);
    $sessions = $data['overview']['sessions'];
    $data['overview']['average_active_ms'] = $sessions ? (int)round($data['overview']['active_ms'] / $sessions) : 0;
    $names = ['urban-cms' => 'Urban CMS', 'tas360' => 'Tas360', 'tas360-atlas' => 'Tas360 Atlas', 'bentar8' => 'Bentar8',
        'bentar8processor' => 'Bentar8Processor', 'balibase' => 'BaliBase', 'compass' => 'Compass',
        'hamilton-centre' => 'Hamilton Centre', 'bridge-partners' => 'Bridge Partners',
        'previous-portfolio' => 'Previous Portfolio', 'about' => 'About', 'projects' => 'Projects',
        'experience' => 'Experience', 'skills' => 'Skills', 'contact' => 'Contact', 'analytics' => 'Analytics',
        'sidebar' => 'Sidebar', 'profile' => 'Profile menu'];
    $insight = function($title, $description, $sample, $action, $target) use (&$data) {
        $data['insights'][] = compact('title', 'description', 'sample', 'action', 'target');
    };
    foreach ($data['projects'] as $project => $stats) {
        if ($stats['visible_sessions'] >= 20 && $stats['open_sessions'] / $stats['visible_sessions'] < 0.1
            && !in_array($project, ['urban-cms', 'enlang', 'your-next-project'], true)) {
            $insight('A project gets seen, but rarely opened',
                ($names[$project] ?? $project) . ': ' . $stats['open_sessions'] . ' opening sessions / ' . $stats['visible_sessions'] . ' sessions with card visibility.',
                $stats['visible_sessions'], 'Check whether the description and project links make the next step clear.', 'projects');
            break;
        }
    }
    $mobile = $data['devices']['mobile'] ?? null;
    $desktop = $data['devices']['desktop'] ?? null;
    if ($mobile && $desktop && $mobile['sessions'] >= 20 && $desktop['sessions'] >= 20) {
        $difference = $desktop['project_sessions'] / $desktop['sessions'] - $mobile['project_sessions'] / $mobile['sessions'];
        if ($difference >= 0.2) $insight('Fewer mobile sessions open a project',
            'Mobile: ' . $mobile['project_sessions'] . '/' . $mobile['sessions'] . '; desktop: '
                . $desktop['project_sessions'] . '/' . $desktop['sessions'] . '.',
            $mobile['sessions'] + $desktop['sessions'], 'Review mobile project accordions and link visibility. This comparison does not establish a cause.', 'devices');
    }
    $placements = $data['placements'];
    arsort($placements);
    if (array_sum($placements) >= 20 && $placements) {
        $top = array_key_first($placements);
        $insight('Where people choose to contact',
            ($names[$top] ?? $top) . ' accounts for ' . $placements[$top] . ' of ' . array_sum($placements) . ' contact clicks.',
            array_sum($placements), 'Compare the paths to these clicks before changing contact placement.', 'contacts');
    }
    if (array_sum($data['exits']) >= 20) {
        $exits = $data['exits'];
        arsort($exits);
        $top = array_key_first($exits);
        $insight('Most common final portfolio section',
            ($names[$top] ?? $top) . ' is the last portfolio section in ' . $exits[$top] . ' of ' . array_sum($exits) . ' inactive sessions.',
            array_sum($exits), 'Open the timelines. Finishing a visit here may be a normal outcome.', 'sections');
    }
    if ($meoGroups['meo']['sessions'] >= 20 && $meoGroups['other']['sessions'] >= 20) {
        $a = $meoGroups['meo']; $b = $meoGroups['other'];
        if (abs($a['continued'] / $a['sessions'] - $b['continued'] / $b['sessions']) >= 0.2) {
            $insight('Meo and further exploration',
                'After Meo: ' . $a['continued'] . '/' . $a['sessions'] . '; without Meo: ' . $b['continued'] . '/' . $b['sessions'] . ' explore beyond About.',
                $a['sessions'] + $b['sessions'], 'Inspect the sessions. This is an association, not evidence that Meo changed behaviour.', 'interactive');
        }
    }
    if ($sessions) {
        foreach (basic_facts($data) as $fact) {
            if (count($data['insights']) >= 3) break;
            if (!in_array($fact['target'], array_column($data['insights'], 'target'), true)) $data['insights'][] = $fact;
        }
    }
    $data['insights'] = array_slice($data['insights'], 0, 3);
    return $data;
}

function session_listing(\PDO $db): array
{
    [, $from] = period();
    $detail = query_integer('session', 0, 1, PHP_INT_MAX);
    if ($detail !== false && $detail !== null && $detail > 0) {
        $query = $db->prepare('SELECT s.id, s.visitor_id, s.started_at, s.last_seen, s.device, s.browser, s.returning_visitor, s.summary,
            v.first_seen AS visitor_first_seen, v.last_seen AS visitor_last_seen,
            (SELECT COUNT(*) FROM sessions other WHERE other.visitor_id = s.visitor_id
                AND CAST(other.summary->>\'$.events\' AS UNSIGNED) > 0) AS visitor_sessions
            FROM sessions s JOIN visitors v ON v.id = s.visitor_id WHERE s.id = ?');
        $query->execute([$detail]);
        $row = $query->fetch();
        if (!$row) respond(['error' => 'Session not found.'], 404);
        $events = $db->prepare('SELECT id, event_name, section, occurred_at, properties FROM events
            WHERE session_id = ? AND ' . visible_event_condition() . ' ORDER BY occurred_at DESC, id DESC LIMIT 300');
        $events->execute([$detail]);
        return ['session' => public_session($row), 'events' => array_reverse(array_map(__NAMESPACE__ . '\\public_event', $events->fetchAll())),
            'truncated' => saved_summary($row['summary'])['events'] > 300];
    }
    $conditions = ["EXISTS (SELECT 1 FROM events e WHERE e.session_id = s.id AND " . visible_event_condition('e')
        . ($from ? ' AND e.occurred_at >= ?' : '') . ')'];
    $params = $from ? [$from] : [];
    $before = query_integer('before', 0, 0, PHP_INT_MAX);
    if ($before) { $conditions[] = 's.id < ?'; $params[] = $before; }
    $query = $db->prepare('SELECT s.id, s.visitor_id, s.started_at, s.last_seen, s.device, s.browser, s.returning_visitor, s.summary,
        v.first_seen AS visitor_first_seen, v.last_seen AS visitor_last_seen,
        (SELECT COUNT(*) FROM sessions other WHERE other.visitor_id = s.visitor_id
                AND CAST(other.summary->>\'$.events\' AS UNSIGNED) > 0) AS visitor_sessions
        FROM sessions s JOIN visitors v ON v.id = s.visitor_id' . ($conditions ? ' WHERE ' . implode(' AND ', $conditions) : '') . ' ORDER BY s.id DESC LIMIT 11');
    $query->execute($params);
    $rows = $query->fetchAll();
    $hasMore = count($rows) > 10;
    if ($hasMore) array_pop($rows);
    foreach ($rows as &$row) {
        if ($from && $row['started_at'] < $from)
            $row['summary'] = json_encode(session_summary($db, (int)$row['id'], $from));
    }
    unset($row);
    $items = array_map(__NAMESPACE__ . '\\public_session', $rows);
    return ['sessions' => $items, 'next' => $hasMore ? (int)end($rows)['id'] : null];
}

function public_session(array $row): array
{
    return ['id' => (int)$row['id'], 'visitor' => 'Visitor ' . str_pad((string)$row['visitor_id'], 3, '0', STR_PAD_LEFT),
        'started_at' => str_replace(' ', 'T', $row['started_at']) . 'Z', 'last_seen' => str_replace(' ', 'T', $row['last_seen']) . 'Z',
        'device' => $row['device'], 'browser' => $row['browser'], 'returning' => (bool)$row['returning_visitor'],
        'visitor_sessions' => (int)($row['visitor_sessions'] ?? 1),
        'visitor_first_seen' => isset($row['visitor_first_seen']) ? str_replace(' ', 'T', $row['visitor_first_seen']) . 'Z' : null,
        'visitor_last_seen' => isset($row['visitor_last_seen']) ? str_replace(' ', 'T', $row['visitor_last_seen']) . 'Z' : null,
        'summary' => saved_summary($row['summary'])];
}

function event_listing(\PDO $db): array
{
    [, $from] = period();
    $conditions = [visible_event_condition('e')]; $params = [];
    if ($from) { $conditions[] = 'e.occurred_at >= ?'; $params[] = $from; }
    $name = $_GET['event'] ?? '';
    if ($name !== '') {
        if (!in_array($name, EVENT_NAMES, true)) throw new \InvalidArgumentException('Invalid event filter.');
        $conditions[] = 'e.event_name = ?'; $params[] = $name;
    }
    $limit = query_integer('limit', 100, 1, 100);
    $before = query_integer('before', 0, 0, PHP_INT_MAX);
    if ($before) { $conditions[] = 'e.id < ?'; $params[] = $before; }
    $query = $db->prepare('SELECT e.id, e.event_name, e.section, e.occurred_at, e.properties, e.session_id
        FROM events e JOIN sessions s ON s.id = e.session_id'
        . ($conditions ? ' WHERE ' . implode(' AND ', $conditions) : '') . ' ORDER BY e.id DESC LIMIT ' . ($limit + 1));
    $query->execute($params);
    $rows = $query->fetchAll();
    $hasMore = count($rows) > $limit;
    if ($hasMore) array_pop($rows);
    return ['events' => array_map(fn($row) => [...public_event($row), 'session' => (int)$row['session_id']], $rows),
        'next' => $hasMore ? (int)end($rows)['id'] : null];
}
