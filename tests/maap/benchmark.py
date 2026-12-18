"""Run `python3 tests/maap/benchmark.py [--dashboard | --matrix]` with Cargo and PostgreSQL
server/client tools on PATH. Uses a private Unix socket and a loopback-only Rust
server, never an existing database. Run as a non-root user with ~4 GiB free.
Cold = first concurrent wave on a fresh database clone, not an OS cache flush.
Latency misses are reported, not fatal; HTTP, SQL and correctness errors fail.
"""

import argparse
import json
import math
import os
import re
import secrets
import socket
import subprocess
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection
from itertools import product
from pathlib import Path
from threading import Barrier, Event
from time import perf_counter, sleep
from urllib.parse import quote
from uuid import uuid4


ROOT = Path(__file__).resolve().parents[2]
APP = str(uuid4())
HOST = "127.0.0.1"
UNTIL = datetime(2025, 7, 1, tzinfo=timezone.utc)
TARGETS = {"ingest1": 100, "ingest50": 500, "ingest100": 1000,
           "filtered": 500, "overview": 300, "mcp": 1000, "summary": 500,
           "multi": 500, "values": 500, "named_values": 500, "raw_values": 500,
           "stats": 300, "named_stats": 300, "series": 500}


def run(*cmd, **kwargs):
    return subprocess.run(cmd, check=True, text=True, stdout=subprocess.PIPE, **kwargs).stdout.strip()


def require(actual, expected):
    if actual != expected:
        raise RuntimeError(f"expected {expected!r}, got {actual!r}")


def request(port, path, body=None, token=None, *, status=200, timing=False):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    conn = HTTPConnection(HOST, port, timeout=60)
    try:
        conn.request("POST" if body else "GET", path, body, headers)
        res = conn.getresponse()
        data = res.read()
        if res.status != status:
            raise RuntimeError(f"{path}: HTTP {res.status} {data[:300]!r}")
        if timing:
            return json.loads(data), res.getheader("Server-Timing", "")
        if status != 200:
            return
        return json.loads(data)
    finally:
        conn.close()


def percentile(values, fraction):
    return sorted(values)[math.ceil(len(values) * fraction) - 1]


def workload(port, samples, users, contention, token):
    key = request(port, "/api/me/api-keys", '{"name":"benchmark"}', token)["key"]
    end = datetime.now(timezone.utc) - timedelta(days=1)
    start = end - timedelta(days=31)
    overview = (f"/api/websites/{APP}/app-reports/overview?timezone=UTC"
                f"&startAt={int(start.timestamp()*1000)}&endAt={int(end.timestamp()*1000)}")
    rpc = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {
        "name": "get_app_overview", "arguments": {
            "websiteId": APP, "startAt": start.isoformat(), "endAt": end.isoformat(), "timezone": "UTC"
        }}})
    reads = {
        "overview": (overview, None, token),
        "filtered": (overview + "&epf0=1.eq.platform.iOS&epf1=1.eq.tier.paid", None, token),
        "mcp": ("/mcp", rpc, key),
    }
    if contention:
        # Split the seed's one-event-per-minute range into two nonempty equal periods.
        first = (end - timedelta(days=29)).replace(hour=0, minute=0, second=0, microsecond=0)
        lo = int(first.timestamp() * 1000)
        half = users * 5 * 60000
        base = overview.split("&startAt=")[0]
        reads.update({
            "duplicate": reads["overview"],
            "current": (f"{base}&startAt={lo+half}&endAt={lo+2*half-1}", None, token),
            "previous": (f"{base}&startAt={lo}&endAt={lo+half-1}&comparison=true", None, token),
            "versions": (overview.replace("/overview?", "/versions?dimension=appVersion&"), None, token),
        })

    def check(name, data):
        if name == "versions":
            require(data["totalEvents"], users * 10)
        else:
            if name == "mcp":
                require(data["result"]["isError"], False)
                data = data["result"]["structuredContent"]
            summary = data["summary"]
            expected = (users * 10, users)
            if name == "filtered":
                expected = (users, users // 10)
            elif name in ("current", "previous"):
                expected = (users * 5, users)
                begin = 0 if name == "previous" else users * 5
                finish = begin + users * 5
                require([row["y"] for row in data["dailyUsers"]],
                        [min(users, min(day + 1440, finish) - max(day, begin))
                         for day in range(begin // 1440 * 1440, finish, 1440)])
            require((summary["events"], summary["users"]), expected)
            require(summary["errors"], 0)
            if name != "previous":
                for key, value in (("sdkName", "Swift"), ("sdkVersion", "2.0"), ("appVersion", "1.1"),
                                   ("buildNumber", "101"), ("systemVersion", "18.0")):
                    require(data["dimensions"][key], [{"value": value, "users": expected[1]}])

    waves(port, samples, reads, check)
    return overview


def dashboard(port, samples, days, fixture, token):
    start = UNTIL - timedelta(days=days)
    previous = start - timedelta(days=days)

    def period(begin, end):
        return (f"timezone=UTC&startAt={int(begin.timestamp()*1000)}"
                f"&endAt={int(end.timestamp()*1000)-1}")

    window = period(start, UNTIL)
    scope = window + "&epf0=1.eq.platform.iOS"
    named = window + "&epf0=1.eq.tier.paid&event=eq.Checkout"
    paths = {
        "filtered": f"app-reports/overview?{scope}",
        "multi": f"app-reports/overview?{scope}&epf1=1.eq.tier.paid",
        "summary": f"app-reports/overview?{scope}&summaryOnly=true",
        "previous": f"app-reports/overview?{period(previous, start)}&epf0=1.eq.platform.iOS&comparison=true",
        "raw_values": f"event-data/values?{window}&propertyName=channel&dataType=1",
        "values": f"event-data/values?{scope}&propertyName=channel&dataType=1"
                  "&additionalPropertyNames=%5B%22region%22%5D",
        "named_values": f"event-data/values?{named}&eventName=Checkout&propertyName=channel&dataType=1",
        "stats": f"events/stats?{scope}",
        "named_stats": f"events/stats?{named}",
        "series": f"events/series?{scope}&unit=day",
    }
    reads = {name: (f"/api/websites/{APP}/{path}", None, token) for name, path in paths.items()}
    lo, mid = previous.date().isoformat(), start.date().isoformat()
    all_rows = [r for r in fixture if r["day"] >= mid]
    current = [r for r in all_rows if r["platform"] == "iOS"]
    multi = [r for r in current if r["tier"] == "paid"]
    prior = [r for r in fixture if lo <= r["day"] < mid and r["platform"] == "iOS"]
    paid = [r for r in fixture if r["action"] == "Checkout" and r["tier"] == "paid"]

    def stats(rows):
        return {"events": len(rows), "visitors": len({r["person"] for r in rows}),
                "visits": len(rows), "uniqueEvents": len({r["action"] for r in rows})}

    def values(rows, key):
        return sorted(Counter(r[key] for r in rows).items())

    now, then = stats(current), stats(prior)
    named_now = [r for r in paid if r["day"] >= mid]
    named_then = [r for r in paid if lo <= r["day"] < mid]
    expected = {
        "stats": {"data": dict(now, comparison=then)},
        "named_stats": {"data": dict(stats(named_now), comparison=stats(named_then))},
        "values": sorted((key, v, n) for key in ("channel", "region") for v, n in values(current, key)),
        "raw_values": values(all_rows, "channel"),
        "named_values": values(named_now, "channel"),
        "series": sorted(Counter((r["day"], r["action"]) for r in current).items()),
    }
    daily = {"filtered": values(current, "day"), "summary": [], "previous": values(prior, "day"),
             "multi": values(multi, "day")}
    summaries = {"filtered": now, "summary": now, "previous": then, "multi": stats(multi)}
    print(f"window={days}d filtered={len(current)} comparison={len(prior)}", flush=True)

    def check(name, data):
        if name in daily:
            totals = summaries[name]
            require((data["summary"]["events"], data["summary"]["users"]),
                    (totals["events"], totals["visitors"]))
            require([(r["x"], r["y"]) for r in data["dailyUsers"]], daily[name])
            require(data["summary"]["mostUsedSdk"], None if name == "previous" else "Swift")
            return
        if name == "values":
            data = sorted((r["propertyName"], r["value"], r["total"]) for r in data)
        elif name in ("raw_values", "named_values"):
            data = sorted((r["value"], r["total"]) for r in data)
        elif name == "series":
            data = sorted(((r["t"][:10], r["x"]), r["y"]) for r in data)
        require(data, expected[name])

    waves(port, samples, reads, check)


def waves(port, samples, reads, check):
    timings = {name: [] for name in (*reads, "ingest1", "ingest50", "ingest100")}
    barrier = Barrier(len(timings), timeout=60)
    print(f"concurrency={len(timings)}", flush=True)

    def measure(name, path, body=None, auth=None, size=None):
        barrier.wait()
        before = perf_counter()
        data = request(port, path, body, auth)
        timings[name].append((perf_counter() - before) * 1000)
        if size:
            require(data, {"accepted": size, "rejected": 0, "dropped": 0})
        else:
            check(name, data)

    with ThreadPoolExecutor(max_workers=len(timings)) as workers:
        for wave in range(samples + 1):
            jobs = [workers.submit(measure, name, *args) for name, args in reads.items()]
            for size in (1, 50, 100):
                signal = {"appID": APP, "sessionID": str(uuid4()), "clientUser": secrets.token_hex(32),
                          "type": "Bench", "isTestMode": "false", "receivedAt": datetime.now(timezone.utc).isoformat()}
                props = {f"prop{k}": f"value{k}" for k in range(38)}
                body = json.dumps([dict(signal, payload=dict(props, marker=f"{wave}-{size}-{i}"))
                                   for i in range(size)])
                jobs.append(workers.submit(measure, f"ingest{size}", "/v2/", body, None, size))
            for job in jobs:
                job.result()

    print(f"reports={len(reads)*(samples+1)} errors=0")
    for name, values in timings.items():
        warm = values[1:]
        p95 = percentile(warm, .95)
        limit = TARGETS.get(name)
        target = f" target=<{limit}ms {'PASS' if p95 < limit else 'MISS'}" if limit else ""
        print(f"{name:10} cold(n=1)={values[0]:.1f}ms warm(n={samples}) "
              f"p50={percentile(warm, .5):.1f}ms p95={p95:.1f}ms "
              f"p99={percentile(warm, .99):.1f}ms{target}", flush=True)


def cache_probe(port, token, overview, users, samples, sql):
    # Finish the seed's background writes before measuring non-overlapping reads.
    deadline = perf_counter() + 30
    while sql("SELECT count(*) FROM daily_event_counts WHERE counts IS NULL AND day < current_date", "trial") != "0":
        if perf_counter() > deadline:
            raise RuntimeError("rollup worker did not finish")
        sleep(.1)
    for suffix in ("", "&epf0=1.eq.platform.iOS&epf1=1.eq.tier.paid"):
        path = overview + suffix
        before = perf_counter()
        first = request(port, path, token=token)
        cold = (perf_counter() - before) * 1000
        hits = []
        for _ in range(samples):
            before = perf_counter()
            data, phases = request(port, path, token=token, timing=True)
            elapsed = (perf_counter() - before) * 1000
            require(data, first)
            if "cache;dur=" in phases:
                hits.append(elapsed)
        if not hits:
            raise RuntimeError("no completed Overview was reused")
        print(f"{'filtered' if suffix else 'overview'} first={cold:.1f}ms "
              f"cache_hits={len(hits)}/{samples} p95={percentile(hits, .95):.1f}ms")

    request(port, overview, status=401)
    sql("UPDATE session SET distinct_id = NULL WHERE session_id = md5('1')::uuid", "trial")
    require(request(port, overview, token=token)["summary"]["users"], users - 1)
    sql("DELETE FROM website_event WHERE event_id = (SELECT event_id FROM website_event WHERE event_name='Opened' LIMIT 1)", "trial")
    require(request(port, overview, token=token)["summary"]["events"], users * 10 - 1)
    sql("UPDATE website SET reset_at = now() WHERE website_id = :'app'", "trial")
    require(request(port, overview, token=token)["summary"]["events"], 0)
    sql("UPDATE website SET deleted_at = now() WHERE website_id = :'app'", "trial")
    request(port, overview, token=token, status=401)


def server_usage(pid, stop):
    peak = 0
    while True:
        elapsed, rss = run("ps", "-p", str(pid), "-o", "time=", "-o", "rss=").split()
        peak = max(peak, int(rss))
        if stop.wait(.1):
            return f"rust_cpu={elapsed} rust_sampled_peak_rss={peak/1024:.1f}MiB"


def monitor(stop):
    if not Path("/proc/meminfo").exists():
        return "Linux MemAvailable and OOM counters unavailable"

    def counter(file, key):
        return next(int(line.split()[1]) for line in Path(file).read_text().splitlines()
                    if line.startswith(key + " "))

    total = counter("/proc/meminfo", "MemTotal:") / 1024
    oom = counter("/proc/vmstat", "oom_kill")
    low = total
    while True:
        low = min(low, counter("/proc/meminfo", "MemAvailable:") / 1024)
        if stop.wait(.1):
            break
    kills = counter("/proc/vmstat", "oom_kill") - oom
    return (f"host={total:.0f}MiB min_available={low:.1f}MiB (target >=150 on 1GiB) "
            f"host_oom_kills={kills} (target 0)")


def benchmark(tmp, args):
    users = 70 if args.smoke else 3500
    env = {"PATH": os.environ["PATH"], "PGHOST": tmp, "PGUSER": "bench", "PGDATABASE": "postgres",
           "PGPORT": "5432", "TZ": "UTC", "LC_ALL": "C"}

    def sql(query, db="postgres"):
        return run("psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-v", f"app={APP}", "-v", f"users={users}",
                   "-v", f"until={UNTIL.date()}", "-v", f"scale={20 if args.smoke else 1}", "-d", db, input=query, env=env)

    run("initdb", "-D", tmp, "-U", "bench", "-A", "trust", "-E", "UTF8", env=env)
    options = ("-c listen_addresses='' -k . -c shared_buffers=64MB -c max_connections=20 "
               "-c shared_preload_libraries=pg_stat_statements -c pg_stat_statements.max=500")
    ctl = ["pg_ctl", "-D", tmp, "-w"]
    run(*ctl, "-l", f"{tmp}/server.log", "-o", options, "start", env=env)
    try:
        migrations = sorted((ROOT / "prisma/migrations").glob("*/migration.sql"))
        sql("\n".join(p.read_text() for p in migrations))
        if args.dashboard:
            fixture = json.loads(sql(Path(__file__).with_name("dashboard-seed.sql").read_text()))
            events = 2470 if args.smoke else 50000
            require(len(fixture), events)
            properties = events * 37
        else:
            sql(Path(__file__).with_name("platform-seed.sql").read_text())
            events, properties = users * 10, users * 2700 // 7
        require(sql("SELECT (SELECT count(*) FROM website_event), count(*) FROM event_data"), f"{events}|{properties}")
        jit_available = sql("SELECT pg_jit_available()") == "t"
        print(f"{sql('SHOW server_version')} jit_available={jit_available} "
              f"events={events} properties={properties}", flush=True)
        profiles = [(4, "on", 0, args.pool)]
        if args.matrix:
            profiles.extend([(2, "on", 0, 10), (4, "on", 2, 10)])
            if jit_available:
                profiles.append((4, "off", 0, 10))
            else:
                print("Skipping JIT comparison: PostgreSQL lacks a JIT provider")
            if "MAAP_DB_MAX_CONNECTIONS" in (ROOT / "rust/src/main.rs").read_text():
                profiles.append((4, "on", 0, 5))
            else:
                print("Skipping pool=5: baseline does not support MAAP_DB_MAX_CONNECTIONS")
        for (mem, jit, parallel, pool), days in product(profiles, (7, 30, 90) if args.dashboard else (None,)):
            sql(f"""CREATE DATABASE trial TEMPLATE postgres;
                    ALTER DATABASE trial SET work_mem = '{mem}MB';
                    ALTER DATABASE trial SET jit = {jit};
                    ALTER DATABASE trial SET max_parallel_workers_per_gather = {parallel};""")
            sql("CREATE EXTENSION IF NOT EXISTS pg_stat_statements", "trial")
            print(f"work_mem={mem}MB jit={jit} parallel={parallel} pool={pool}", flush=True)
            with socket.socket() as sock:
                sock.bind((HOST, 0))
                port = sock.getsockname()[1]
            server_env = dict(env, HOSTNAME=HOST, PORT=str(port), MCP_ENABLED="1", DISABLE_UI="1",
                              MAAP_DB_MAX_CONNECTIONS=str(pool), APP_SECRET=secrets.token_hex(32),
                              DATABASE_URL=f"postgresql://bench@localhost/trial?host={quote(tmp, safe='')}")
            stop = Event()
            server_env["MAAP_SLOW_REQUEST_MS"] = "1"
            with ThreadPoolExecutor(2) as worker, tempfile.TemporaryFile(mode="w+") as log:
                before = perf_counter()
                with subprocess.Popen([args.binary], cwd=tmp, env=server_env,
                                      stdout=subprocess.PIPE, stderr=log, text=True) as server:
                    try:
                        memory = worker.submit(monitor, stop)
                        require(server.stdout.readline().strip(), f"maap-server (rust) listening on http://{HOST}:{port}")
                        print(f"rust_startup_ms={(perf_counter()-before)*1000:.1f}", flush=True)
                        usage = worker.submit(server_usage, server.pid, stop)
                        token = request(port, "/api/auth/login", '{"username":"admin","password":"umami"}')["token"]
                        if args.dashboard:
                            sql("SELECT pg_stat_statements_reset()", "trial")
                            dashboard(port, args.samples, days, fixture, token)
                        else:
                            overview = workload(port, args.samples, users, args.contention, token)
                        stop.set()
                        print(usage.result())
                        log.seek(0)
                        waits = [float(ms) for ms in re.findall(r"acquire_ms=([\d.]+)", log.read())]
                        if waits:
                            print(f"ingest_pool_acquire_p95={percentile(waits, .95):.1f}ms "
                                  f"(batches >=1ms, n={len(waits)})")
                        calls, ms, hits, reads, temp, overview_calls = sql("""SELECT sum(calls),
                            round(sum(total_exec_time)::numeric, 1), sum(shared_blks_hit), sum(shared_blks_read),
                            sum(temp_blks_written),
                            sum(calls) FILTER (WHERE query LIKE '%AS daily_users%'
                              OR query LIKE '%keys.dimension%' OR query LIKE '%candidate_cohorts%')
                            FROM pg_stat_statements
                            WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())""",
                            "trial").split("|")
                        detail = "" if args.dashboard else f" overview_report_sql_calls={overview_calls}"
                        print(f"sql_calls={calls} sql_exec_ms={ms}{detail}")
                        print(f"shared_hits={hits} shared_reads={reads} temp_written={temp}")
                        expected = 151 * (args.samples + 1)
                        counts = sql("""SELECT count(DISTINCT e.event_id), count(*),
                            count(DISTINCT d.string_value) FILTER (WHERE d.data_key = 'marker')
                            FROM website_event e LEFT JOIN event_data d ON e.event_id = d.website_event_id
                            WHERE e.event_name = 'Bench'""", "trial")
                        require(counts, f"{expected}|{expected * 39}|{expected}")
                        require(sql("""SELECT EXISTS (SELECT 1 FROM pg_stat_statements(false)
                            WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
                            AND calls >= 2)""", "trial"), "t")
                        if args.dashboard:
                            print(f"persisted={expected}")
                        else:
                            before = perf_counter()
                            run("pg_dump", "-Fc", "-f", os.devnull, "trial", env=env)
                            print(f"persisted={expected} pg_dump_seconds={perf_counter()-before:.2f}")
                        if args.cache:
                            cache_probe(port, token, overview, users, args.samples, sql)
                    except Exception:
                        log.seek(0)
                        print(log.read()[-2000:])
                        raise
                    finally:
                        stop.set()
                        server.terminate()
                print(memory.result(), flush=True)
            sql("DROP DATABASE trial")
    finally:
        run(*ctl, "-m", "fast", "stop", env=env)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--samples", type=int, default=20, help="warm samples per endpoint")
    parser.add_argument("--smoke", action="store_true", help="small seed and one warm sample")
    parser.add_argument("--binary", type=Path, help="use a prebuilt maap-server instead of building")
    parser.add_argument("--dashboard", action="store_true", help="7/30/90 day dashboard waves with a fixed pool of 10")
    parser.add_argument("--matrix", action="store_true", help="vary one setting at a time")
    parser.add_argument("--contention", action="store_true", help="add duplicate, comparison and Versions reads")
    parser.add_argument("--cache", action="store_true", help="check sequential reuse, external writes and access revocation")
    parser.add_argument("--pool", type=int, default=10, choices=range(1, 11), help="SQLx pool size")
    args = parser.parse_args()
    if args.smoke:
        args.samples = 1
    if args.samples < 1:
        parser.error("samples must be positive")
    if args.matrix and args.pool != 10:
        parser.error("--matrix requires the default pool")
    if args.dashboard and (args.matrix or args.cache or args.contention or args.pool != 10):
        parser.error("--dashboard requires pool=10 and cannot be combined with --matrix, --cache or --contention")
    if args.binary:
        args.binary = args.binary.resolve()
        if not args.binary.is_file() or not os.access(args.binary, os.X_OK):
            parser.error("--binary must be an executable file")
        print(f"binary={args.binary}", flush=True)
    else:
        run("cargo", "build", "--locked", "--release", "--manifest-path", ROOT / "rust/Cargo.toml",
            "--target-dir", ROOT / "rust/target")
        args.binary = ROOT / "rust/target/release/maap-server"
    with tempfile.TemporaryDirectory(prefix="maap-", dir="/tmp") as tmp:
        benchmark(tmp, args)
