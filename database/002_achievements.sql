-- Reclassify derived achievements without changing collected visitor events.
-- Repeatable: event milestone keys prevent duplicate awards on retry.
INSERT INTO events (event_key, session_id, event_name, section, occurred_at, properties, dedup_key)
SELECT UUID(), source.session_id, 'achievement_completed', 'analytics', MIN(source.occurred_at),
    JSON_OBJECT('achievement', source.achievement), CONCAT('achievement:', source.achievement)
FROM (
    SELECT session_id, occurred_at,
        CASE
            WHEN event_name = 'page_error' AND properties->>'$.page' = '404' THEN 'found_404'
            WHEN event_name = 'theme_changed' AND properties->>'$.base' = 'light' THEN 'light_mode'
            WHEN event_name = 'theme_saved' AND CAST(properties->>'$.changed_tokens' AS UNSIGNED) > 0 THEN 'custom_theme'
            WHEN event_name = 'meo_finale_reached' THEN 'meo_finale'
        END AS achievement
    FROM events
    WHERE event_name IN ('page_error', 'theme_changed', 'theme_saved', 'meo_finale_reached')
) AS source
WHERE source.achievement IS NOT NULL
GROUP BY source.session_id, source.achievement
ON DUPLICATE KEY UPDATE id = id;

UPDATE sessions AS s
SET summary = JSON_SET(summary,
    '$.achievements', COALESCE((
        SELECT JSON_ARRAYAGG(JSON_UNQUOTE(e.properties->'$.achievement'))
        FROM events AS e WHERE e.session_id = s.id AND e.event_name = 'achievement_completed'
        AND e.properties->>'$.achievement' IN ('found_404', 'light_mode', 'custom_theme', 'meo_finale')
    ), JSON_ARRAY()),
    '$.events', (
        SELECT COUNT(*) FROM events AS e WHERE e.session_id = s.id
        AND NOT (e.event_name = 'achievement_completed'
            AND COALESCE(e.properties->>'$.achievement', '') NOT IN ('found_404', 'light_mode', 'custom_theme', 'meo_finale'))
    )
);
