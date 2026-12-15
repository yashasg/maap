-- Existing events stay on the raw read path until the incremental backfill reaches them.
ALTER TABLE website_event
  ADD COLUMN dimensions_ready boolean NOT NULL DEFAULT false,
  ADD COLUMN sdk_name varchar(500),
  ADD COLUMN sdk_version varchar(500),
  ADD COLUMN app_version varchar(500),
  ADD COLUMN build_number varchar(500),
  ADD COLUMN system_version varchar(500),
  ADD COLUMN platforms varchar(500)[] NOT NULL DEFAULT '{}';

-- Both collectors append flattened rows in batches. Update an event once per
-- statement, preserving keys from other batches and string-typed platform matches.
CREATE FUNCTION project_event_dimensions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE website_event e SET
    sdk_name = coalesce(d.sdk_name, e.sdk_name),
    sdk_version = coalesce(d.sdk_version, e.sdk_version),
    app_version = coalesce(d.app_version, e.app_version),
    build_number = coalesce(d.build_number, e.build_number),
    system_version = coalesce(d.system_version, e.system_version),
    platforms = e.platforms || d.platforms
  FROM (
    SELECT website_id, website_event_id,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.SDK.name') AS sdk_name,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.SDK.version') AS sdk_version,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.AppInfo.version') AS app_version,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.AppInfo.buildNumber') AS build_number,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.Device.systemVersion') AS system_version,
      array_agg(string_value) FILTER (WHERE data_key = 'platform' AND data_type = 1 AND string_value IS NOT NULL) AS platforms
    FROM inserted
    WHERE data_key IN ('TelemetryDeck.SDK.name', 'TelemetryDeck.SDK.version', 'TelemetryDeck.AppInfo.version',
                       'TelemetryDeck.AppInfo.buildNumber', 'TelemetryDeck.Device.systemVersion', 'platform')
    GROUP BY website_id, website_event_id
  ) d
  WHERE e.website_id = d.website_id AND e.event_id = d.website_event_id;
  RETURN NULL;
END $$;

CREATE TRIGGER event_dimensions_insert AFTER INSERT ON event_data
  REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION project_event_dimensions();

ALTER TABLE website_event ALTER COLUMN dimensions_ready SET DEFAULT true;
