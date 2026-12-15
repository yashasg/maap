CREATE TABLE "website_browser_origin" (
  "website_id" UUID NOT NULL REFERENCES "website"("website_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "origin" TEXT NOT NULL,
  PRIMARY KEY ("website_id", "origin")
);

CREATE INDEX "website_browser_origin_origin_idx" ON "website_browser_origin" ("origin");

INSERT INTO "website_browser_origin" ("website_id", "origin")
SELECT "website_id", 'https://chaal.kashiworks.com'
FROM "website"
WHERE "website_id" = '01d01b43-ca5c-4079-9b35-f271a5dc0778'
  AND "domain" = 'https://apps.apple.com/us/app/chaal-chess-position-analyzer/id6796217523'
  AND "deleted_at" IS NULL;
