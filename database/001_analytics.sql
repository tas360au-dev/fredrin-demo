CREATE TABLE IF NOT EXISTS visitors (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    visitor_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    first_seen DATETIME(3) NOT NULL,
    last_seen DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    session_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    visitor_id BIGINT UNSIGNED NOT NULL,
    started_at DATETIME(3) NOT NULL,
    last_seen DATETIME(3) NOT NULL,
    device VARCHAR(16) NOT NULL,
    browser VARCHAR(16) NOT NULL,
    returning_visitor BOOLEAN NOT NULL DEFAULT FALSE,
    summary JSON NOT NULL,
    FOREIGN KEY (visitor_id) REFERENCES visitors(id),
    INDEX sessions_period (started_at),
    INDEX sessions_visitor (visitor_id, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    event_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    session_id BIGINT UNSIGNED NOT NULL,
    event_name VARCHAR(48) NOT NULL,
    section VARCHAR(24) NOT NULL,
    occurred_at DATETIME(3) NOT NULL,
    received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    properties JSON NOT NULL,
    dedup_key VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id),
    UNIQUE KEY events_milestone (session_id, dedup_key),
    INDEX events_session (session_id, occurred_at, id),
    INDEX events_type (event_name, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
