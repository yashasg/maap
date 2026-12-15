-- NULL counts are the durable work queue. Missing days also read from raw events.
CREATE TABLE daily_event_counts (
  website_id uuid NOT NULL,
  day timestamptz NOT NULL,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  counts jsonb,
  PRIMARY KEY (website_id, day)
);
CREATE INDEX daily_event_counts_dirty ON daily_event_counts (day) WHERE counts IS NULL;

CREATE FUNCTION dirty_event_days() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO daily_event_counts (website_id, day)
  SELECT DISTINCT website_id, date_trunc('day', created_at, 'UTC') FROM changed
  WHERE event_type = 2 AND event_name <> '' AND created_at IS NOT NULL
  ORDER BY 1, 2
  ON CONFLICT (website_id, day) DO UPDATE SET counts = NULL, revision = excluded.revision;
  RETURN NULL;
END $$;

CREATE TRIGGER event_days_insert AFTER INSERT ON website_event
  REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION dirty_event_days();
CREATE TRIGGER event_days_delete AFTER DELETE ON website_event
  REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION dirty_event_days();

-- Column-specific triggers cannot use transition tables. Don't enqueue the
-- dimension projection (or its backfill) for every property batch.
CREATE FUNCTION move_event_day() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO daily_event_counts (website_id, day)
  SELECT DISTINCT website_id, date_trunc('day', created_at, 'UTC')
  FROM (VALUES (OLD.website_id, OLD.created_at), (NEW.website_id, NEW.created_at)) e(website_id, created_at)
  WHERE created_at IS NOT NULL ORDER BY 1, 2
  ON CONFLICT (website_id, day) DO UPDATE SET counts = NULL, revision = excluded.revision;
  RETURN NULL;
END $$;
CREATE TRIGGER event_days_update AFTER UPDATE OF website_id, created_at, event_type, event_name, tag
  ON website_event FOR EACH ROW WHEN (OLD.event_type = 2 OR NEW.event_type = 2)
  EXECUTE FUNCTION move_event_day();

CREATE FUNCTION clear_event_days() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  TRUNCATE daily_event_counts;
  RETURN NULL;
END $$;
CREATE TRIGGER event_days_truncate AFTER TRUNCATE ON website_event
  FOR EACH STATEMENT EXECUTE FUNCTION clear_event_days();

INSERT INTO daily_event_counts (website_id, day)
SELECT DISTINCT website_id, date_trunc('day', created_at, 'UTC') FROM website_event
WHERE event_type = 2 AND event_name <> '' AND created_at IS NOT NULL
ON CONFLICT DO NOTHING;
