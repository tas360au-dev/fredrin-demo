<?php
declare(strict_types=1);

function portfolio_page_details(): array
{
    return [
        'about' => [
            'title' => 'Vlad Vovk — Product Design, UX/UI, Code & AI',
            'description' => 'Vlad Vovk builds digital products across product design, UX/UI, development and AI. Explore 20+ years of experience, selected projects and skills.',
            'type' => 'ProfilePage',
        ],
        'projects' => [
            'title' => 'Projects — Product Design, Development & AI | Vlad Vovk',
            'description' => 'Explore Vlad Vovk’s work: Tas360, Bentar8, BaliBase, Urban CMS and more. Product design, UX/UI, immersive platforms and AI-assisted workflows.',
            'type' => 'CollectionPage',
        ],
        'experience' => [
            'title' => 'Experience — Product Design & Development | Vlad Vovk',
            'description' => 'Vlad Vovk’s 20+ years in design and development, including Tas360, Urban CGI, Grade Creative, Enlang and Telemark IT.',
            'type' => 'WebPage',
        ],
        'skills' => [
            'title' => 'Skills — UX/UI, Frontend, AI & Automation | Vlad Vovk',
            'description' => 'Explore Vlad Vovk’s skills in product design, UX/UI, Figma, frontend development, AI, workflow automation, analytics, SEO and GEO.',
            'type' => 'WebPage',
        ],
        'contact' => [
            'title' => 'Contact Vlad Vovk — Product Design, Code & AI',
            'description' => 'Contact Vlad Vovk by email, LinkedIn or WhatsApp to discuss product design, UX/UI, development and AI projects.',
            'type' => 'ContactPage',
        ],
        'analytics' => [
            'title' => 'Portfolio Analytics | Vlad Vovk',
            'description' => 'Explore how people interact with Vlad Vovk’s portfolio: anonymous sessions, engagement, achievements and Meo analytics.',
            'type' => 'WebPage',
        ],
    ];
}

// Derive project entities from the visible cards so facts have one source.
function portfolio_project_list(string $html): array
{
    preg_match_all('~<details\b[^>]*data-project="([^"]+)"[^>]*>(.*?)</details>~s', $html, $cards, PREG_SET_ORDER);
    $items = [];
    foreach ($cards as $card) {
        if ($card[1] === 'your-next-project') continue;
        if (!preg_match('~<h3>(.*?)</h3>~s', $card[2], $name)
            || !preg_match('~<p class="project-description">(.*?)</p>~s', $card[2], $description)) continue;
        $text = static fn(string $value): string => html_entity_decode(strip_tags($value), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $url = 'https://vladis.dev/fredrin/projects/#project-' . $card[1];
        $work = [
            '@type' => 'CreativeWork', '@id' => $url,
            'name' => $text($name[1]), 'description' => $text($description[1]),
            'url' => $url, 'creator' => ['@id' => 'https://vladis.dev/fredrin/#person'],
        ];
        if (preg_match('~<a\b[^>]*href="(https://[^"]+)"~', $card[2], $link)) {
            $work['mainEntityOfPage'] = html_entity_decode($link[1], ENT_QUOTES | ENT_HTML5, 'UTF-8');
        }
        $items[] = ['@type' => 'ListItem', 'position' => count($items) + 1, 'item' => $work];
    }
    return ['@type' => 'ItemList', '@id' => 'https://vladis.dev/fredrin/projects/#project-list',
        'name' => 'Selected projects by Vlad Vovk', 'numberOfItems' => count($items),
        'itemListElement' => $items];
}

function portfolio_schema(string $section, array $page, string $html): array
{
    $root = 'https://vladis.dev/fredrin/';
    $person = [
        '@type' => 'Person', '@id' => $root . '#person',
        'name' => 'Vlad Vovk', 'url' => $root,
        'image' => $root . 'assets/profile-avatar.jpg',
        'sameAs' => ['https://www.linkedin.com/in/vla-dis/'],
    ];
    $website = [
        '@type' => 'WebSite', '@id' => $root . '#website', 'url' => $root,
        'name' => 'Vlad Vovk — Design, Code & AI', 'inLanguage' => 'en',
        'publisher' => ['@id' => $root . '#person'],
    ];
    $webpage = [
        '@type' => $page['type'], '@id' => $page['canonical'] . '#webpage',
        'url' => $page['canonical'], 'name' => $page['title'],
        'description' => $page['description'], 'inLanguage' => 'en',
        'isPartOf' => ['@id' => $root . '#website'],
        'about' => ['@id' => $root . '#person'],
        'primaryImageOfPage' => [
            '@type' => 'ImageObject', 'url' => $page['image'], 'width' => 1200, 'height' => 630,
        ],
    ];
    if ($section === 'about') $webpage['mainEntity'] = ['@id' => $root . '#person'];
    $graph = [$person, $website, $webpage];
    if ($section === 'projects') {
        $webpage['mainEntity'] = ['@id' => $root . 'projects/#project-list'];
        $graph[2] = $webpage;
        $graph[] = portfolio_project_list($html);
    }
    return ['@context' => 'https://schema.org', '@graph' => $graph];
}

function portfolio_seo_head(array $page): string
{
    $escape = static fn(string $text): string => htmlspecialchars($text, ENT_QUOTES, 'UTF-8');
    $tags = [
        '<meta name="description" content="' . $escape($page['description']) . '" />',
        '<link rel="canonical" href="' . $escape($page['canonical']) . '" />',
        '<link rel="sitemap" type="application/xml" href="/fredrin/sitemap.xml" title="Sitemap" />',
        '<link rel="alternate" type="text/plain" href="/fredrin/llms.txt" title="Site guide for AI assistants" />',
    ];
    foreach ([
        'og:type' => 'website', 'og:site_name' => 'Vlad Vovk — Design, Code & AI',
        'og:locale' => 'en_US', 'og:title' => $page['title'],
        'og:description' => $page['description'], 'og:url' => $page['canonical'],
        'og:image' => $page['image'], 'og:image:secure_url' => $page['image'],
        'og:image:type' => 'image/png', 'og:image:width' => '1200', 'og:image:height' => '630',
        'og:image:alt' => $page['imageAlt'],
    ] as $property => $value) {
        $tags[] = '<meta property="' . $property . '" content="' . $escape($value) . '" />';
    }
    foreach ([
        'twitter:card' => 'summary_large_image', 'twitter:title' => $page['title'],
        'twitter:description' => $page['description'], 'twitter:image' => $page['image'],
        'twitter:image:alt' => $page['imageAlt'],
    ] as $name => $value) {
        $tags[] = '<meta name="' . $name . '" content="' . $escape($value) . '" />';
    }
    $tags[] = '<script id="structured-data" type="application/ld+json">' . portfolio_json($page['schema']) . '</script>';
    return implode("\n    ", $tags);
}
