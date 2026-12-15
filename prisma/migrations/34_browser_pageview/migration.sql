CREATE TABLE browser_pageview (
    event_id uuid PRIMARY KEY REFERENCES website_event(event_id) ON DELETE CASCADE
);
