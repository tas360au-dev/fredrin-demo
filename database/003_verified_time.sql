-- Cache server-bounded increments; retain original reports for audit and retry handling.
SET @add_time_credit = IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'credited_ms'),
    'SELECT 1', 'ALTER TABLE events ADD COLUMN credited_ms INT UNSIGNED NULL');
PREPARE time_credit_ddl FROM @add_time_credit;
EXECUTE time_credit_ddl;
DEALLOCATE PREPARE time_credit_ddl;

SET @add_activity_index = IF(
    EXISTS(SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sessions' AND INDEX_NAME = 'sessions_activity'),
    'SELECT 1', 'ALTER TABLE sessions ADD INDEX sessions_activity (last_seen)');
PREPARE activity_index_ddl FROM @add_activity_index;
EXECUTE activity_index_ddl;
DEALLOCATE PREPARE activity_index_ddl;
