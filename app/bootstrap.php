<?php
declare(strict_types=1);
namespace Vladlin;

function config_path(): string
{
    $explicit = getenv('VLADLIN_ENV_FILE');
    $local = dirname(__DIR__) . '/.dev/.env';
    $path = $explicit !== false && $explicit !== ''
        ? $explicit : (is_file($local) ? $local : '/var/www/vladlin-private/.env');
    return $path;
}

/** Read literal dotenv values without executing code or expanding variables. */
function config(): array
{
    static $config;
    if ($config !== null) return $config;
    $lines = @file(config_path(), FILE_IGNORE_NEW_LINES);
    if ($lines === false) throw new \RuntimeException('Database configuration is unavailable.');
    $values = [];
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#')) continue;
        if (!preg_match('/^([A-Z][A-Z0-9_]*)=(.*)$/', $line, $match)) {
            throw new \RuntimeException('Invalid configuration entry.');
        }
        $value = trim($match[2]);
        if (strlen($value) >= 2 && in_array($value[0], ['"', "'"], true)
            && substr($value, -1) === $value[0]) $value = substr($value, 1, -1);
        $values[$match[1]] = $value;
    }
    foreach (['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'] as $key) {
        if (!isset($values[$key]) || $values[$key] === '') {
            throw new \RuntimeException('Missing database configuration: ' . $key);
        }
    }
    if (!ctype_digit($values['DB_PORT']) || (int) $values['DB_PORT'] < 1
        || (int) $values['DB_PORT'] > 65535
        || !preg_match('/^[a-zA-Z0-9_]+$/', $values['DB_NAME'])
        || preg_match('/[;\r\n]/', $values['DB_HOST'])) {
        throw new \RuntimeException('Invalid database connection settings.');
    }
    return $config = $values;
}

function database(): \PDO
{
    $config = config();
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $config['DB_HOST'], (int) $config['DB_PORT'], $config['DB_NAME']);
    $pdo = new \PDO($dsn, $config['DB_USER'], $config['DB_PASSWORD'], [
        \PDO::ATTR_TIMEOUT => 3,
        \PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
        \PDO::ATTR_EMULATE_PREPARES => false,
        \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC,
    ]);
    $pdo->exec("SET time_zone = '+00:00', SESSION innodb_lock_wait_timeout = 3, SESSION max_execution_time = 3000");
    return $pdo;
}
