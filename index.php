<?php
declare(strict_types=1);
require __DIR__ . '/app/portfolio.php';

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
$pages = portfolio_pages();
$section = null;
foreach ($pages as $id => $page) {
    if ($path === $page['path']) { $section = $id; break; }
}
if ($section === null) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    readfile(__DIR__ . '/404.html');
    exit;
}
header('Content-Type: text/html; charset=utf-8');
if ($section === 'analytics') header('X-Robots-Tag: noindex, follow');
echo portfolio_render($section, $pages);
