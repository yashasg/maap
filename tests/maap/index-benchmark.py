"""Compare event_data layouts on private PostgreSQL 16 clones. Run as a non-root user."""

import json
import os
import tempfile
from statistics import median

from benchmark import ROOT, require, run


MIGRATIONS = ROOT / "prisma/migrations"
SEED = """
INSERT INTO website (website_id, name, domain, user_id, created_by)
SELECT md5(i::text)::uuid, 'App ' || i, 'app.ios', user_id, user_id
FROM generate_series(1, 4) i CROSS JOIN "user" WHERE username = 'admin';

INSERT INTO session (website_id, session_id, distinct_id)
SELECT md5(CASE WHEN i%100 < 70 THEN '1' WHEN i%100 < 90 THEN '2'
                WHEN i%100 < 99 THEN '3' ELSE '4' END)::uuid, md5('s' || i)::uuid, md5(i::text)
FROM generate_series(0, 4999) i;

INSERT INTO website_event (website_id, event_id, session_id, visit_id, created_at,
                           url_path, event_type, event_name)
SELECT website_id, md5('e' || i)::uuid, session_id, md5('v' || i)::uuid,
       '2026-01-01'::timestamptz + i * interval '1 minute', '/home', 2,
       CASE WHEN i%57 = 0 THEN 'Checkout' ELSE 'Opened' END
FROM generate_series(0, 49999) i JOIN session ON session_id = md5('s' || (i%5000))::uuid;
"""

# Keep properties adjacent in arrival order. Six common keys and 32 of 118 rotating keys.
INSERT = """
INSERT INTO event_data (event_data_id, website_id, website_event_id, created_at,
                        data_key, data_type, string_value)
SELECT md5(i || ':' || k)::uuid, website_id, event_id, created_at,
       coalesce((ARRAY['platform', 'tier', 'TelemetryDeck.SDK.name', 'TelemetryDeck.SDK.version',
                       'TelemetryDeck.AppInfo.version', 'TelemetryDeck.Device.systemVersion'])[k],
                'custom.checkout.property.' || ((i + k) % 118)), 1,
       coalesce((ARRAY['iOS', CASE WHEN i%5 = 0 THEN 'paid' ELSE 'free' END,
                       'Swift', '2.0', '1.1', '18.0'])[k], 'value-' || (i % 100))
FROM generate_series({start}, {end}) i
JOIN website_event ON event_id = md5('e' || i)::uuid
CROSS JOIN generate_series(1, 38) k
ORDER BY i, k
"""

SITE = "md5('1')::uuid"
WINDOW = "BETWEEN '2026-01-28' AND '2026-02-04'"
JOIN = f"""FROM event_data d JOIN website_event e
          ON e.event_id = d.website_event_id AND e.website_id = d.website_id
          WHERE d.website_id = {SITE} AND d.created_at {WINDOW} AND e.created_at {WINDOW}"""
READS = {
    "time": "SELECT count(*) FROM event_data WHERE created_at >= '2026-02-04'",
    "site": "SELECT count(*) FROM event_data WHERE website_id = md5('4')::uuid",
    "site-time": """SELECT count(*) FROM event_data WHERE website_id = md5('4')::uuid
        AND created_at BETWEEN '2026-01-28' AND '2026-01-28 02:00'""",
    "site-key": f"""SELECT count(*) FROM event_data WHERE website_id = md5('4')::uuid
        AND created_at {WINDOW} AND data_key = 'tier'""",
    "event": "SELECT count(*) FROM event_data WHERE website_event_id = md5('e57')::uuid",
    "stats": f"SELECT count(DISTINCT d.website_event_id), count(DISTINCT d.data_key), count(*) {JOIN}",
    "values": f"""SELECT d.string_value, count(*) {JOIN}
        AND d.data_key = 'custom.checkout.property.9' GROUP BY 1 ORDER BY 1""",
    "named": f"""SELECT d.string_value, count(*) {JOIN}
        AND e.event_name = 'Checkout' AND d.data_key = 'tier' GROUP BY 1 ORDER BY 1""",
    "platform": f"""SELECT count(*) FROM website_event e WHERE e.website_id = {SITE}
        AND e.created_at {WINDOW} AND e.event_type = 2
        AND CASE WHEN e.dimensions_ready THEN e.platforms && ARRAY['iOS']::varchar[] ELSE true END
        AND EXISTS (SELECT 1 FROM event_filter_data d WHERE d.website_id = e.website_id
          AND d.website_event_id = e.event_id AND d.created_at {WINDOW}
          AND d.data_key = 'platform' AND d.data_type = 1 AND d.string_value = ANY(ARRAY['iOS'])
          OFFSET 0)""",
    "filtered": f"""SELECT count(*) FROM website_event e WHERE website_id = {SITE}
        AND e.created_at {WINDOW} AND EXISTS (
          SELECT 1 FROM event_filter_data d WHERE d.website_id = e.website_id
          AND d.website_event_id = e.event_id AND d.created_at {WINDOW}
          AND d.data_key = ANY(ARRAY['tier', 'platform'])
          HAVING bool_or(d.data_key = 'tier' AND d.string_value = 'paid')
             AND bool_or(d.data_key = 'platform' AND d.string_value = 'iOS'))""",
}
for label in ("values", "named", "platform"):
    READS[label + "-30d"] = READS[label].replace("2026-01-28", "2026-01-05")


def scans(plan):
    if "Index Name" in plan:
        yield plan["Index Name"]
    elif plan["Node Type"] == "Seq Scan":
        yield "seq:" + plan["Relation Name"]
    for child in plan.get("Plans", []):
        yield from scans(child)


def measure(sql, label, statements):
    samples = []
    for query in statements:
        result = json.loads(sql(f"EXPLAIN (ANALYZE, BUFFERS, WAL, TIMING OFF, FORMAT JSON) {query}"))[0]
        plan = result["Plan"]
        samples.append((result["Execution Time"], plan["Shared Hit Blocks"] + plan["Shared Read Blocks"],
                        plan["Shared Read Blocks"], plan["WAL Bytes"]))
    print(label, *(round(median(column), 3) for column in zip(*samples)), ", ".join(scans(plan)), flush=True)


def benchmark(tmp):
    env = dict(PATH=os.environ["PATH"], PGHOST=tmp, PGUSER="bench", PGPORT="54963", TZ="UTC", LC_ALL="C")

    def sql(query, db="postgres"):
        return run("psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-d", db, input=query, env=env)

    run("initdb", "-D", tmp, "-U", "bench", "-A", "trust", "-E", "UTF8", env=env)
    ctl = ["pg_ctl", "-D", tmp, "-w"]
    options = ("-c listen_addresses='' -k . -c shared_buffers=64MB -c work_mem=4MB "
               "-c max_connections=20 -c max_parallel_workers_per_gather=0 -c autovacuum=off")
    run(*ctl, "-l", f"{tmp}/server.log", "-o", options, "start", env=env)
    try:
        print(sql("SHOW server_version"), flush=True)
        files = sorted(MIGRATIONS.glob("*/migration.sql"))
        sql("\n".join(p.read_text() for p in files if int(p.parent.name.split("_")[0]) < 38))
        sql(SEED)
        for start in range(0, 49000, 1000):
            sql(INSERT.format(start=start, end=start + 999))
        sql("VACUUM ANALYZE")
        require(sql("SELECT count(*), count(DISTINCT data_key) FROM event_data"), "1862000|124")
        expected = {}
        no_prefix = (MIGRATIONS / "38_drop_event_data_time_prefix/migration.sql").read_text()
        for layout, ddl in {
            "baseline": "",
            "key-first": """CREATE INDEX event_data_website_id_data_key_created_at_idx
                            ON event_data (website_id, data_key, created_at);
                            DROP INDEX event_data_website_id_created_at_data_key_idx;""",
            "no-prefix": no_prefix,
            "platform-probe": no_prefix + "\n" + (MIGRATIONS / "39_event_platform_probe/migration.sql").read_text(),
        }.items():
            sql("CREATE DATABASE trial TEMPLATE postgres STRATEGY FILE_COPY")

            def trial(query):
                return sql(query, "trial")

            trial(ddl)
            sizes = trial("SELECT pg_indexes_size('event_data'), pg_relation_size('event_data')")
            print(layout, "index|heap bytes", sizes)
            print("query median_ms shared_blocks reads wal_bytes scans")
            for name, query in READS.items():
                rows = trial(query)
                if not rows or rows == "0":
                    raise RuntimeError(f"empty result: {name}")
                require(rows, expected.setdefault(name, rows))
                measure(trial, name, [query] * 3)
            trial("CHECKPOINT")
            measure(trial, "insert", (INSERT.format(start=i, end=i + 99) for i in range(49000, 50000, 100)))
            require(trial("SELECT count(*) FROM event_data"), "1900000")
            require(trial("SELECT count(*) FROM website_event WHERE sdk_name = 'Swift'"), "50000")
            measure(trial, "delete-site", ["DELETE FROM event_data WHERE website_id = md5('4')::uuid"])
            require(trial("SELECT count(*) FROM event_data"), "1881000")
            sql("DROP DATABASE trial")
    finally:
        run(*ctl, "-m", "fast", "stop", env=env)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="maap-index-", dir="/tmp") as directory:
        benchmark(directory)
