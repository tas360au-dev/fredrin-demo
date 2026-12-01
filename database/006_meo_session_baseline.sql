-- One immutable global-time snapshot per session. Existing sessions initialize
-- it on their next ingestion, excluding their own already-credited time.
SET @add_meo_baseline = IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sessions' AND COLUMN_NAME = 'meo_baseline_ms'),
    'SELECT 1', 'ALTER TABLE sessions ADD COLUMN meo_baseline_ms BIGINT UNSIGNED NULL');
PREPARE meo_baseline_ddl FROM @add_meo_baseline;
EXECUTE meo_baseline_ddl;
DEALLOCATE PREPARE meo_baseline_ddl;
