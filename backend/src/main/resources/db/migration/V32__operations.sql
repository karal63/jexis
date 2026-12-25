CREATE TABLE stripe_webhook_failures (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id varchar(255) NOT NULL,
    event_type varchar(255) NOT NULL,
    failed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    reason varchar(255) NOT NULL
);
CREATE INDEX webhook_failure_time_idx ON stripe_webhook_failures(failed_at DESC, id DESC);

CREATE TABLE job_monitor (
    job varchar(100) PRIMARY KEY,
    status varchar(16) NOT NULL,
    started_at timestamptz NOT NULL,
    finished_at timestamptz,
    failures bigint NOT NULL DEFAULT 0,
    last_failure_at timestamptz,
    reason varchar(255)
);
