use super::{
    access::{authorized_website, Access},
    error_response,
    lifecycle::{clamp_to_activity_floor, LifecycleScope},
    metrics::analytics_timezone,
    parse_ms_param,
    property_predicate::PropertyPredicates,
    with_rust_header, AppState, SERVER_TIMING_HEADER,
};
use axum::{
    body::Bytes,
    extract::{Path, Query, State},
    http::{header::CONTENT_TYPE, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Extension,
};
use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Map, Value};
use sqlx::{PgPool, Row};
use std::{
    collections::{BTreeMap, HashMap, VecDeque},
    sync::{Arc, Mutex, Weak},
    time::Instant,
};
use tokio::sync::{OnceCell, Semaphore};
use uuid::Uuid;

const DIMENSIONS: [(&str, &str); 5] = [
    ("TelemetryDeck.SDK.name", "sdkName"),
    ("TelemetryDeck.SDK.version", "sdkVersion"),
    ("TelemetryDeck.AppInfo.version", "appVersion"),
    ("TelemetryDeck.AppInfo.buildNumber", "buildNumber"),
    ("TelemetryDeck.Device.systemVersion", "systemVersion"),
];

fn is_test_mode(params: &HashMap<String, String>) -> bool {
    params
        .get("testMode")
        .is_some_and(|value| value.eq_ignore_ascii_case("true"))
        || params
            .get("tag")
            .is_some_and(|value| value == "test" || value == "eq.test")
}

fn is_summary_only(params: &HashMap<String, String>) -> bool {
    params
        .get("summaryOnly")
        .is_some_and(|value| value.eq_ignore_ascii_case("true"))
}

fn empty_dimensions() -> Map<String, Value> {
    let mut result = Map::new();
    for (_, dimension) in DIMENSIONS {
        result.insert(dimension.to_string(), Value::Array(Vec::new()));
    }
    result
}

fn most_used_sdk(dimensions: &Map<String, Value>) -> Value {
    dimensions
        .get("sdkName")
        .and_then(Value::as_array)
        .and_then(|values| values.first())
        .and_then(|item| item.get("value"))
        .cloned()
        .unwrap_or(Value::Null)
}

fn required_date_bounds(
    params: &HashMap<String, String>,
) -> Result<(DateTime<Utc>, DateTime<Utc>), Response> {
    let start = parse_ms_param(params, "startAt").or_else(|| parse_ms_param(params, "startDate"));
    let end = parse_ms_param(params, "endAt").or_else(|| parse_ms_param(params, "endDate"));
    match (start, end) {
        (Some(start), Some(end)) if start <= end => Ok((start, end)),
        (Some(start), Some(end)) => Ok((end, start)),
        _ => Err(error_response(
            StatusCode::BAD_REQUEST,
            "A valid start and end date are required",
        )),
    }
}

fn last_hour_cutoff(now: DateTime<Utc>) -> DateTime<Utc> {
    now - Duration::hours(1)
}

const SUMMARY_SQL: &str = r#"
        WITH last_hour AS (
          SELECT count(DISTINCT NULLIF(s.distinct_id, ''))::bigint AS users
          FROM website_event e
          JOIN session s
            ON s.website_id = e.website_id AND s.session_id = e.session_id
          WHERE e.website_id = $1
            AND e.created_at >= $4
            AND e.created_at <= $5
            AND (($6 AND e.tag = 'test') OR (NOT $6 AND COALESCE(e.tag, '') != 'test'))
        )
        SELECT
          count(*)::bigint AS events,
          count(DISTINCT NULLIF(s.distinct_id, ''))::bigint AS total_users,
          count(*) FILTER (WHERE e.event_name = 'TelemetryDeck.Error.occurred')::bigint AS errors,
          (SELECT users FROM last_hour)::bigint AS users_last_hour
        FROM website_event e
        JOIN session s
          ON s.website_id = e.website_id AND s.session_id = e.session_id
        WHERE e.website_id = $1
          AND e.created_at BETWEEN $2 AND $3
          AND (($6 AND e.tag = 'test') OR (NOT $6 AND COALESCE(e.tag, '') != 'test'))
        "#;

const SUMMARY_AND_DAILY_SQL: &str = r#"
        WITH scoped AS (
          SELECT
            (e.created_at AT TIME ZONE $4)::date AS day,
            NULLIF(s.distinct_id, '') AS distinct_id,
            e.event_name
          FROM website_event e
          JOIN session s
            ON s.website_id = e.website_id AND s.session_id = e.session_id
          WHERE e.website_id = $1
            AND e.created_at BETWEEN $2 AND $3
            AND (($7 AND e.tag = 'test') OR (NOT $7 AND COALESCE(e.tag, '') != 'test'))
        ),
        bounds AS (
          SELECT
            ($2::timestamptz AT TIME ZONE $4)::date AS start_day,
            ($3::timestamptz AT TIME ZONE $4)::date AS end_day
        ),
        days AS (
          SELECT generate_series(start_day, end_day, interval '1 day')::date AS day
          FROM bounds
        ),
        counts AS (
          SELECT day, count(*) AS events, count(DISTINCT distinct_id) AS users,
                 count(*) FILTER (WHERE event_name = 'TelemetryDeck.Error.occurred') AS errors
          FROM scoped
          GROUP BY ROLLUP(day)
        ),
        last_hour AS (
          SELECT count(DISTINCT NULLIF(s.distinct_id, ''))::bigint AS users
          FROM website_event e
          JOIN session s
            ON s.website_id = e.website_id AND s.session_id = e.session_id
          WHERE e.website_id = $1
            AND e.created_at >= $5
            AND e.created_at <= $6
            AND (($7 AND e.tag = 'test') OR (NOT $7 AND COALESCE(e.tag, '') != 'test'))
        )
        SELECT
          events, users AS total_users, errors,
          (SELECT users FROM last_hour)::bigint AS users_last_hour,
          COALESCE(
            (
              SELECT json_agg(
                json_build_object('x', to_char(days.day, 'YYYY-MM-DD'), 'y', COALESCE(counts.users, 0))
                ORDER BY days.day
              )
              FROM days
              LEFT JOIN counts USING (day)
            ),
            '[]'::json
          )::text AS daily_users
        FROM counts WHERE day IS NULL
        "#;

async fn summary(
    pool: &PgPool,
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    now: DateTime<Utc>,
    minimum: Option<DateTime<Utc>>,
    test_mode: bool,
    properties: &PropertyPredicates,
) -> Result<Value, sqlx::Error> {
    let report = sqlx::query(SUMMARY_SQL)
        .bind(website_id)
        .bind(start)
        .bind(end)
        .bind(clamp_to_activity_floor(last_hour_cutoff(now), minimum))
        .bind(now)
        .bind(test_mode);
    let row = properties
        .fetch_report(pool, report)
        .await?
        .pop()
        .ok_or(sqlx::Error::RowNotFound)?;

    Ok(json!({
        "users": row.get::<i64, _>("total_users"),
        "usersLastHour": row.get::<i64, _>("users_last_hour"),
        "events": row.get::<i64, _>("events"),
        "errors": row.get::<i64, _>("errors"),
    }))
}

async fn summary_and_daily(
    pool: &PgPool,
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    now: DateTime<Utc>,
    minimum: Option<DateTime<Utc>>,
    timezone: &str,
    test_mode: bool,
    properties: &PropertyPredicates,
) -> Result<(Value, Value), sqlx::Error> {
    let report = sqlx::query(SUMMARY_AND_DAILY_SQL)
        .bind(website_id)
        .bind(start)
        .bind(end)
        .bind(timezone)
        .bind(clamp_to_activity_floor(last_hour_cutoff(now), minimum))
        .bind(now)
        .bind(test_mode);
    let row = properties
        .fetch_report(pool, report)
        .await?
        .pop()
        .ok_or(sqlx::Error::RowNotFound)?;

    let daily_users_json: String = row.get("daily_users");
    let daily_users = serde_json::from_str::<Value>(&daily_users_json)
        .unwrap_or_else(|_| Value::Array(Vec::new()));

    Ok((
        json!({
            "users": row.get::<i64, _>("total_users"),
            "usersLastHour": row.get::<i64, _>("users_last_hour"),
            "events": row.get::<i64, _>("events"),
            "errors": row.get::<i64, _>("errors"),
        }),
        daily_users,
    ))
}

// A missing key is NULL; a present but empty/NULL value must stop the latest-value search.
const RAW_DIMENSIONS: &str = r#"
    SELECT
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.SDK.name') AS sdk_name,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.SDK.version') AS sdk_version,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.AppInfo.version') AS app_version,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.AppInfo.buildNumber') AS build_number,
      max(coalesce(string_value, '')) FILTER (WHERE data_key = 'TelemetryDeck.Device.systemVersion') AS system_version,
      array_agg(string_value) FILTER (WHERE data_key = 'platform' AND data_type = 1 AND string_value IS NOT NULL) AS platforms
    FROM event_data
    WHERE NOT e.dimensions_ready AND website_id = e.website_id AND website_event_id = e.event_id
"#;

async fn backfill_batch(pool: &PgPool, cursor: Uuid) -> Result<Option<Uuid>, sqlx::Error> {
    let sql = format!(
        r#"WITH batch AS (
             SELECT website_id, event_id, dimensions_ready FROM website_event
             WHERE event_id >= $1 AND NOT dimensions_ready ORDER BY event_id LIMIT 500 FOR UPDATE
           ), updated AS (
             UPDATE website_event w SET
               sdk_name = d.sdk_name, sdk_version = d.sdk_version, app_version = d.app_version,
               build_number = d.build_number, system_version = d.system_version,
               platforms = coalesce(d.platforms, '{{}}'), dimensions_ready = true
             FROM batch e CROSS JOIN LATERAL ({RAW_DIMENSIONS}) d
             WHERE w.event_id = e.event_id RETURNING w.event_id
           ) SELECT event_id FROM updated ORDER BY event_id DESC LIMIT 1"#
    );
    sqlx::query_scalar(&sql)
        .bind(cursor)
        .fetch_optional(pool)
        .await
}

pub(super) async fn backfill_dimensions(pool: PgPool) {
    let mut cursor = Uuid::nil();
    loop {
        match backfill_batch(&pool, cursor).await {
            Ok(Some(last)) => cursor = last,
            Ok(None) => return,
            Err(error) => {
                eprintln!("Dimension backfill paused until restart: {error}");
                return;
            }
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
}

async fn dimensions(
    pool: &PgPool,
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    test_mode: bool,
    summary_only: bool,
    properties: &PropertyPredicates,
) -> Result<Map<String, Value>, sqlx::Error> {
    // Omit unused keys so PostgreSQL can prune their ordered aggregates.
    let keys = if summary_only {
        "('sdkName', sdk_name)"
    } else {
        "('sdkName', sdk_name), ('sdkVersion', sdk_version), ('appVersion', app_version),
         ('buildNumber', build_number), ('systemVersion', system_version)"
    };
    let sql = format!(
        r#"
        WITH events AS (
          SELECT e.website_id, e.session_id, e.created_at, e.event_id, e.tag,
                 coalesce(e.sdk_name, d.sdk_name) AS sdk_name,
                 coalesce(e.sdk_version, d.sdk_version) AS sdk_version,
                 coalesce(e.app_version, d.app_version) AS app_version,
                 coalesce(e.build_number, d.build_number) AS build_number,
                 coalesce(e.system_version, d.system_version) AS system_version
          FROM website_event e CROSS JOIN LATERAL ({RAW_DIMENSIONS}) d
          WHERE NOT e.dimensions_ready
          UNION ALL
          SELECT website_id, session_id, created_at, event_id, tag,
                 sdk_name, sdk_version, app_version, build_number, system_version
          FROM website_event WHERE dimensions_ready
        ), identities AS (
          SELECT
            (array_agg(e.sdk_name ORDER BY e.created_at DESC, e.event_id DESC)
              FILTER (WHERE e.sdk_name IS NOT NULL))[1] AS sdk_name,
            (array_agg(e.sdk_version ORDER BY e.created_at DESC, e.event_id DESC)
              FILTER (WHERE e.sdk_version IS NOT NULL))[1] AS sdk_version,
            (array_agg(e.app_version ORDER BY e.created_at DESC, e.event_id DESC)
              FILTER (WHERE e.app_version IS NOT NULL))[1] AS app_version,
            (array_agg(e.build_number ORDER BY e.created_at DESC, e.event_id DESC)
              FILTER (WHERE e.build_number IS NOT NULL))[1] AS build_number,
            (array_agg(e.system_version ORDER BY e.created_at DESC, e.event_id DESC)
              FILTER (WHERE e.system_version IS NOT NULL))[1] AS system_version
          FROM events e
          JOIN session s
            ON s.website_id = e.website_id AND s.session_id = e.session_id
          WHERE e.website_id = $1
            AND e.created_at BETWEEN $2 AND $3
            AND NULLIF(s.distinct_id, '') IS NOT NULL
            AND (($4 AND e.tag = 'test') OR (NOT $4 AND COALESCE(e.tag, '') != 'test'))
          GROUP BY s.distinct_id
        )
        SELECT
          keys.dimension,
          COALESCE(NULLIF(keys.val, ''), 'Unknown') AS value,
          count(*)::bigint AS users
        FROM identities
        CROSS JOIN LATERAL (VALUES {keys}) keys(dimension, val)
        GROUP BY keys.dimension, COALESCE(NULLIF(keys.val, ''), 'Unknown')
        ORDER BY keys.dimension, users DESC, value
        "#
    );

    let report = sqlx::query(&sql)
        .bind(website_id)
        .bind(start)
        .bind(end)
        .bind(test_mode);
    let rows = properties.fetch_report(pool, report).await?;

    let mut result = empty_dimensions();
    for row in rows {
        let dimension: String = row.get("dimension");
        if let Some(Value::Array(values)) = result.get_mut(&dimension) {
            values.push(json!({
                "value": row.get::<String, _>("value"),
                "users": row.get::<i64, _>("users"),
            }));
        }
    }
    Ok(result)
}

const RETENTION_SQL: &str = r#"
        WITH bounds AS NOT MATERIALIZED (
          SELECT
            ($2::timestamptz AT TIME ZONE $4)::date AS start_day,
            ($3::timestamptz AT TIME ZONE $4)::date AS end_day,
            ((($2::timestamptz AT TIME ZONE $4)::date)::timestamp AT TIME ZONE $4) AS start_day_ts
        ),
        range_events AS (
          SELECT
            s.distinct_id,
            e.created_at,
            (e.created_at AT TIME ZONE $4)::date AS activity_day
          -- Keep the range scan parameterized for property filters, but let the
          -- prior-event anti-join below use the inlined date bound.
          FROM (SELECT start_day_ts FROM bounds OFFSET 0) bounds
          JOIN website_event e
            ON e.website_id = $1
           AND e.created_at >= GREATEST(
             LEAST($2::timestamptz, bounds.start_day_ts),
             COALESCE($6::timestamptz, LEAST($2::timestamptz, bounds.start_day_ts))
           )
           AND e.created_at <= $3
           AND (($5 AND e.tag = 'test') OR (NOT $5 AND COALESCE(e.tag, '') != 'test'))
          JOIN session s
            ON s.website_id = e.website_id AND s.session_id = e.session_id
          WHERE NULLIF(s.distinct_id, '') IS NOT NULL
        ),
        candidate_cohorts AS (
          SELECT
            r.distinct_id,
            min(r.activity_day) AS cohort_day
          FROM range_events r
          GROUP BY r.distinct_id
        ),
        cohort AS (
          SELECT c.distinct_id, c.cohort_day
          FROM candidate_cohorts c
          CROSS JOIN bounds
          WHERE c.cohort_day BETWEEN bounds.start_day AND bounds.end_day
            AND NOT EXISTS (
              SELECT 1
              FROM session s_prev
              JOIN website_event e_prev
                ON e_prev.website_id = s_prev.website_id
               AND e_prev.session_id = s_prev.session_id
              WHERE s_prev.website_id = $1
                AND s_prev.distinct_id = c.distinct_id
                AND e_prev.created_at < bounds.start_day_ts
                AND ($6::timestamptz IS NULL OR e_prev.created_at >= $6)
                AND (e_prev.created_at AT TIME ZONE $4)::date < bounds.start_day
                AND (($5 AND e_prev.tag = 'test') OR (NOT $5 AND COALESCE(e_prev.tag, '') != 'test'))
            )
        ),
        intervals(day) AS (VALUES (1), (7), (14)),
        activity AS (
          SELECT DISTINCT
            r.distinct_id,
            r.activity_day
          FROM range_events r
          JOIN cohort c
            ON c.distinct_id = r.distinct_id
          WHERE r.created_at >= $2
            AND r.created_at <= $3
            AND r.activity_day - c.cohort_day IN (SELECT day FROM intervals)
        )
        SELECT
          intervals.day,
          count(cohort.distinct_id) FILTER (
            WHERE cohort.cohort_day + intervals.day <= bounds.end_day
          )::bigint AS eligible_users,
          count(activity.distinct_id) FILTER (
            WHERE cohort.cohort_day + intervals.day <= bounds.end_day
          )::bigint AS returning_users
        FROM intervals
        CROSS JOIN bounds
        LEFT JOIN cohort ON true
        LEFT JOIN activity
          ON activity.distinct_id = cohort.distinct_id
         AND activity.activity_day = cohort.cohort_day + intervals.day
        GROUP BY intervals.day
        ORDER BY intervals.day
        "#;

async fn retention(
    pool: &PgPool,
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    minimum: Option<DateTime<Utc>>,
    timezone: &str,
    test_mode: bool,
    properties: &PropertyPredicates,
) -> Result<Vec<Value>, sqlx::Error> {
    let report = sqlx::query(RETENTION_SQL)
        .bind(website_id)
        .bind(start)
        .bind(end)
        .bind(timezone)
        .bind(test_mode)
        .bind(minimum);
    let rows = properties.fetch_report(pool, report).await?;

    Ok(rows
        .into_iter()
        .map(|row| {
            let eligible = row.get::<i64, _>("eligible_users");
            let returning = row.get::<i64, _>("returning_users");
            json!({
                "day": row.get::<i32, _>("day"),
                "eligibleUsers": eligible,
                "returningUsers": returning,
                "percentage": if eligible == 0 {
                    Value::Null
                } else {
                    json!((returning as f64 * 1000.0 / eligible as f64).round() / 10.0)
                },
            })
        })
        .collect())
}

fn format_server_timing(phases: &[(&str, std::time::Duration)]) -> String {
    phases
        .iter()
        .map(|(name, dur)| format!("{name};dur={:.1}", dur.as_secs_f64() * 1000.0))
        .collect::<Vec<_>>()
        .join(", ")
}

#[derive(Clone, Eq, Hash, PartialEq)]
struct OverviewKey {
    website_id: Uuid,
    user_id: Uuid,
    minimum: Option<DateTime<Utc>>,
    timezone: String,
    snapshot: String,
    // Include all query inputs (bounds, timezone, mode, filters and shape) independent of URL order.
    params: BTreeMap<String, String>,
}

const CACHE_TTL: std::time::Duration = std::time::Duration::from_secs(5);
const CACHE_ENTRIES: usize = 16;

#[derive(Default)]
struct Registry {
    pending: HashMap<OverviewKey, Weak<Flight>>,
    ready: VecDeque<(OverviewKey, Instant, Bytes)>,
}

#[derive(Clone, Default)]
pub(super) struct OverviewReads(Arc<Mutex<Registry>>);

struct Flight {
    reads: OverviewReads,
    key: OverviewKey,
    result: OnceCell<Result<(Bytes, String), sqlx::Error>>,
}

impl OverviewReads {
    fn cached(&self, key: &OverviewKey, now: Instant) -> Option<Bytes> {
        let mut registry = self.0.lock().unwrap();
        registry
            .ready
            .retain(|(_, at, _)| now.duration_since(*at) < CACHE_TTL);
        registry
            .ready
            .iter()
            .find(|(k, _, _)| k == key)
            .map(|(_, _, data)| data.clone())
    }

    fn remember(&self, key: &OverviewKey, data: &Bytes) {
        if data.len() > 64 * 1024
            || key.snapshot.len() > 4096
            || key.params.len() > 64
            || key
                .params
                .iter()
                .map(|(k, v)| k.len() + v.len())
                .sum::<usize>()
                > 4096
        {
            return;
        }
        let mut registry = self.0.lock().unwrap();
        if registry.ready.len() == CACHE_ENTRIES {
            registry.ready.pop_front();
        }
        registry
            .ready
            .push_back((key.clone(), Instant::now(), data.clone()));
    }

    fn join(&self, key: OverviewKey) -> Arc<Flight> {
        let mut registry = self.0.lock().unwrap();
        let existing = registry.pending.get(&key).and_then(Weak::upgrade);
        if let Some(active) = &existing {
            if !active.result.initialized() {
                return active.clone();
            }
        }
        let flight = Arc::new(Flight {
            reads: self.clone(),
            key: key.clone(),
            result: OnceCell::new(),
        });
        registry.pending.insert(key, Arc::downgrade(&flight));
        drop(registry); // The previous flight's last reference can drop here.
        flight
    }
}

impl Drop for Flight {
    fn drop(&mut self) {
        let mut registry = self.reads.0.lock().unwrap();
        if registry
            .pending
            .get(&self.key)
            .is_some_and(|entry| std::ptr::eq(entry.as_ptr(), self))
        {
            registry.pending.remove(&self.key);
        }
    }
}

pub async fn get_app_overview(
    State(state): State<AppState>,
    Extension((slots, reads)): Extension<(Arc<Semaphore>, OverviewReads)>,
    Path(website_id): Path<Uuid>,
    Query(params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let auth_started = Instant::now();
    let (pool, user_id) = match authorized_website(&state, &headers, website_id, Access::Read).await
    {
        Ok(access) => access,
        Err(response) => return response,
    };
    let (requested_start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    // ponytail: the full MVCC snapshot includes in-progress transactions, not just
    // a high-water mark. Unrelated commits cost a miss; no writer needs a cache lock.
    // The txid spelling also works on PostgreSQL 12, before pg_current_snapshot.
    let (minimum, snapshot) = match sqlx::query_as(
        "SELECT (SELECT reset_at FROM website WHERE website_id = $1), txid_current_snapshot()::text",
    )
    .bind(website_id)
    .fetch_one(&pool)
    .await
    {
        Ok(scope) => scope,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let start = clamp_to_activity_floor(requested_start, minimum);
    let timezone = match analytics_timezone(&pool, &params, false).await {
        Ok(timezone) => timezone,
        Err(response) => return response,
    };
    let auth_dur = auth_started.elapsed();
    let flight = reads.join(OverviewKey {
        website_id,
        user_id,
        minimum,
        timezone: timezone.clone(),
        snapshot,
        params: params.clone().into_iter().collect(),
    });
    // A cancelled initializer releases the cell for a waiting caller. No detached SQL work.
    let result = flight
        .result
        .get_or_init(|| async {
            let scope = LifecycleScope {
                website_id,
                start,
                end,
                minimum,
                timezone,
                test_mode: is_test_mode(&params),
            };
            if let Some(data) = reads.cached(&flight.key, Instant::now()) {
                let _slot = slots
                    .acquire()
                    .await
                    .expect("analytics semaphore stays open");
                let started = Instant::now();
                let mut report: Value =
                    serde_json::from_slice(&data).map_err(|e| sqlx::Error::Decode(e.into()))?;
                report["summary"]["usersLastHour"] = current_users(&pool, &scope, &params).await?;
                return Ok((
                    encode(&report)?,
                    format_server_timing(&[("cache", started.elapsed())]),
                ));
            }
            let (report, phases) = load_overview(pool, slots, scope, &params).await?;
            let data = encode(&report)?;
            reads.remember(&flight.key, &data);
            Ok((data, phases))
        })
        .await;
    let (data, phases) = match result {
        Ok(value) => value,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let mut response =
        with_rust_header(([(CONTENT_TYPE, "application/json")], data.clone()).into_response());
    let timing = format!("{}, {phases}", format_server_timing(&[("auth", auth_dur)]));
    if let Ok(value) = HeaderValue::from_str(&timing) {
        response.headers_mut().insert(SERVER_TIMING_HEADER, value);
    }
    response
}

fn encode(report: &Value) -> Result<Bytes, sqlx::Error> {
    serde_json::to_vec(report)
        .map(Bytes::from)
        .map_err(|e| sqlx::Error::Encode(e.into()))
}

async fn current_users(
    pool: &PgPool,
    scope: &LifecycleScope,
    params: &HashMap<String, String>,
) -> Result<Value, sqlx::Error> {
    let now = Utc::now();
    let query = sqlx::query(
        r#"SELECT count(DISTINCT NULLIF(s.distinct_id, '')) AS users
           FROM website_event e JOIN session s USING (website_id, session_id)
           WHERE e.website_id = $1 AND e.created_at BETWEEN $2 AND $3
             AND (coalesce(e.tag, '') = 'test') = $4"#,
    )
    .bind(scope.website_id)
    .bind(clamp_to_activity_floor(
        last_hour_cutoff(now),
        scope.minimum,
    ))
    .bind(now)
    .bind(scope.test_mode);
    let row = PropertyPredicates::event_only(params)
        .fetch_report(pool, query)
        .await?
        .pop()
        .ok_or(sqlx::Error::RowNotFound)?;
    Ok(Value::from(row.try_get::<i64, _>("users")?))
}

async fn load_overview(
    pool: PgPool,
    slots: Arc<Semaphore>,
    scope: LifecycleScope,
    params: &HashMap<String, String>,
) -> Result<(Value, String), sqlx::Error> {
    let LifecycleScope {
        website_id,
        start,
        end,
        minimum,
        timezone,
        test_mode,
    } = scope;
    let properties = PropertyPredicates::event_only(params);
    let summary_only = is_summary_only(params);
    let comparison = params.get("comparison").is_some_and(|v| v == "true");
    let now = Utc::now();
    // Each parallel query releases its own permit, even with a one-connection pool.
    let acquire = || async {
        slots
            .acquire()
            .await
            .expect("analytics semaphore stays open")
    };

    let (mut summary, daily_users, dimensions, retention, timing) = if summary_only {
        match tokio::try_join!(
            async {
                let _slot = acquire().await;
                let started = Instant::now();
                let res = summary(
                    &pool,
                    website_id,
                    start,
                    end,
                    now,
                    minimum,
                    test_mode,
                    &properties,
                )
                .await?;
                Ok::<_, sqlx::Error>((res, started.elapsed()))
            },
            async {
                let _slot = acquire().await;
                let started = Instant::now();
                let res =
                    dimensions(&pool, website_id, start, end, test_mode, true, &properties).await?;
                Ok::<_, sqlx::Error>((res, started.elapsed()))
            },
        ) {
            Ok(((summary, summary_dur), (dimensions, dims_dur))) => (
                summary,
                Value::Array(Vec::new()),
                dimensions,
                Vec::new(),
                format_server_timing(&[("summary", summary_dur), ("dims", dims_dur)]),
            ),
            Err(error) => return Err(error),
        }
    } else {
        match tokio::try_join!(
            async {
                let _slot = acquire().await;
                let started = Instant::now();
                let res = summary_and_daily(
                    &pool,
                    website_id,
                    start,
                    end,
                    now,
                    minimum,
                    &timezone,
                    test_mode,
                    &properties,
                )
                .await?;
                Ok::<_, sqlx::Error>((res, started.elapsed()))
            },
            async {
                if comparison {
                    return Ok((empty_dimensions(), std::time::Duration::ZERO));
                }
                let _slot = acquire().await;
                let started = Instant::now();
                let res = dimensions(&pool, website_id, start, end, test_mode, false, &properties)
                    .await?;
                Ok::<_, sqlx::Error>((res, started.elapsed()))
            },
            async {
                if comparison {
                    return Ok((Vec::new(), std::time::Duration::ZERO));
                }
                let _slot = acquire().await;
                let started = Instant::now();
                let res = retention(
                    &pool,
                    website_id,
                    start,
                    end,
                    minimum,
                    &timezone,
                    test_mode,
                    &properties,
                )
                .await?;
                Ok::<_, sqlx::Error>((res, started.elapsed()))
            },
        ) {
            Ok((
                (summary_daily, summary_dur),
                (dimensions, dims_dur),
                (retention, retention_dur),
            )) => {
                let (summary, daily_users) = summary_daily;
                (
                    summary,
                    daily_users,
                    dimensions,
                    retention,
                    if comparison {
                        format_server_timing(&[("summary", summary_dur)])
                    } else {
                        format_server_timing(&[
                            ("summary", summary_dur),
                            ("dims", dims_dur),
                            ("retention", retention_dur),
                        ])
                    },
                )
            }
            Err(error) => return Err(error),
        }
    };

    summary["mostUsedSdk"] = most_used_sdk(&dimensions);

    Ok((
        json!({
            "identity": "clientUser",
            "range": {
                "startAt": start,
                "endAt": end,
                "timezone": timezone,
            },
            "summary": summary,
            "dailyUsers": daily_users,
            "retention": retention,
            "dimensions": dimensions,
        }),
        timing,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    fn key() -> OverviewKey {
        OverviewKey {
            website_id: Uuid::new_v4(),
            user_id: Uuid::new_v4(),
            minimum: None,
            timezone: "UTC".into(),
            snapshot: "1:2:".into(),
            params: BTreeMap::from([("startAt".into(), "1".into()), ("endAt".into(), "2".into())]),
        }
    }

    #[tokio::test]
    async fn overlapping_reads_share_only_the_running_result() {
        let reads = OverviewReads::default();
        let key = key();
        let first = reads.join(key.clone());
        let second = reads.join(key.clone());
        let (a, b) = tokio::join!(biased;
            first.result.get_or_init(|| async {
                tokio::task::yield_now().await;
                Ok((Bytes::from_static(br#"{"users":42}"#), String::new()))
            }),
            second.result.get_or_init(|| async { panic!("duplicate query") }),
        );
        assert!(std::ptr::eq(a, b));
        let next = reads.join(key.clone());
        assert!(!Arc::ptr_eq(&first, &next));
        drop((first, second));
        assert!(Arc::ptr_eq(&next, &reads.join(key)));
        drop(next);
        assert!(reads.0.lock().unwrap().pending.is_empty());
    }

    #[tokio::test]
    async fn cancelled_initializer_hands_off_and_failed_read_can_retry() {
        let reads = OverviewReads::default();
        let key = key();
        let first = reads.join(key.clone());
        let waiter = reads.join(key.clone());
        let mut pending = Box::pin(first.result.get_or_init(std::future::pending));
        let mut retry = Box::pin(
            waiter
                .result
                .get_or_init(|| async { Err(sqlx::Error::RowNotFound) }),
        );
        tokio::select! {
            biased;
            _ = &mut pending => panic!(),
            _ = &mut retry => panic!("should still be waiting"),
            _ = std::future::ready(()) => {}
        }
        drop(pending);
        drop(first);
        assert!(matches!(retry.await, Err(sqlx::Error::RowNotFound)));
        assert!(!Arc::ptr_eq(&waiter, &reads.join(key)));
        drop(waiter);
        assert!(reads.0.lock().unwrap().pending.is_empty());
    }

    #[test]
    fn completed_reads_expire_are_bounded_and_cannot_cross_snapshots() {
        let reads = OverviewReads::default();
        let old = key();
        let new = OverviewKey {
            snapshot: "2:3:".into(),
            ..old.clone()
        };
        let data = Bytes::from_static(b"new");
        reads.remember(&new, &data);
        reads.remember(&old, &Bytes::from_static(b"old"));
        assert_eq!(reads.cached(&new, Instant::now()), Some(data.clone()));
        assert_eq!(reads.cached(&new, Instant::now() + CACHE_TTL), None);
        reads.remember(&old, &Bytes::from(vec![0; 65537]));
        assert_eq!(reads.cached(&old, Instant::now()), None);
        reads.remember(&old, &data);
        for _ in 0..CACHE_ENTRIES {
            reads.remember(&key(), &data);
        }
        assert_eq!(reads.cached(&old, Instant::now()), None);
    }

    #[test]
    fn in_flight_scope_includes_user_app_reset_floor_and_query_inputs() {
        let reads = OverviewReads::default();
        let key = key();
        let active = reads.join(key.clone());
        for other in [
            OverviewKey {
                user_id: Uuid::new_v4(),
                ..key.clone()
            },
            OverviewKey {
                website_id: Uuid::new_v4(),
                ..key.clone()
            },
            OverviewKey {
                minimum: Some(Utc::now()),
                ..key.clone()
            },
            OverviewKey {
                timezone: "Asia/Kolkata".into(),
                ..key.clone()
            },
            OverviewKey {
                snapshot: "2:3:".into(),
                ..key.clone()
            },
        ] {
            assert!(!Arc::ptr_eq(&active, &reads.join(other)));
        }
        for (name, value) in [
            ("startAt", "0"),
            ("endAt", "3"),
            ("timezone", "Asia/Kolkata"),
            ("epf0", "1.eq.platform.iOS"),
            ("testMode", "true"),
            ("tag", "test"),
            ("comparison", "true"),
            ("summaryOnly", "true"),
        ] {
            let mut other = key.clone();
            other.params.insert(name.into(), value.into());
            assert!(!Arc::ptr_eq(&active, &reads.join(other)));
        }
        drop(active);
        assert!(reads.0.lock().unwrap().pending.is_empty());
    }

    #[test]
    fn last_hour_is_sixty_minutes_and_deduplicates_sdk_identities() {
        let now = DateTime::parse_from_rfc3339("2026-11-20T12:00:00Z")
            .unwrap()
            .with_timezone(&Utc);
        let cutoff = last_hour_cutoff(now);
        let events = [
            ("user-a", now - Duration::minutes(45)),
            ("user-a", now - Duration::minutes(10)),
            ("user-b", now - Duration::minutes(61)),
        ];
        let users = events
            .into_iter()
            .filter(|(_, created_at)| *created_at >= cutoff && *created_at <= now)
            .map(|(identity, _)| identity)
            .collect::<HashSet<_>>();

        assert_eq!(cutoff, now - Duration::minutes(60));
        assert_eq!(users, HashSet::from(["user-a"]));
    }

    #[test]
    fn summary_only_parses_case_insensitively_and_preserves_dimension_keys() {
        let with_param =
            |value: &str| HashMap::from([("summaryOnly".to_string(), value.to_string())]);
        assert!(is_summary_only(&with_param("true")));
        assert!(is_summary_only(&with_param("TRUE")));
        assert!(is_summary_only(&with_param("True")));
        assert!(!is_summary_only(&with_param("false")));
        assert!(!is_summary_only(&with_param("1")));
        assert!(!is_summary_only(&HashMap::new()));

        let mut dims = empty_dimensions();
        assert_eq!(dims.len(), 5);
        assert_eq!(most_used_sdk(&dims), Value::Null);
        dims.insert(
            "sdkName".to_string(),
            json!([{ "value": "TelemetryDeckSwift", "users": 4 }]),
        );
        assert_eq!(most_used_sdk(&dims), json!("TelemetryDeckSwift"));
        for key in ["sdkVersion", "appVersion", "buildNumber", "systemVersion"] {
            assert_eq!(dims.get(key), Some(&json!([])));
        }
    }

    #[tokio::test]
    async fn summary_daily_and_retention_count_distinct_users_across_local_days() {
        let Ok(url) = std::env::var("MAAP_PROPERTIES_TEST_DATABASE_URL") else {
            return;
        };
        let pool = sqlx::postgres::PgPoolOptions::new()
            .max_connections(1)
            .connect(&url)
            .await
            .unwrap();
        sqlx::raw_sql(
            r#"
            CREATE TEMP TABLE session AS
              SELECT '00000000-0000-0000-0000-000000000000'::uuid AS website_id, *
              FROM (VALUES (1, 'a'), (2, 'a'), (3, 'b'), (4, ''), (5, NULL)) s(session_id, distinct_id);
            CREATE TEMP TABLE website_event AS
              SELECT website_id, session_id, ts::timestamptz AS created_at, tag, event_name
              FROM session JOIN (VALUES
                (1, '2026-03-08 04:59Z', NULL, 'Opened'),
                (2, '2026-03-08 05:00Z', NULL, 'TelemetryDeck.Error.occurred'),
                (3, '2026-03-09 03:59Z', NULL, 'Opened'),
                (4, '2026-03-09 04:00Z', NULL, 'TelemetryDeck.Error.occurred'),
                (5, '2026-03-09 04:00Z', NULL, NULL),
                (1, '2026-03-09 04:00Z', 'test', 'Opened'),
                (1, '2026-03-10 11:29Z', NULL, 'Opened'),
                (3, '2026-03-10 11:30Z', NULL, 'Opened'),
                (2, '2026-03-14 04:00Z', NULL, 'Opened'),
                (1, '2026-03-14 04:01Z', NULL, 'Opened'),
                (3, '2026-03-15 04:00Z', NULL, 'Opened'),
                (3, '2026-03-22 04:00Z', NULL, 'Opened')
              ) e(session_id, ts, tag, event_name) USING (session_id);
            "#,
        )
        .execute(&pool)
        .await
        .unwrap();
        let now: DateTime<Utc> = "2026-03-10T12:00:00Z".parse().unwrap();
        let properties = PropertyPredicates::default();
        let read = |start, end, minimum| {
            summary_and_daily(
                &pool,
                Uuid::nil(),
                start,
                end,
                now,
                minimum,
                "America/New_York",
                false,
                &properties,
            )
        };
        let start = "2026-03-08T04:59:00Z".parse().unwrap();
        let end = "2026-03-09T04:00:00Z".parse().unwrap();
        let (summary, daily) = read(start, end, None).await.unwrap();
        assert_eq!(
            summary,
            json!({"users":2,"events":5,"errors":2,"usersLastHour":2})
        );
        assert_eq!(
            daily,
            json!([
                {"x":"2026-03-07","y":1}, {"x":"2026-03-08","y":2}, {"x":"2026-03-09","y":0}
            ])
        );
        let retained = retention(
            &pool,
            Uuid::nil(),
            start,
            "2026-03-22T04:00:00Z".parse().unwrap(),
            None,
            "America/New_York",
            false,
            &properties,
        )
        .await
        .unwrap();
        assert_eq!(
            retained,
            vec![
                json!({"day":1,"eligibleUsers":2,"returningUsers":1,"percentage":50.0}),
                json!({"day":7,"eligibleUsers":2,"returningUsers":2,"percentage":100.0}),
                json!({"day":14,"eligibleUsers":2,"returningUsers":1,"percentage":50.0}),
            ]
        );
        let reset = now - Duration::minutes(30);
        let (empty, daily) = read(reset, end, Some(reset)).await.unwrap();
        assert_eq!(
            empty,
            json!({"users":0,"events":0,"errors":0,"usersLastHour":1})
        );
        assert_eq!(daily, json!([]));
    }

    #[tokio::test]
    async fn dimensions_use_latest_event_carrying_each_key() {
        let Ok(url) = std::env::var("MAAP_PROPERTIES_TEST_DATABASE_URL") else {
            return;
        };
        let pool = sqlx::postgres::PgPoolOptions::new()
            .max_connections(1)
            .connect(&url)
            .await
            .unwrap();
        sqlx::raw_sql(
            r#"
            BEGIN;
            CREATE SCHEMA dimensions_test;
            SET LOCAL search_path TO dimensions_test;
            CREATE TEMP TABLE session AS
              SELECT '00000000-0000-0000-0000-000000000000'::uuid AS website_id, 1 AS session_id, 'a' AS distinct_id;
            CREATE TEMP TABLE website_event AS
              SELECT website_id, session_id, md5(id::text)::uuid AS event_id, 2 AS event_type,
                     '2026-01-01'::timestamptz + id * interval '1 second' AS created_at, tag
              FROM session CROSS JOIN (VALUES (1, NULL), (2, NULL), (3, 'test'), (5, NULL)) e(id, tag);
            CREATE TEMP TABLE event_data AS
              SELECT website_id, md5(id::text)::uuid AS website_event_id, key AS data_key, val AS string_value, 1 AS data_type
              FROM session CROSS JOIN (VALUES
                (1, 'TelemetryDeck.SDK.name', 'Swift'),
                (1, 'TelemetryDeck.SDK.version', 'old'),
                (1, 'platform', 'iOS'),
                (2, 'TelemetryDeck.SDK.version', ''),
                (2, 'platform', 'Android'),
                (3, 'TelemetryDeck.SDK.name', 'test-only'),
                (5, 'TelemetryDeck.Device.systemVersion', '17')
              ) d(id, key, val);
            CREATE TEMP VIEW event_filter_data AS SELECT * FROM event_data;
            "#,
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::raw_sql(include_str!(
            "../../prisma/migrations/36_event_dimensions/migration.sql"
        ))
        .execute(&pool)
        .await
        .unwrap();
        sqlx::raw_sql(r#"
            INSERT INTO website_event (website_id, session_id, event_id, created_at, event_type)
              SELECT website_id, session_id, md5('4')::uuid, '2026-01-02', 2 FROM session;
            INSERT INTO event_data SELECT website_id, md5('4')::uuid, k, v, 1 FROM session
              CROSS JOIN (VALUES ('platform', 'iOS'), ('TelemetryDeck.Device.systemVersion', '18')) d(k,v);
            INSERT INTO event_data SELECT website_id, md5('4')::uuid, 'TelemetryDeck.AppInfo.buildNumber', '99', 1 FROM session;
            -- Same identity and timestamp as event 4, but the legacy event has the higher UUID.
            UPDATE website_event SET session_id = 2, created_at = '2026-01-02' WHERE event_id = md5('5')::uuid;
            INSERT INTO session SELECT website_id, id, name FROM session CROSS JOIN (VALUES (2, 'a'), (3, 'b')) s(id, name);
            INSERT INTO website_event (website_id, session_id, event_id, created_at, event_type)
              SELECT website_id, session_id, md5('6')::uuid, '2026-01-02', 2 FROM session WHERE session_id = 3;
        "#).execute(&pool).await.unwrap();
        let read = |test, summary, filters| {
            let pool = pool.clone();
            async move {
                dimensions(
                    &pool,
                    Uuid::nil(),
                    DateTime::UNIX_EPOCH,
                    DateTime::<Utc>::MAX_UTC,
                    test,
                    summary,
                    &filters,
                )
                .await
                .unwrap()
            }
        };
        let ios = PropertyPredicates::event_only(&HashMap::from([(
            "epf0".into(),
            "1.eq.platform.iOS".into(),
        )]));
        let before = read(false, false, ios.clone()).await;
        let mixed = read(false, false, PropertyPredicates::default()).await;
        let summary = read(false, true, ios.clone()).await;
        assert_eq!(summary["sdkName"], json!([{"value":"Swift","users":1}]));
        assert_eq!(most_used_sdk(&summary), "Swift");
        assert_eq!(summary["sdkVersion"], json!([]));
        assert_eq!(
            mixed["systemVersion"],
            json!([{"value":"17","users":1},{"value":"Unknown","users":1}])
        );
        assert_eq!(before["sdkVersion"], json!([{"value":"old","users":1}]));
        assert_eq!(before["systemVersion"], json!([{"value":"18","users":1}]));
        assert_eq!(before["buildNumber"], json!([{"value":"99","users":1}]));
        assert!(backfill_batch(&pool, Uuid::nil()).await.unwrap().is_some());
        assert!(backfill_batch(&pool, Uuid::nil()).await.unwrap().is_none());
        assert_eq!(before, read(false, false, ios.clone()).await);
        assert_eq!(summary, read(false, true, ios).await);
        let test = read(true, true, PropertyPredicates::default()).await;
        assert_eq!(test["sdkName"], json!([{"value":"test-only","users":1}]));
        assert_eq!(test["sdkVersion"], json!([]));
        let dims = read(false, false, PropertyPredicates::default()).await;
        assert_eq!(dims, mixed);
        assert_eq!(
            dims["sdkName"],
            json!([{"value":"Swift","users":1},{"value":"Unknown","users":1}])
        );
        for key in ["sdkVersion", "appVersion"] {
            assert_eq!(dims[key], json!([{"value":"Unknown","users":2}]));
        }
        sqlx::query("ROLLBACK").execute(&pool).await.unwrap();
    }

    #[test]
    fn summary_queries_count_reported_error_events_without_requiring_error_id() {
        for sql in [SUMMARY_SQL, SUMMARY_AND_DAILY_SQL] {
            assert!(sql.contains("TelemetryDeck.Error.occurred"));
            assert!(sql.contains("AS errors"));
            assert!(!sql.contains("TelemetryDeck.Error.id"));
        }
    }

    #[test]
    fn retention_query_bounds_window_and_uses_anti_semi_join() {
        assert!(RETENTION_SQL.contains("start_day_ts"));
        assert!(RETENTION_SQL.contains("range_events AS"));
        assert!(RETENTION_SQL.contains("candidate_cohorts AS"));
        assert!(RETENTION_SQL.contains("AND NOT EXISTS ("));
        assert!(RETENTION_SQL.contains("FROM session s_prev"));
        assert!(RETENTION_SQL.contains("e_prev.created_at < bounds.start_day_ts"));
        assert!(RETENTION_SQL.contains("($6::timestamptz IS NULL OR e_prev.created_at >= $6)"));
        assert!(
            RETENTION_SQL.contains("(e_prev.created_at AT TIME ZONE $4)::date < bounds.start_day")
        );
        assert!(RETENTION_SQL.contains("($5 AND e_prev.tag = 'test')"));
        assert!(RETENTION_SQL.contains("FROM range_events r"));
        assert!(!RETENTION_SQL.contains("first_seen AS"));
    }

    #[test]
    fn format_server_timing_formats_full_and_summary_only_phases() {
        assert_eq!(
            format_server_timing(&[
                ("auth", std::time::Duration::from_micros(1200)),
                ("summary", std::time::Duration::from_micros(12400)),
                ("dims", std::time::Duration::from_micros(18900)),
                ("retention", std::time::Duration::from_micros(42100)),
            ]),
            "auth;dur=1.2, summary;dur=12.4, dims;dur=18.9, retention;dur=42.1"
        );
        assert_eq!(
            format_server_timing(&[
                ("auth", std::time::Duration::from_micros(500)),
                ("summary", std::time::Duration::from_millis(10)),
                ("dims", std::time::Duration::from_micros(5200)),
            ]),
            "auth;dur=0.5, summary;dur=10.0, dims;dur=5.2"
        );
        assert_eq!(format_server_timing(&[]), "");
    }
}
