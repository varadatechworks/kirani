BEGIN;

CREATE TABLE IF NOT EXISTS api_rate_limit_buckets (
 key_hash char(64) PRIMARY KEY CHECK(key_hash ~ '^[0-9a-f]{64}$'),
 window_started_at timestamptz NOT NULL,
 request_count integer NOT NULL CHECK(request_count > 0),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_rate_limit_buckets_updated_idx
 ON api_rate_limit_buckets(updated_at);

COMMIT;
