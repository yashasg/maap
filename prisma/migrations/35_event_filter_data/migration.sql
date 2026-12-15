-- Only filter discovery and predicates see the platform of verified, untagged pageviews.
CREATE VIEW event_filter_data AS
SELECT website_id, website_event_id, created_at, data_key, data_type, string_value, number_value, date_value
FROM event_data
UNION ALL
SELECT e.website_id, e.event_id, e.created_at, 'platform'::varchar, 1, 'web'::varchar, NULL::numeric, NULL::timestamptz
FROM browser_pageview b
JOIN website_event e ON e.event_id = b.event_id
WHERE e.event_type = 1;
