# Maap operator runbook

**Pending operator work.** This directory does not provision infrastructure, publish images, or configure the edge. Start with an approved Linux host with Docker Engine and Compose v2, the released `linux/amd64` image, and a human-provided tunnel token, SDK URL and Access-protected dashboard URL. Do not start the connector until the dashboard is protected. The supplied route must leave `/v2` **and** `/v2/*` ungated: Next redirects the SDK's trailing-slash POST `/v2/` to `/v2`. `/mcp` bypasses Access but requires an Umami API key. No app or DB port is published; the connector reaches `http://umami:3000` on the Compose network.

## Run a release

**Visitor location through the tunnel.** On the Cloudflare zone that serves the SDK's public hostname, open **Rules → Settings → Managed Transforms** and enable [Add visitor location headers](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#add-visitor-location-headers). Cloudflare adds `CF-IPCountry`, `CF-Region-Code` and `CF-IPCity` (when known) to the origin request before `cloudflared` forwards it to Maap. No connector restart, app change or MaxMind database is required. **Network → IP Geolocation** alone supplies only the country.

Verify with a fresh SDK session sent to the public hostname. Open the session in Maap and check its country, region and city. These are estimates for the visitor's public IP (possibly a VPN exit), not the VM's location or device GPS. Requests made directly to the origin bypass Cloudflare. Changing the zone does not retroactively locate old visits.

Default-branch pushes by the repository owner publish `ghcr.io/yashasg/umami-td:<git-sha>` (Rust, also tagged `<git-sha>-rust`) and `<git-sha>-node` (migration and rollback companion). The workflow invokes `/opt/maap/deploy.sh <git-sha>` on `maap-vm` (`us-west1-b`) over Google Cloud IAP using Workload Identity Federation (OIDC). The script atomically updates `/opt/maap/.env`, brings up the DB, backs up an existing installation to `/var/backups/maap` before migration, verifies `/api/heartbeat`, and starts `cloudflared` once `TUNNEL_TOKEN` is configured.

For manual setup or inspection on the host:

1. Copy the contents of this directory from the approved release into a root-owned runtime directory **outside any checkout/build context**, e.g. `/opt/maap`. Keep this directory and the `maap` project name stable between releases so `pgdata` is reused. Run the following there as the stack operator. On **first install only**:

   ```sh
   umask 077
   test ! -e .env && install -m 0600 .env.example .env
   ```

2. Edit `.env` privately. Set `UMAMI_IMAGE_TAG` to the approved **full commit SHA** published for `ghcr.io/yashasg/umami-td`, not `latest` or a branch. Generate three independent 32-byte hex strings (`openssl rand -hex 32`): one each for `POSTGRES_PASSWORD`, `APP_SECRET`, and `TWO_FACTOR_ENCRYPTION_KEY`. Hex avoids URL escaping in `DATABASE_URL`; 2FA requires exactly 64 hex characters. Escrow secrets separately from DB dumps. Enter the provided `TUNNEL_TOKEN`; never paste tokens into a command, ticket or build log. Use `config --quiet`, not `config`, around real credentials.
3. Keep `TD_HOSTNAME=app.ios` (analytics label, **not** the public URL). `TD_ALLOWED_KEYS` is a comma-separated list of exact payload keys to store (no wildcards). It **replaces** the defaults. Blank retains every non-`TelemetryDeck.*` key and the SDK keys below. Combine the prefix and field name for an override, e.g. `TelemetryDeck.Retention.totalSessionsCount`.

   | Prefix | Default fields |
   | --- | --- |
   | `TelemetryDeck.AppInfo.` | `version`, `buildNumber`, `versionAndBuildNumber` |
   | `TelemetryDeck.Calendar.` | `hourOfDay`, `dayOfWeek`, `isWeekend`, `dayOfMonth`, `dayOfYear`, `weekOfYear`, `monthOfYear`, `quarterOfYear` |
   | `TelemetryDeck.Device.` | `architecture`, `modelName`, `operatingSystem`, `platform`, `orientation`, `screenResolutionWidth`, `screenResolutionHeight`, `screenScaleFactor`, `systemMajorVersion`, `systemVersion`, `timeZone` |
   | `TelemetryDeck.Error.` | `category`, `id` on `TelemetryDeck.Error.occurred` only |
   | `TelemetryDeck.Retention.` | `totalSessionsCount`, `averageSessionSeconds` |
   | `TelemetryDeck.RunContext.` | `isAppStore`, `isDebug`, `isSimulator`, `isTestFlight`, `language`, `locale`, `targetEnvironment` |
   | `TelemetryDeck.SDK.` | `name`, `version`, `nameAndVersion` |
   | `TelemetryDeck.UserPreference.` | `colorScheme`, `language`, `region`, `layoutDirection` |
   | `TelemetryDeck.Accessibility.` | `preferredContentSizeCategory`, `isBoldTextEnabled`, `isReduceMotionEnabled`, `isReduceTransparencyEnabled`, `isDarkerSystemColorsEnabled`, `shouldDifferentiateWithoutColor`, `isInvertColorsEnabled` |

   `TelemetryDeck.Device.systemMajorMinorVersion` still contributes to the OS label but is not stored as an event property by default. Activation needs both retention fields on the same identified signal. Calendar hours run from 1 to 24, weekdays from 1 (Monday) to 7 (Sunday). MAAP does not infer missing local time from the server clock.

   Both collectors trim accessibility values and accept only `XS`, `S`, `M`, `L`, `XL`, `XXL`, `XXXL`, `AccessibilityM`, `AccessibilityL`, `AccessibilityXL`, `AccessibilityXXL`, `AccessibilityXXXL` for size and `true`/`false` (case-insensitive) or `1`/`0` for accessibility flags. Invalid strings are omitted without dropping the signal. In release and test reports, false means **Off**; missing means **Not reported**. MAAP discarded filtered properties before storage, so its database and backups cannot recover them. Only newly ingested signals benefit.

   **Errors:** Use stable error IDs without personal data. If you set `TD_ALLOWED_KEYS`, include `TelemetryDeck.Error.id` for grouping and `TelemetryDeck.Error.category` for category filters. `TelemetryDeck.Error.message` remains opt-in.

   **Privacy:** These preferences are stored per signal across apps. Review disclosures before rollout; to exclude them, set an explicit list of the keys you want to keep. First-class dimensions and numeric `floatValue` are separate; filter sensitive data before sending. Leave `TD_TEST_WEBSITE_ID` blank to keep test signals on the app with `tag=test`; set a separate website UUID only to route them elsewhere.

   ```sh
   docker compose config --quiet
   docker compose pull
   docker compose up -d --wait --wait-timeout 240 db umami
   docker compose exec -T umami curl -fsS http://127.0.0.1:3000/api/heartbeat
   # Only after the supplied Access-protected route is ready:
   docker compose up -d --no-deps cloudflared
   docker compose ps
   docker stats --no-stream
   ```

   To read the most recent container health check (no public diagnostics endpoint):

   ```sh
   docker inspect --format '{{range .State.Health.Log}}{{printf "%s" .Output}}{{end}}' "$(docker compose ps -q umami)" | tail -n 1
   ```

   The JSON snapshot reports the main server's current and peak RSS and swap, the number of Node processes, the container working set and memory limit, and available host RAM, all memory values in MiB. Peak RSS is since that process started. Missing measurements and unlimited container limits are `null`; only the HTTP heartbeat determines health.

   ### Performance diagnostics

   Heavy Rust analytics reads share a limit of `max(1, MAAP_DB_MAX_CONNECTIONS - 3)` concurrent operations. Each parallel Overview query takes one slot; ingestion bypasses the limit and shares the existing SQLx pool. Use `--contention` with the benchmark below to include duplicate, comparison and Versions requests.

   Rust authorizes each Overview request before sharing work for the same user, app, reset date, timezone, query parameters and PostgreSQL snapshot. It retains up to 16 successful reports of at most 64 KiB each for five seconds. A hit still queries the rolling last hour; even unrelated writes can cause a miss. Use `--cache` to exercise reuse and invalidation. On a cold load, a full Overview plus its `comparison=true` prior period uses four report statements instead of six.

   `pnpm build:app` writes Brotli and gzip sidecars alongside immutable JS and CSS in `.next/static`. Keep these files with their originals when packaging Rust. The configurable public tracker still uses runtime compression.

   Run `python3 tests/maap/benchmark.py --matrix` from the repository root with Cargo and PostgreSQL tools (including `pg_stat_statements`) on PATH. This creates a disposable local cluster, not a production load test. Use `--smoke` for a small correctness check. The first profile matches the managed defaults: 4 MiB work memory, 10 pooled connections, no parallel workers per gather. This bounds per-query worker memory while concurrent requests still run independently. Compare p95s and correctness under the same host load before changing these settings.

   Rust reports `Server-Timing` on `/api/*` only, including Overview phases and `total` through compression, not network transfer. Every 60 seconds it logs a histogram per active route template (including `/mcp` and namespace ingestion; unmatched requests share `fallback`). All completed responses count, including errors and fast requests. Slow lines (`MAAP_SLOW_REQUEST_MS`, default 200, 0 disables only these lines) include internal ingestion phases when available, never added to headers.

   ```sh
   docker compose logs --timestamps --since 24h umami | grep -E 'request latency:|slow request:'
   ```

   For comparisons across releases, use the private `route-history` volume instead of container logs. Rust appends `[UTC flush timestamp, {route template: counts}]` as JSON lines every active minute and on graceful shutdown. Read them as the stack operator:

   ```sh
   docker compose exec -T umami sh -c 'cat "$MAAP_LATENCY_DIR"/routes-*.jsonl'
   ```

   The directory is mode `0700` and files are `0600`. Each write keeps today and the previous seven UTC dates, up to 32 MiB per day. A full file or write error logs a warning and drops that interval. A forced stop can lose the unfinished minute. Node and older releases do not write history. Don't count the same interval from both logs and history.

   Compare matching 24-hour windows before and after a release. Sum `counts` elementwise **per route**. The disjoint buckets have inclusive upper bounds in ms of `1,5,10,25,50,100,200,300,500,750,1000,2000,5000,10000,30000,+Inf`. Report volume and the first cumulative bucket reaching 50%, 95% and 99% of that volume (last bucket means >30s). Don't average percentiles or infer a distribution from slow lines. Flag gaps and changes in traffic mix.

   **Optional Rust self-monitoring:** Create a dedicated personal website. Set `MAAP_TELEMETRY_WEBSITE_ID` to its UUID in GitHub Actions repository variables (or `.env` for standalone Compose). Blank disables reporting on the next deploy. Keep the website and board private. Writes stop if the website is deleted, transferred to a team or shared directly. Sharing does not erase earlier events.

   Each `/v2` handler invocation queues one `ingestion_batch` event directly for storage, never another HTTP request. No client headers, IDs or payloads are copied. The writer saves up to 16 queued events per transaction. Queue overflow skips the incoming sample; a failed transaction drops its group. Both are logged. Missing data does not establish that the server was healthy.

   Board counts are **batches**, not signals. `status` and `duration_ms` cover handler responses. Parsed batches include `size`, `accepted`, `rejected`, `dropped`, `write_errors` (server-side rejections), `filtered` (test drops plus bots, which the API counts as accepted), and `validation_ms`, `acquire_ms`, `session_ms`, `event_ms`, `properties_ms`, `commit_ms`. HTTP 200 can include rejected signals. `outcome` groups a batch once, prioritizing write errors over rejections and filtering. Individual issue counts can overlap.

   Compose runs `db-stats` after database readiness on new and existing volumes. It installs `pg_stat_statements` if missing and checks the preloaded module before app startup. Exit 0 is expected. The restore drill preloads the module too and supports older dumps without the extension. Counters are not restored. At **both ends** of each window, save this snapshot privately; it omits SQL text and parameters:

   ```sh
   docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U umami -d umami --csv -c "
     SELECT now() AS captured, stats_reset, dealloc, queryid, toplevel,
            calls, total_exec_time AS total_ms, mean_exec_time AS mean_ms,
            shared_blks_hit, shared_blks_read, temp_blks_read, temp_blks_written
     FROM pg_stat_statements(false) CROSS JOIN pg_stat_statements_info
     WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
       AND userid = (SELECT oid FROM pg_roles WHERE rolname = current_user)
     ORDER BY queryid, toplevel;"
   ```

   Match `(queryid, toplevel)` within the same cluster. Subtract start from end for calls, total ms, shared hits/reads and temp reads/writes. Compute interval mean as `delta total_ms / delta calls` for positive calls, **not** a difference of means. Rank by interval total and compare per-call cost and blocks at similar volumes. Do not reset shared counters. If `stats_reset` or `dealloc` changed, counters decreased, or entries disappeared, repeat the window rather than assuming zero. Treat new entries separately.

   Compare container peaks, swap, host available RAM and restarts alongside latency under concurrent ingestion, reports and vacuum. PostgreSQL 16 defaults allow three autovacuum workers to inherit 64 MiB `maintenance_work_mem` each (up to 192 MiB of vacuum work, not reserved RSS) alongside 64 MiB shared buffers under the 320 MiB cap. Check `SHOW autovacuum_max_workers`, `SHOW autovacuum_work_mem`, `SHOW maintenance_work_mem` and dead-tuple trends before tuning. For controlled pool comparisons only, Rust accepts `MAAP_DB_MAX_CONNECTIONS` from 1 through 10 (unset: 10; invalid values stop startup).

   Record the SHA and pulled image digests. On new and existing volumes, Compose waits for `db-stats` and then `migrate` (Prisma `migrate deploy`) to exit successfully before starting the app. For subsequent releases, take and validate a backup first. If unhealthy, check `docker compose logs --tail=80 migrate umami db` privately and inspect memory/restart counts. Revert to the last healthy SHA only if the schema is compatible; otherwise plan recovery into a **fresh** volume from the pre-release backup. Never run `down -v` on production. Changing `POSTGRES_PASSWORD` in `.env` alone does not rotate a password in an existing volume.

   **Rollback:** To switch servers without changing the schema, set `MAAP_SERVER=node` in `.env` and repeat `docker compose up -d --wait --wait-timeout 240 umami` with the same approved SHA. Remove the setting to return to Rust. To redeploy a compatible earlier image, run **Maap image** on the default branch with `rollback_sha` set to its published full SHA. This runs the current checks without republishing or moving `latest`. The script detects pre-split images by inspecting the SHA image and checking for the old DB script. It sets `MAAP_LEGACY_TAG` for those releases only, so both services use the original image and the app skips duplicate migrations. Do not edit this generated override or change tags by hand. A missing companion on a split release is a failed deploy, not a rollback signal. Migrations never run backwards: 36 adds typed event dimensions and 37 adds daily rollups; keep these additive changes on a compatible rollback.

## Bootstrap Umami and verify a release

### Browser identity and collection isolation

Browser POSTs to `/api/send`, `/api/batch`, `/v2` (including namespace routes),
error collection, and `/api/record` must have an `Origin` hostname matching the
website's registered domain. `www` is equivalent to the bare hostname; other
subdomains are not. Thus `maap.kashiworks.com` cannot collect for `kashiworks.com`.
Payload hostnames and page URLs must also match for event/error collection.
Checks apply even with a valid cached session token. This prevents accidental
cross-site collection, not forged server requests: Origin is not authentication.
Native/server SDK requests without Origin retain their existing behavior.

For browser `/v2` requests, Maap ignores `clientUser` for visitor identity and uses
its existing anonymous session fingerprint: website ID, network IP, actual browser
User-Agent, and rotating server salt. Reloads within that salt period count new
pageviews without inventing new visitors. This uses no cookies or persistent
browser identifiers; IP/UA changes and salt rotation can still split visitors,
and shared IP/UA can merge them. Native `/v2` identities and app dimensions are unchanged.

**Kashiworks client contract:** keep appID `aa373682-082b-4b6c-baa8-8736d78d6c8d`
and collector `https://maap.kashiworks.com/v2/`. Send
`TelemetryDeck.Navigation.pathChanged` once per actual page view, with
`TelemetryDeck.Navigation.destinationPath` set to the page path (including any
desired query/hash). Browser fetch supplies Origin and User-Agent automatically.
No client identity change is required, even if the JavaScript SDK still generates
a random clientUser on reload. Do not replace it with a shared ID or persist it.
If forwarding through a server proxy, preserve the browser Origin, User-Agent,
and trusted client-IP context; otherwise the request is treated as native.

The Maap test console is a local, in-memory payload preview, not an ingestion
test. It installs neither tracker nor recorder, never writes production data,
and discards its preview when unmounted. No historical analytics are rewritten
by these collection changes.

Use the supplied protected URL, not a direct origin or a public port. These checks are **not yet performed**:

- [ ] `db` and `umami` healthy, `migrate` exited 0, connector running; no published ports. Confirm configured memory limits (`umami`, `migrate` and `db` 320 MiB each, `cloudflared` 64 MiB). Check container peaks during migration and concurrent ingestion and reporting, not just Rust RSS.
- [ ] After the stack settles, idle host RAM usage is **below 85%** (use `100 × (1 − MemAvailable/MemTotal)` from `/proc/meminfo`). After an approved host reboot, confirm all three services return without manual intervention, the heartbeat succeeds, and existing website data is still visible.
- [ ] On first install sign in as the seeded `admin` / `umami` and immediately replace the default password with **at least 24 random characters**. In **Settings → Security**, enroll an authenticator and test a fresh login. Store the TOTP secret and recovery codes in the approved password manager; share with authorized operators **only through that manager**. To require 2FA for everyone, turn on **Admin → Security** and verify another user is prompted to enroll; configuring the encryption key alone does **not** enforce 2FA. Keep its value stable across deployments/restores.
- [ ] In **Websites → Add website**, create separate production and test websites for the app with domain `app.ios` (or your chosen `TD_HOSTNAME`). Copy their actual website UUIDs from website settings. Give the production UUID to the SDK owner as `appID`. Set `TD_TEST_WEBSITE_ID` to the **test** UUID and run `docker compose up -d --wait umami` to apply the change. Website IDs identify projects; they are not credentials.
- [ ] Using an **actual iOS debug build** configured for the supplied SDK URL and test mode, navigate three distinct screens and send one named custom event without identifying data. Verify the signals appear on the **test** website in **under 60 seconds** and not on production. Confirm three pageviews with distinct paths, the named event under **Events**, and `App <version>` under **Browser**. Record elapsed time; neither a synthetic request nor an HTTP 200 alone passes this check.
- [ ] For read-only MCP reporting, grant a dedicated user only the necessary website access. From that account's **Settings → API keys** create a key, store it privately, and use `Authorization: Bearer <key>` with the Streamable HTTP endpoint `<dashboard-origin>/mcp`. This path bypasses Access: the client supplies **only the Umami bearer API key**, not an Access token or a browser login token. Confirm a request without the key is rejected by Umami, then verify `get_website_stats` for the expected website and time range with the key. Revoke test keys; never ship keys in an app.
- [ ] Record release SHA/digest, test UTC time, website IDs, health and results (without secrets). Complete the backup and restore checks below before sign-off.

## Nightly database backup and restore rehearsal

Agree on **destination, owner, encryption, off-host copy, retention and cost** before enabling backups. A dump on the same VM/volume is not disaster recovery; storage, transfer and recovery hosts can incur charges. Use an approved private filesystem directory that supports locking and atomic rename, outside the DB volume and build context. Make it mode `0700`, owned by the account running the job. A custom-format `pg_dump` is compressed, **not encrypted**.

1. Set `BACKUP_DIR` to that absolute path. Run `bash /opt/maap/backup.sh` once with it exported. The job locks the directory, writes a private partial, checks the archive catalog and renames into place. Deploy and scheduled dumps use Zstandard level 1 to reduce compression CPU. Use the matching `postgres:16-alpine` tools with Zstandard support for recovery. Only on success does the job prune completed Maap dumps older than seven days. It does not upload data or back up `.env`.
2. Install a **nightly** job in the stack operator's crontab; substitute the agreed directory. This example runs at 02:15 in the host's time zone. Configure actual failure notification and alert when the newest completed dump is more than 26 hours old; check free space and verify the off-host copy. Match the destination's lifecycle to the agreed retention.

   ```cron
   PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
   15 2 * * * BACKUP_DIR=/approved/private/maap /bin/bash /opt/maap/backup.sh
   ```

3. **Restore drill:** before go-live, after DB upgrades, and periodically, retrieve a trusted completed backup from the recovery destination onto a separate private host with adequate disk and the matching `postgres:16-alpine` image already present. Run:

   ```sh
   bash restore-drill.sh /approved/recovery/maap-YYYYMMDDTHHMMSSZ.dump
   ```

   This restores with error checking into a new isolated PostgreSQL container with no network peers, no published port, and its own disposable volume. Compare the website count, event presence and completed migrations to expectations for the backup date. A catalog listing alone is not a restore test. Record the backup timestamp, result and elapsed recovery time. The trap removes only the drill container and its volume on normal exit; confirm cleanup and securely expire the staged copy. Full service recovery also requires the recorded app release and separately escrowed secrets.
