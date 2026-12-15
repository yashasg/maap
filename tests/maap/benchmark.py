"""Run `python3 tests/maap/benchmark.py [--matrix]` with Cargo and PostgreSQL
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
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection
from pathlib import Path
from threading import Barrier, Event
from time import perf_counter, sleep
from urllib.parse import quote
from uuid import uuid4


ROOT = Path(__file__).resolve().parents[2]
APP = str(uuid4())
HOST = "127.0.0.1"
TARGETS = {"ingest1": 100, "ingest50": 500, "ingest100": 1000,
           "filtered": 500, "overview": 300, "mcp": 1000}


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


def workload(port, samples, users, contention):
    token = request(port, "/api/auth/login", '{"username":"admin","password":"umami"}')["token"]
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
        elif name == "versions":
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
              f"p50={percentile(warm, .5):.1f}ms p95={p95:.1f}ms{target}", flush=True)
    return token, overview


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
        return run("psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-v", f"app={APP}", "-v", f"users={users}", "-d", db,
                   input=query, env=env)

    run("initdb", "-D", tmp, "-U", "bench", "-A", "trust", "-E", "UTF8", env=env)
    options = ("-c listen_addresses='' -k . -c shared_buffers=64MB -c max_connections=20 "
               "-c shared_preload_libraries=pg_stat_statements -c pg_stat_statements.max=500")
    ctl = ["pg_ctl", "-D", tmp, "-w"]
    run(*ctl, "-l", f"{tmp}/server.log", "-o", options, "start", env=env)
    try:
        migrations = sorted((ROOT / "prisma/migrations").glob("*/migration.sql"))
        sql("\n".join(p.read_text() for p in [*migrations, Path(__file__).with_name("platform-seed.sql")]))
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
        for mem, jit, parallel, pool in profiles:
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
                with subprocess.Popen([ROOT / "rust/target/release/maap-server"], cwd=tmp, env=server_env,
                                      stdout=subprocess.PIPE, stderr=log, text=True) as server:
                    try:
                        memory = worker.submit(monitor, stop)
                        require(server.stdout.readline().strip(), f"maap-server (rust) listening on http://{HOST}:{port}")
                        print(f"rust_startup_ms={(perf_counter()-before)*1000:.1f}", flush=True)
                        usage = worker.submit(server_usage, server.pid, stop)
                        token, overview = workload(port, args.samples, users, args.contention)
                        stop.set()
                        print(usage.result())
                        log.seek(0)
                        waits = [float(ms) for ms in re.findall(r"acquire_ms=([\d.]+)", log.read())]
                        if waits:
                            print(f"ingest_pool_acquire_p95={percentile(waits, .95):.1f}ms "
                                  f"(batches >=1ms, n={len(waits)})")
                        calls, ms, overview_calls = sql("""SELECT sum(calls), round(sum(total_exec_time)::numeric, 1),
                            sum(calls) FILTER (WHERE query LIKE '%AS daily_users%'
                              OR query LIKE '%keys.dimension%' OR query LIKE '%candidate_cohorts%')
                            FROM pg_stat_statements
                            WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())""",
                            "trial").split("|")
                        print(f"sql_calls={calls} sql_exec_ms={ms} overview_report_sql_calls={overview_calls}")
                        expected = 151 * (args.samples + 1)
                        counts = sql("""SELECT count(DISTINCT e.event_id), count(*),
                            count(DISTINCT d.string_value) FILTER (WHERE d.data_key = 'marker')
                            FROM website_event e LEFT JOIN event_data d ON e.event_id = d.website_event_id
                            WHERE e.event_name = 'Bench'""", "trial")
                        require(counts, f"{expected}|{expected * 39}|{expected}")
                        require(sql("""SELECT EXISTS (SELECT 1 FROM pg_stat_statements(false)
                            WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
                            AND calls >= 2)""", "trial"), "t")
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
    parser.add_argument("--smoke", action="store_true", help="700 events, 27k properties, one warm sample")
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
    run("cargo", "build", "--locked", "--release", "--manifest-path", ROOT / "rust/Cargo.toml",
        "--target-dir", ROOT / "rust/target")
    with tempfile.TemporaryDirectory(prefix="maap-", dir="/tmp") as tmp:
        benchmark(tmp, args)
