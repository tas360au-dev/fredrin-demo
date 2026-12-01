<?php
declare(strict_types=1);
namespace Vladlin;

/** Check protocol and request shape before opening a database connection. */
function api_guard(array $methods, array $parameters = []): void
{
    ini_set('display_errors', '0');
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', $methods, true)) {
        header('Allow: ' . implode(', ', $methods));
        respond(['error' => 'Method not allowed.'], 405);
    }
    if (strlen($_SERVER['QUERY_STRING'] ?? '') > 1024) respond(['error' => 'Query too large.'], 414);
    foreach ($_GET as $key => $value) {
        if (!in_array($key, $parameters, true) || !is_string($value) || strlen($value) > 64) {
            respond(['error' => 'Invalid query parameter.'], 422);
        }
    }
    if (isset($_SERVER['CONTENT_LENGTH']) && (!ctype_digit((string)$_SERVER['CONTENT_LENGTH'])
        || (int)$_SERVER['CONTENT_LENGTH'] > 65536)) {
        respond(['error' => 'Batch too large.'], 413);
    }
    if (!in_array(strtolower($_SERVER['HTTP_CONTENT_ENCODING'] ?? 'identity'), ['', 'identity'], true)) {
        respond(['error' => 'Content encoding not supported.'], 415);
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
    $scheme = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http';
    $expected = $scheme . '://' . strtolower($_SERVER['HTTP_HOST'] ?? '');
    if (($origin !== null && strtolower($origin) !== $expected)
        || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
        respond(['error' => 'Origin not allowed.'], 403);
    }
    rate_limit();
}

/**
 * A bounded, locked, minute-long security counter outside DocumentRoot.
 * No raw IPs, forwarded headers, analytics IDs or database rows are stored.
 * HMAC salt and counters are replaced each minute.
 */
function rate_limit(int $events = 0, bool $request = true): void
{
    $directory = config()['API_RUNTIME_DIR'] ?? dirname(config_path()) . '/api-runtime';
    if (!str_starts_with($directory, '/') || is_link($directory)) {
        throw new \RuntimeException('Invalid API runtime directory.');
    }
    if (!is_dir($directory) && !@mkdir($directory, 0700, true) && !is_dir($directory)) {
        throw new \RuntimeException('API runtime unavailable.');
    }
    $resolved = realpath($directory);
    $public = realpath(dirname(__DIR__));
    if ($resolved === false || $resolved === $public || (str_starts_with($resolved, $public . '/')
        && !str_starts_with($resolved, $public . '/.dev/'))) {
        throw new \RuntimeException('API runtime must be private.');
    }
    $path = $directory . '/limits.json';
    if (is_link($path)) throw new \RuntimeException('Invalid API runtime file.');
    $handle = @fopen($path, 'c+');
    if ($handle === false) throw new \RuntimeException('API limiter unavailable.');
    @chmod($path, 0600);
    try {
        $lockDeadline = hrtime(true) + 50_000_000;
        while (!flock($handle, LOCK_EX | LOCK_NB)) {
            if (hrtime(true) >= $lockDeadline) {
                header('Retry-After: 1');
                respond(['error' => 'API is busy. Please retry.', 'code' => 'rate_limit'], 429);
            }
            usleep(1000);
        }
        $raw = stream_get_contents($handle, 131073);
        if ($raw === false || strlen($raw) > 131072) throw new \RuntimeException('Invalid API limiter state.');
        $state = $raw === '' ? null : json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
        $minute = intdiv(time(), 60);
        if ($state === null || $state['minute'] !== $minute) {
            $state = ['minute' => $minute, 'salt' => bin2hex(random_bytes(32)),
                'requests' => 0, 'events' => 0, 'clients' => []];
        }
        // REMOTE_ADDR is the direct peer. Never trust client supplied X-Forwarded-For.
        $key = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown', $state['salt']);
        $client = $state['clients'][$key] ?? ['requests' => 0, 'events' => 0];
        if ($state['requests'] + (int)$request > 600 || $client['requests'] + (int)$request > 120
            || $state['events'] + $events > 12000 || $client['events'] + $events > 1200) {
            header('Retry-After: ' . (60 - time() % 60));
            respond(['error' => 'Too many requests. Please retry.', 'code' => 'rate_limit'], 429);
        }
        $state['requests'] += (int)$request;
        $state['events'] += $events;
        $client['requests'] += (int)$request;
        $client['events'] += $events;
        $state['clients'][$key] = $client;
        $encoded = json_encode($state, JSON_THROW_ON_ERROR);
        rewind($handle);
        if (!ftruncate($handle, 0) || fwrite($handle, $encoded) !== strlen($encoded) || !fflush($handle)) {
            throw new \RuntimeException('API limiter write failed.');
        }
    } finally {
        fclose($handle);
    }
}

function query_integer(string $name, int $default, int $min, int $max): int
{
    if (!array_key_exists($name, $_GET)) return $default;
    $value = $_GET[$name];
    if (!is_string($value) || !preg_match('/^(0|[1-9][0-9]*)$/D', $value)
        || strlen($value) > 16 || ($parsed = filter_var($value, FILTER_VALIDATE_INT)) === false
        || $parsed < $min || $parsed > $max) {
        throw new \InvalidArgumentException('Invalid ' . $name . ' parameter.');
    }
    return $parsed;
}
