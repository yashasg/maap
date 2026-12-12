-- CreateIndex
CREATE INDEX IF NOT EXISTS "event_data_website_id_website_event_id_data_key_idx" ON "event_data"("website_id", "website_event_id", "data_key");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "session_website_id_distinct_id_idx" ON "session"("website_id", "distinct_id");
