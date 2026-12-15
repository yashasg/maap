# Maap (माप) — Mobile App Analytics Platform

*Maap* means **measure** in Hindi (माप) and stands for **Mobile App Analytics Platform**.

Maap adds a TelemetryDeck-compatible receiver and multi-platform app support (`iOS`, `macOS`, `Android`, and `Website`) to Umami 3.5.0. An unmodified mobile/desktop SDK posts its
batch to `/v2/` or `/v2/namespace/<name>/`; each signal goes through the
existing `/api/send` handler in-process. No translation service is required.

| From the SDK | In the dashboard |
| --- | --- |
| `TelemetryDeck.Navigation.pathChanged` | Pageview at the destination screen path |
| Any other signal type | Named event at `/` |
| `TelemetryDeck.AppInfo.version` | Browser `App <version>` |
| `isTestMode: "true"` | Tagged `tag = "test"` on the same website; filtered by the dashboard **Test Mode** toggle |

`appID` is the production website UUID. `clientUser` is already hashed; Umami
derives its own sessions and visits rather than importing `sessionID`. Signals
older than five minutes use their SDK timestamp; fresh signals use Umami's live
session clock. A parsed batch is acknowledged even if individual signals fail.
Inspect the counts, not just HTTP 200.

### Share an app property with a website

In **App Settings → Allowed browser origins**, the app owner can add an origin
such as `https://chaal.kashiworks.com` and save it without changing the App Store
URL. Use the same property ID in the web tracker and native SDK. An origin is
the scheme, hostname and effective port, not a page URL. `https://example.com`
includes port 443 but not `http://example.com`, `https://www.example.com` or
`https://example.com:8443`. Add each origin separately; wildcards are invalid.

Browser ingestion supports cross-origin JSON `POST` and `OPTIONS` preflights at
`/api/send`, `/api/batch`, `/v2`, `/v2/`, and `/v2/namespace/<name>` (with or
without a trailing slash). Send without cookies or other browser credentials;
allow `Content-Type`, `x-umami-website-id`, `x-umami-hostname` and `x-umami-cache`.
Preflights carry header names, not the property ID. The collector checks the
origin again for the target property on each POST, including cached requests.
Approved browsers can read partial-batch counts. Proxies must pass through
`OPTIONS`, `Vary: Origin` and the collector's origin-specific CORS headers
without a login challenge or a wildcard override.

## App reports

The interface uses [Satoshi by Indian Type Foundry](https://www.fontshare.com/fonts/satoshi). Maap serves the font locally: the normal development, source build, or container startup fetches the unmodified variable WOFF2 once from Fontshare under its [Free Font License](https://www.fontshare.com/licenses/ffl). No browser request goes to a font provider. For an offline install, run `pnpm font:setup` while online and retain `public/fonts/satoshi-variable.woff2` on that instance. Without it, the interface falls back to the system font.

Start at `/websites` (or `/teams/<teamID>/websites`) to see the workspace’s apps and websites. Card counts follow the selected date range and Test Mode. Folders organize properties within the same workspace; moving an app does not change its ID or telemetry. Migration `30_workspace_folders` adds the folder and assignment tables without rewriting existing events.

Activation is private to accounts with access to the app; an Overview share does not include its event-property breakdowns. Removing an app from a shared board revokes that board’s access to its reports. View-only accounts can read notebooks and app settings but cannot change them.

Migration `31_notebook_soft_delete_cleanup` permanently removes notebooks belonging to already soft-deleted apps and does the same on future soft deletions. It does not change live apps’ notebooks or analytics events.

Open any app or website at `/websites/<appID>` to see its Overview. All properties share the same report layout, property picker, summary header, tabs, section sidebar, and date/Test Mode controls. Websites retain their traffic, behavior, audience, growth, and monitoring reports and visitor/session metrics; native apps retain their SDK-specific reports. On a cold load, Maap waits for the property rather than briefly showing the old navigation. Existing report links remain bookmarkable, including `/websites/<appID>/events` for websites and `/websites/<appID>/app-reports/versions` for apps, and retain the date range and Test Mode when navigating.

Within a property, the Rust-served shell uses browser history for report and filter changes without reloading the document. Loaded tables remain visible during refreshes; loading indicators replace content only on the initial load. Next-rendered pages retain their normal routing and modal slots.

Versions uses metadata on **each event**, not the browser value saved when a session began. “Not reported” means the SDK did not send the dimension or the collector did not retain it; older events are not backfilled. Use an isolated app and an explicit allowlist to evaluate additional SDK dimensions before enabling them for users.

In **Dashboards**, choose **New Dashboard**, enter a name, and choose **Create**. The saved dashboard appears in the saved dashboards bar above the canvas and has a URL you can reopen. **Design dashboard** opens the component editor. **Import Dashboard** accepts version 1 Maap Board JSON, not TelemetryDeck export files.

For apps with both `iOS` and `web` events, **All** removes the dashboard's
platform restriction. **iOS** and **Web** narrow the results without replacing
card filters. On PostgreSQL, **Web** also includes automatic pageviews without
a `platform` value when Maap verified the app's allowed origin at collection.
This does not rewrite event metadata or infer a platform for older pageviews.

**Build and release.** The **Maap image** GitHub Actions workflow runs the adapter
tests on Linux, builds the Rust image and its Node companion for `linux/amd64`, and exercises
both against disposable Postgres before publishing. Pull requests do not
publish. Successful default-branch runs publish `ghcr.io/yashasg/umami-td`
tagged with the full Git SHA and `latest` (append `-node` for the companion), then deploy that exact SHA to the
GCP `e2-micro` VM (`maap-vm` in `us-west1-b`) over IAP SSH using keyless GCP
Workload Identity Federation (`deploy/maap/deploy.sh`).

- [Operator runbook](deploy/maap/README.md): use the **Maap** Compose file (not
  the upstream root Compose file), enroll TOTP, set up websites and MCP, and
  verify backups. Supply an already-protected dashboard and public ingestion paths.
- [iOS integration](docs/maap-ios.md): exact Swift SDK pin and initializer,
  redacted capture procedure, and the timed three-screen/one-event acceptance check.

## Server Runtime (`MAAP_SERVER`)

- **`MAAP_SERVER=rust` (default):** Rust serves the API and dashboard on `:3000` with `MAAP_NODE_FALLBACK=0`. Compose waits for the one-shot Prisma migration job. Rust checks PostgreSQL readiness, prepares the font, and serves `COLLECT_API_ENDPOINT` as an alias of `/api/send` without editing the tracker on disk. Reports can combine a saved cohort with event and session property filters. The cohort's own date range selects visitors; the report's date range selects their activity.
- **`MAAP_SERVER=node`:** Maap Compose selects the matching `-node` companion for explicit rollback to Next.js. Use it for `CLICKHOUSE_URL`, `REDIS_URL`, or `CLOUD_MODE`; Rust refuses those settings. Hybrid mode (`MAAP_SERVER=rust MAAP_NODE_FALLBACK=1`) requires running the companion image, not the Rust-only image. It proxies only routes Rust does not handle.

`docker build .` produces the Rust-only image; `docker build --target node-runtime .` produces the companion. Outside Compose, run `sh scripts/migrate.sh` in the companion with `DATABASE_URL` before starting either server. `DIRECT_DATABASE_URL` overrides the migration connection only. The Rust image contains just the server, public assets, HTML shells, precompressed Next static files and system tools for startup and health checks.
