-- The (website_id, created_at, data_key) index also covers site/time ranges.
-- Keep this a single statement: PostgreSQL disallows CONCURRENTLY in a transaction.
DROP INDEX CONCURRENTLY IF EXISTS "event_data_website_id_created_at_idx";
