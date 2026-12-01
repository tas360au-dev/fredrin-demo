-- Ordinary Analytics activity is retained as raw history, but no longer counted.
-- Remove only derived theme awards whose sole trigger was on Analytics.
DELETE award FROM events AS award
JOIN events AS ignored ON ignored.session_id = award.session_id AND ignored.section = 'analytics'
    AND ((award.properties->>'$.achievement' = 'light_mode'
            AND ignored.event_name = 'theme_changed' AND ignored.properties->>'$.base' = 'light')
        OR (award.properties->>'$.achievement' = 'custom_theme'
            AND ignored.event_name = 'theme_saved' AND CAST(ignored.properties->>'$.changed_tokens' AS UNSIGNED) > 0))
LEFT JOIN events AS source ON source.session_id = award.session_id AND source.section <> 'analytics'
    AND ((award.properties->>'$.achievement' = 'light_mode'
            AND source.event_name = 'theme_changed' AND source.properties->>'$.base' = 'light')
        OR (award.properties->>'$.achievement' = 'custom_theme'
            AND source.event_name = 'theme_saved' AND CAST(source.properties->>'$.changed_tokens' AS UNSIGNED) > 0))
WHERE award.event_name = 'achievement_completed' AND source.id IS NULL;

-- Re-date retained theme awards to their earliest eligible trigger.
UPDATE events AS award
JOIN (
    SELECT session_id, event_name, MIN(occurred_at) AS triggered_at
    FROM events WHERE section <> 'analytics'
        AND ((event_name = 'theme_changed' AND properties->>'$.base' = 'light')
            OR (event_name = 'theme_saved' AND CAST(properties->>'$.changed_tokens' AS UNSIGNED) > 0))
    GROUP BY session_id, event_name
) AS source ON source.session_id = award.session_id
    AND ((award.properties->>'$.achievement' = 'light_mode' AND source.event_name = 'theme_changed')
        OR (award.properties->>'$.achievement' = 'custom_theme' AND source.event_name = 'theme_saved'))
SET award.occurred_at = source.triggered_at WHERE award.event_name = 'achievement_completed';

-- The resumable PHP backfill recalculates summaries and credited time.
UPDATE sessions SET summary = JSON_REMOVE(summary, '$.activity_days');
