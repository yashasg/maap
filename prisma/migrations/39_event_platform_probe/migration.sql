-- Keep this a single statement: PostgreSQL disallows CONCURRENTLY in a transaction.
CREATE INDEX CONCURRENTLY "event_data_platform_probe_idx"
    ON "event_data" ("website_id", "website_event_id", "created_at")
    INCLUDE ("string_value")
    WHERE "data_key" = 'platform' AND "data_type" = 1;
