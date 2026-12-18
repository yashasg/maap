# TelemetryDeck adapter tests

## Browser performance comparison

From each clean revision, build once and preserve a **local** snapshot outside git. Keep the same toolchain and flags on both sides. Run builds serially. For older revisions requiring a runtime font, retain the licensed local copy with that snapshot only.

```sh
export NEXT_TELEMETRY_DISABLED=1 RAYON_NUM_THREADS=2 CIRCLE_NODE_TOTAL=3 TOKIO_WORKER_THREADS=2 TZ=UTC
export SKIP_BUILD_GEO=1 DATABASE_URL=postgresql://bench@127.0.0.1:45834/postgres
pnpm build:docker
cargo build --locked --release -j 2 --manifest-path rust/Cargo.toml --target-dir rust/target
dest=$(mktemp -d /tmp/maap-assets-XXXXXX)
cp -R .next/standalone/. "$dest/"
cp -R public "$dest/"
cp -R .next/static "$dest/.next/"
cp rust/target/release/maap-server "$dest/"
git rev-parse HEAD > "$dest/REVISION"
echo "$dest"
```

Set `base` and `candidate` to those trusted directories. Each snapshot runs its own `maap-server`; snapshots without a binary use the checkout's `rust/target/release/maap-server`. Use Node 22.23.4+, Playwright Chromium and PostgreSQL with `pgcrypto` on PATH as a non-root user. The runner creates a private Unix-socket cluster, applies the migrations and `browser-seed.sql`, and runs two loopback servers on 45831–45832. No existing database or running application is used.

```sh
node tests/maap/browser-benchmark.mjs "$base" "$base" 3 > /tmp/maap-noise.json
node tests/maap/browser-benchmark.mjs "$base" "$candidate" 3 > /tmp/maap-comparison.json
```

Use `MAAP_SERVER=node` for a separate Next run. Use `MOBILE=1` for 390×844, 4× CPU slowdown, 80 ms latency and 10/2 Mbps down/up. Default is 1440×900, unthrottled. Run 20 alternating pairs on an idle host for sign-off. Each cold route gets a new context; search → Overview → Versions → Back, the Manage menu and board filters use the primed context. No request routing or cache override.

JSON contains per-run request/resource traces and per-scenario median and p75 deltas. Sizes are encoded response body bytes (cache hits count zero); Rust JS/CSS is checked against `.br` files. `readyJs`/`readyStatic` stop at usable content; `js`/`staticBytes` include another 750 ms. `firstMs` and `usableMs` use visible seeded content, `nextPaintMs` is a two-frame lab proxy, not field INP. Expected anonymous verification 401s and RSC probes remain counted. Failed data loads or missing content abort; page errors and any positive candidate p75 delta exit 2 after writing JSON. Investigate increases individually, including timing noise. These journeys alone do not establish full release parity.

### Extended journeys

Run separately from stage smoke, with the same two snapshots. Start with one baseline-against-itself pair; add `MOBILE=1` or `MAAP_SERVER=node` as above.

```sh
EXTENDED=1 node tests/maap/browser-benchmark.mjs "$base" "$base" 1 > /tmp/maap-extended-noise.json
EXTENDED=1 node tests/maap/browser-benchmark.mjs "$base" "$candidate" 1 > /tmp/maap-extended.json
```

This adds a local link, pixel and eight-second synthetic rrweb recording to the disposable fixture and sets `ENABLE_TEST_CONSOLE=1` on the local servers. Compare profile and website management, tool lists and add dialogs, console preview, Events → Activity, Recent Events → Inspect, Replays → a rendered recording, and board design. No external destinations are visited or edits persisted.

After one warm-up, `navigation-growth` repeats Overview → Versions → Back three times; `editor-growth` repeats opening a widget, drafting a title and cancelling three times. Each keeps four post-GC Chromium snapshots. Compare last minus first for JS heap bytes, DOM nodes, event listeners, style elements, canvases and renderer task time (ms, including measurement overhead). Inspect the raw deltas before diagnosing a leak. These are representative journeys, not timer counts, full recording playback, privileged admin/2FA, every route, or a substitute for save/reload tests.

## Backend tests

Run `python3 tests/maap/index-benchmark.py` as a non-root user with PostgreSQL 16 tools and `pgcrypto` on PATH and 4 GiB free. It compares migration 37, a freshly built key-first alternative, and migration 38 on private socket-only clones (64 MiB shared buffers, no container memory cap). It checks identical reads, dimension projection and site deletion across 1,862,000 synthetic properties, four sites and 124 keys. Output includes index and heap bytes, scans and median `EXPLAIN` counters for three warmed reads per query and ten 3,800-row inserts after a checkpoint. Shared blocks include hits and reads; WAL is for the plan, not the full transaction. The rebuilt alternative starts compact, so its size is not a steady-state estimate.

Run `python3 tests/maap/benchmark.py` with Cargo and PostgreSQL (including `pg_stat_statements`) on PATH for a disposable mixed-load run. Add `--contention` to overlap the original six requests with an identical Overview, adjacent current/previous periods and Versions. Use `--pool 1 --smoke` for a small-pool correctness check. Compare like-for-like runs: SQL counters cover the trial database through the last wave, Rust CPU and peak RSS are sampled with `ps`, and pool acquisition is cumulative per ingestion batch logged at 1 ms or slower. HTTP or data mismatches abort the run.

For dashboard contention, put PostgreSQL 16 server and client tools on PATH. Run as a non-root user. `--binary` skips Cargo and runs a trusted prebuilt server. To isolate analytics slots, build otherwise identical release binaries with only the permit count in `analytics_slots` changed in temporary sources, then run serially on an idle host:

```sh
for slots in 7 2 3 4; do
  python3 tests/maap/benchmark.py --dashboard --binary "$builds/maap-server-$slots" --samples 20 || break
done
```

`--dashboard` fixes SQLx at 10 connections and PostgreSQL at 64 MiB shared buffers. It seeds 50,000 events and 1,850,000 properties over 180 UTC days, then starts a fresh database clone and server for each 7/30/90-day window. Each wave sends ten concurrent reads (single- and multi-filter Overview, `summaryOnly`, previous Overview, unfiltered/batched/named property values, two event stats and daily series) plus 1/50/100-signal batches. Responses, including previous-period counts, are checked against the seed; stored events, properties and unique markers are counted separately. Add `--smoke` for 2,470 events and one warm wave.

Cold is the first wave, not an OS cache flush. Warm percentiles use nearest rank (p99 is the maximum for 20 samples). SQL time and block counters span cold and warm waves after login; shared reads can hit the OS cache. Pool wait is for ingestion, not the analytics semaphore. Local runs do not emulate production storage or a memory cap.

Migration 36 projects five Overview dimensions and string `platform` values from each `event_data` insert, including Node, Rust and synthetic batches. Existing events retain raw reads until Rust fills their columns in transactions of up to 500 events, pausing 100 ms between batches. The worker resumes unfinished rows on restart. Check progress with `SELECT count(*) FROM website_event WHERE NOT dimensions_ready;`. No properties are synthesized or removed.

Migration 37 tracks custom event counts by website and UTC day. Rust `metrics?type=event` combines complete days with raw gaps after resolving the requested period and reset floor. Test and release totals are separate. Searches, other filters and distinct-user metrics keep their raw queries. Both collectors invalidate changed days in the event transaction; missing or NULL counts are never treated as zero.

Rust refreshes one closed website-day at a time using an idle connection, with a 5-second statement timeout and a 100 ms pause between days. It retries dirty days after a pass and on restart. Days above 10,000 name/mode groups use raw reads (`counts = '{}'`) to bound JSON aggregation. Rebuild a website’s days with `UPDATE daily_event_counts SET counts = NULL, revision = gen_random_uuid() WHERE website_id = '<uuid>';`. The worker replaces totals, never increments them.

Add `--cache` to probe sequential Overview reads, independent database mutations and access revocation after the mixed workload. Rust keeps up to 16 successful reports of at most 64 KiB each for five seconds. Each caller is authorized before lookup. Reuse requires the same PostgreSQL snapshot, so even unrelated writes can cause misses. Hits still query the moving last hour and report `cache` in `Server-Timing`.

Run `node --test tests/maap/*.test.mjs` (Node 22.23.4+ with native TypeScript stripping). No package installation, database, or network required.

`pnpm test:api` and `pnpm test:e2e:docker` build the Rust app and the `-node` migration companion on disposable Postgres. Prefix either with `MAAP_SERVER=node` to exercise Next.js instead. `--no-build` uses local tags `UMAMI_TEST_IMAGE` (default `umami-test:local`) and the same tag with `-node` appended. ClickHouse uses the companion for both migration and serving. The image workflow runs `tests/maap-image/smoke.mjs` from the companion in the Rust container's network namespace, without publishing ports.

**`representative-swift-batch.json` is a synthetic, hand-authored example, not a debug capture.**
It includes a subset of the properties emitted by the [unmodified SwiftSDK 2.14.2](https://github.com/TelemetryDeck/SwiftSDK/tree/58f436299d3f6710bcedc18aff26480aaf1879fc): see `Signals/Signal.swift` for default properties and aliases, `Signals/SignalManager.swift` for serialization and whole-batch retries, `Helpers/JSONFormatting.swift` for date encoding, and `Presets/TelemetryDeck+Navigation.swift` for navigation keys (all under `Sources/TelemetryDeck`). Its IDs and events are made up.

The batch tests exercise the mapper and Request/Response boundary with a substitute for Umami's `POST`. `accepted` counts successful calls to `/api/send` and `rejected` counts invalid signals and failed calls. With `TD_TEST_WEBSITE_ID` unset, test signals stay on the same app, tagged `test`. A parsed array is acknowledged even if a write fails; retrying the whole batch would duplicate successful siblings. These tests are not a database or iOS end-to-end run. The separate image smoke test exercises the real collector, both SDK trailing-slash paths, and persisted metrics.

The adapter expects Swift's flat `[String: String]` payload and hex SHA‑256 `clientUser` when present. It adds no batch-size limit (the pinned SDK pops at most 100 signals at once). Umami's existing website, timestamp and field validation/truncation still apply, including its 50-character stored distinct ID. `TD_ALLOWED_KEYS` applies to nested event-data keys; the top-level numerical `floatValue` and first-class dimensions are independent. By default, all non-`TelemetryDeck.*` keys and only these SDK dimensions are retained: `TelemetryDeck.AppInfo.version`, `TelemetryDeck.AppInfo.buildNumber`, `TelemetryDeck.Device.modelName`, `TelemetryDeck.Device.operatingSystem`, `TelemetryDeck.Device.platform`, `TelemetryDeck.Device.orientation`, `TelemetryDeck.Device.screenResolutionWidth`, `TelemetryDeck.Device.screenResolutionHeight`, `TelemetryDeck.Device.systemVersion`, `TelemetryDeck.RunContext.language`, `TelemetryDeck.UserPreference.colorScheme`, `TelemetryDeck.UserPreference.language`, `TelemetryDeck.UserPreference.region`, `TelemetryDeck.UserPreference.layoutDirection`, `TelemetryDeck.Error.category`, `TelemetryDeck.SDK.name`, and `TelemetryDeck.SDK.version`. An explicit allowlist replaces these defaults.

Missing values are not synthesized. Unknown namespaced fields, the full SDK payload, `TelemetryDeck.Error.message`, developer-supplied `TelemetryDeck.Error.id`, and accessibility-preference fields remain opt-in through exact `TD_ALLOWED_KEYS` entries. Error messages and IDs can contain dynamic user data; accessibility settings can reveal sensitive preferences. Review the app's privacy disclosure before enabling them.
