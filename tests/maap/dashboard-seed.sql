-- Growing traffic keeps even the 90-day comparison populated and distinct.
CREATE TEMP TABLE fixture AS
SELECT row_number() OVER (ORDER BY age DESC, i) AS id, :'until'::date - age AS day,
       (age * 37 + i) % :users AS person,
       CASE WHEN (age + i) % 3 = 0 THEN 'Checkout' ELSE 'Opened' END AS action,
       CASE WHEN i % 2 = 0 THEN 'iOS' ELSE 'Android' END AS platform,
       CASE WHEN i % 5 = 0 THEN 'paid' ELSE 'free' END AS tier,
       (ARRAY['search', 'social', 'direct'])[1 + (age + i * 2) % 3] AS channel,
       (ARRAY['US', 'DE', 'JP', 'GB'])[1 + (age + i) % 4] AS region
FROM generate_series(1, 180) age
CROSS JOIN LATERAL generate_series(0, (CASE WHEN age <= 7 THEN 600 WHEN age <= 30 THEN 400
                                           WHEN age <= 90 THEN 310 ELSE 200 END) / :scale - 1) i;

INSERT INTO website (website_id, name, domain, user_id, created_by)
SELECT :'app', 'Dashboard', 'app.ios', user_id, user_id FROM "user" WHERE username = 'admin';

INSERT INTO session (website_id, session_id, distinct_id, created_at)
SELECT :'app', md5(person::text)::uuid, md5(person::text), min(day)
FROM fixture GROUP BY person;

INSERT INTO website_event (website_id, event_id, session_id, visit_id, created_at,
                           url_path, event_type, event_name)
SELECT :'app', md5('e' || id)::uuid, md5(person::text)::uuid, md5('v' || id)::uuid,
       day + (id % 1440) * interval '1 minute', '/home', 2, action
FROM fixture ORDER BY id;

INSERT INTO event_data (event_data_id, website_id, website_event_id, created_at,
                        data_key, data_type, string_value)
SELECT md5(id || ':' || k)::uuid, :'app', md5('e' || id)::uuid,
       day + (id % 1440) * interval '1 minute',
       coalesce((ARRAY['platform', 'tier', 'channel', 'region', 'TelemetryDeck.SDK.name',
                       'TelemetryDeck.SDK.version', 'TelemetryDeck.AppInfo.version',
                       'TelemetryDeck.AppInfo.buildNumber', 'TelemetryDeck.Device.systemVersion'])[k],
                'custom.property.' || ((id + k) % 115)), 1,
       coalesce((ARRAY[platform, tier, channel, region, 'Swift', '2.0', '1.1', '101', '18.0'])[k],
                'value-' || (id % 100))
FROM fixture CROSS JOIN generate_series(1, 37) k ORDER BY id, k;

-- Missing rollups use raw reads. Don't benchmark the startup worker rebuilding 180 days.
DELETE FROM daily_event_counts;
VACUUM ANALYZE;

-- Oracle from the source rows, independent of report queries and projected dimensions.
SELECT json_agg(f) FROM fixture f;
