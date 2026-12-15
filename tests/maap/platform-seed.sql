INSERT INTO website (website_id, name, domain, user_id, created_by)
SELECT :'app', 'Benchmark', 'app.ios', user_id, user_id FROM "user" WHERE username = 'admin';

INSERT INTO session (website_id, session_id, distinct_id, created_at)
SELECT :'app', md5(i::text)::uuid, md5(i::text), current_date - 30
FROM generate_series(1, :users) i;

INSERT INTO website_event (website_id, event_id, session_id, visit_id, created_at,
                           url_path, event_type, event_name)
SELECT :'app', gen_random_uuid(), md5((1 + i % :users)::text)::uuid, gen_random_uuid(),
       current_date - 30 + i * interval '1 minute', '/home', 2, 'Opened'
FROM generate_series(0, :users * 10 - 1) i;

INSERT INTO event_data (event_data_id, website_id, website_event_id, created_at,
                        data_key, data_type, string_value)
SELECT gen_random_uuid(), website_id, event_id, created_at,
       coalesce((ARRAY['platform', 'tier', 'TelemetryDeck.SDK.name', 'TelemetryDeck.SDK.version',
                       'TelemetryDeck.AppInfo.version', 'TelemetryDeck.AppInfo.buildNumber',
                       'TelemetryDeck.Device.systemVersion'])[k], 'prop' || k), 1,
       coalesce((ARRAY[CASE WHEN i % 2 = 0 THEN 'iOS' ELSE 'Android' END,
                       CASE WHEN i % 5 = 0 THEN 'paid' ELSE 'free' END,
                       'Swift', '2.0', '1.1', '101', '18.0'])[k], 'value' || (i % 100))
FROM (SELECT *, row_number() OVER (ORDER BY created_at) AS i FROM website_event) e
CROSS JOIN generate_series(1, 39) k
WHERE k < 39 OR i <= :users * 40 / 7;

VACUUM ANALYZE;
