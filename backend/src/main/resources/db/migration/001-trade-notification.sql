-- 在已有 campus_trade 数据库执行一次；已有数据库无需重新执行根目录的 database.sql。
CREATE TABLE IF NOT EXISTS trade_notification_outbox (
    trade_id BIGINT PRIMARY KEY,
    attempts INT NOT NULL DEFAULT 0,
    next_retry_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notification_retry (next_retry_at)
);
CREATE TABLE IF NOT EXISTS trade_notification_receipt (
    event_key VARCHAR(100) PRIMARY KEY,
    consumed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
