-- Only run in the browser benchmark's private, newly migrated database.
INSERT INTO "user" (user_id, username, role, password)
SELECT md5('reader')::uuid, 'reader', 'user', password FROM "user" WHERE username = 'admin';

INSERT INTO website (website_id, name, domain, user_id, created_by)
SELECT id, name, domain, md5('reader')::uuid, md5('reader')::uuid
FROM (VALUES (:'app'::uuid, 'Benchmark', 'app.ios'),
             (md5('second')::uuid, 'Other app', 'app.android')) sites(id, name, domain);

INSERT INTO session (website_id, session_id, distinct_id, created_at)
SELECT :'app', md5(i::text)::uuid, md5(i::text), '2026-11-01'
FROM generate_series(1, 70) i;

INSERT INTO website_event (website_id, event_id, session_id, visit_id, created_at,
                           url_path, event_type, event_name)
SELECT :'app', md5(i::text)::uuid, md5((1 + i % 70)::text)::uuid, md5(i::text)::uuid,
       date '2026-11-01' + i * interval '1 hour', '/home', 2, 'Opened'
FROM generate_series(0, 699) i;

INSERT INTO event_data (event_data_id, website_id, website_event_id, created_at,
                        data_key, data_type, string_value)
SELECT gen_random_uuid(), website_id, event_id, created_at, key, 1, value
FROM website_event CROSS JOIN LATERAL (VALUES
  ('platform', CASE WHEN extract(hour FROM created_at)::int % 2 = 0 THEN 'iOS' ELSE 'Android' END),
  ('TelemetryDeck.SDK.name', 'Swift'), ('TelemetryDeck.SDK.version', '2.0'),
  ('TelemetryDeck.AppInfo.version', '1.1'), ('TelemetryDeck.AppInfo.buildNumber', '101'),
  ('TelemetryDeck.Device.systemVersion', '18.0')
) properties(key, value);

INSERT INTO annotation (annotation_id, website_id, date, note)
VALUES (md5('release')::uuid, :'app', '2026-11-14', 'Release');

INSERT INTO board (board_id, type, name, description, user_id, parameters)
VALUES (:'board', 'website', 'Release health', '', md5('reader')::uuid,
  jsonb_build_object('websiteId', :'app'::text, 'rows', '[{"id":"row","columns":[
    {"id":"count","component":{"type":"EventStatCard","title":"Opens","props":{"eventName":"Opened"}}},
    {"id":"breakdown","component":{"type":"EventPropertyBreakdown","title":"Platforms",
      "props":{"eventName":"Opened","propertyName":"platform"}}}
  ]}]'::jsonb));

INSERT INTO share (share_id, entity_id, name, share_type, slug, parameters)
VALUES (md5('public board')::uuid, :'board', 'Shared board', 4, 'bench-board', '{}'),
       (md5('public site')::uuid, :'app', 'Shared site', 1, 'bench-site', '{"overview":true,"events":true}');

\if :extended
INSERT INTO link (link_id, name, slug, url, user_id)
VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Launch link', 'launch-link', 'http://127.0.0.1/launch', md5('reader')::uuid);
INSERT INTO pixel (pixel_id, name, slug, user_id)
VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Launch pixel', 'launch-pixel', md5('reader')::uuid);

INSERT INTO session_replay (replay_id, website_id, session_id, visit_id, chunk_index,
                            events, event_count, started_at, ended_at, created_at)
SELECT md5('replay')::uuid, website_id, session_id, visit_id, 0, decode(:'replay', 'base64'), 3,
       created_at, created_at + interval '8 seconds', created_at
FROM website_event WHERE event_id = md5('0')::uuid;
\endif
ANALYZE;
