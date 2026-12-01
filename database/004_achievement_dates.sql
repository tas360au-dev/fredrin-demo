-- Derived awards belong to their trigger time, not the last event of an offline batch.
UPDATE events AS award
JOIN (
    SELECT source.session_id, source.achievement, MIN(source.occurred_at) AS triggered_at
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
) AS trigger_time
    ON award.session_id = trigger_time.session_id
    AND award.properties->>'$.achievement' = trigger_time.achievement
SET award.occurred_at = trigger_time.triggered_at
WHERE award.event_name = 'achievement_completed';

-- Refresh derived daily activity caches with the existing resumable PHP backfill.
UPDATE sessions SET summary = JSON_REMOVE(summary, '$.activity_days');
