<?php
declare(strict_types=1);
require_once __DIR__ . '/seo.php';

// Shared by server rendering and browser navigation; no database is needed.
function portfolio_pages(): array
{
    $pages = [];
    $details = portfolio_page_details();
    foreach (['about', 'projects', 'experience', 'skills', 'contact', 'analytics'] as $id) {
        $pages[$id] = [
            'path' => '/fredrin/' . ($id === 'about' ? '' : $id . '/'),
            'label' => ucfirst($id),
            ...$details[$id],
            'canonical' => 'https://vladis.dev/fredrin/' . ($id === 'about' ? '' : $id . '/'),
            'robots' => $id === 'analytics' ? 'noindex, follow' : 'index, follow, max-image-preview:large',
            'image' => 'https://vladis.dev/fredrin/assets/og/' . ($id === 'analytics' ? 'about' : $id) . '.png',
            'imageAlt' => 'Vlad Vovk — Design, Code & AI' . ($id === 'about' || $id === 'analytics' ? '' : ' — ' . ucfirst($id)),
        ];
    }
    $html = file_get_contents(dirname(__DIR__) . '/index.html');
    foreach ($pages as $id => &$page) $page['schema'] = portfolio_schema($id, $page, $html);
    unset($page);
    return $pages;
}

function portfolio_json(mixed $value): string
{
    return json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
        | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR);
}

function portfolio_render(string $section, array $pages): string
{
    $html = file_get_contents(dirname(__DIR__) . '/index.html');
    $html = preg_replace('~<title>.*?</title>~s', '<title>'
        . htmlspecialchars($pages[$section]['title'], ENT_QUOTES, 'UTF-8') . '</title>', $html, 1);
    $html = preg_replace('~<meta name="robots"[^>]*>~', '<meta name="robots" content="' . $pages[$section]['robots'] . '" />', $html, 1);
    $html = str_replace('<!-- portfolio:metadata -->', portfolio_seo_head($pages[$section]), $html);
    $html = preg_replace_callback('~<section id="([a-z]+)"([^>]*)>~',
        static function (array $match) use ($section, $pages): string {
            if (!isset($pages[$match[1]])) return $match[0];
            $attributes = preg_replace('~\s+hidden(?:="[^"]*")?~', '', $match[2]);
            return '<section id="' . $match[1] . '"' . $attributes
                . ($match[1] === $section ? '' : ' hidden') . '>';
        }, $html);
    $html = preg_replace_callback('~<a\b[^>]*\bid="nav-([a-z]+)"[^>]*>~',
        static function (array $match) use ($section): string {
            $tag = preg_replace('~\s+(?:class="active"|aria-current="page")~', '', $match[0]);
            return $match[1] === $section
                ? substr($tag, 0, -1) . ' class="active" aria-current="page">' : $tag;
        }, $html);
    $html = preg_replace_callback('~(<button class="mobile-section-toggle".*?<span>).*?(</span>)~s',
        static fn(array $match): string => $match[1] . $pages[$section]['label'] . $match[2], $html, 1);
    return str_replace('</head>', '<script id="portfolio-pages" type="application/json">'
        . portfolio_json($pages) . '</script>' . "\n  </head>", $html);
}
