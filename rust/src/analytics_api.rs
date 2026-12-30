use super::{
    access::{
        website_metadata_pool, website_pool, website_section_pool, Access, ShareDataVisibility,
        ShareSection,
    },
    audience::Audience,
    error_response, json_response,
    metrics::{analytics_compare_range, analytics_timezone, push_time_bucket, AnalyticsFilterSet},
    page_params, parse_ms_param, with_rust_header, AppState,
};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use chrono::{DateTime, Duration, Utc};
use rust_decimal::Decimal;
use serde_json::{json, Value};
use sqlx::{PgPool, Postgres, QueryBuilder, Row};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

pub fn register_analytics_routes(router: Router<AppState>) -> Router<AppState> {
    router
        .route("/api/websites/{website_id}/pageviews", get(pageviews))
        .route("/api/websites/{website_id}/active", get(active))
        .route("/api/realtime/{website_id}", get(realtime))
        .route("/api/websites/{website_id}/daterange", get(date_range))
        .route("/api/websites/{website_id}/values", get(values))
        .route(
            "/api/websites/{website_id}/metrics/expanded",
            get(expanded_metrics),
        )
        .route("/api/websites/{website_id}/events", get(events))
        .route(
            "/api/websites/{website_id}/events/series",
            get(event_series),
        )
        .route("/api/websites/{website_id}/events/stats", get(event_stats))
        .route("/api/websites/{website_id}/event-data", get(event_data))
        .route(
            "/api/websites/{website_id}/event-data/stats",
            get(event_data_stats),
        )
        .route(
            "/api/websites/{website_id}/event-data/events",
            get(event_data_events),
        )
        .route(
            "/api/websites/{website_id}/event-data/fields",
            get(event_data_fields),
        )
        .route(
            "/api/websites/{website_id}/event-data/properties",
            get(event_data_properties),
        )
        .route(
            "/api/websites/{website_id}/event-data/values",
            get(event_data_values),
        )
        .route(
            "/api/websites/{website_id}/event-data/{event_id}",
            get(event_data_by_id),
        )
        .route("/api/websites/{website_id}/sessions", get(sessions))
        .route(
            "/api/websites/{website_id}/sessions/stats",
            get(session_stats),
        )
        .route(
            "/api/websites/{website_id}/sessions/weekly",
            get(session_weekly),
        )
        .route(
            "/api/websites/{website_id}/sessions/{session_id}",
            get(session_detail).delete(delete_session),
        )
        .route(
            "/api/websites/{website_id}/sessions/{session_id}/activity",
            get(session_activity),
        )
        .route(
            "/api/websites/{website_id}/sessions/{session_id}/properties",
            get(session_properties),
        )
        .route(
            "/api/websites/{website_id}/session-data/properties",
            get(session_data_properties),
        )
        .route(
            "/api/websites/{website_id}/session-data/values",
            get(session_data_values),
        )
}

fn date_bounds(params: &HashMap<String, String>) -> (DateTime<Utc>, DateTime<Utc>) {
    let end = parse_ms_param(params, "endAt")
        .or_else(|| parse_ms_param(params, "endDate"))
        .unwrap_or_else(Utc::now);
    let start = parse_ms_param(params, "startAt")
        .or_else(|| parse_ms_param(params, "startDate"))
        .unwrap_or_else(|| end - Duration::days(1));
    if start <= end {
        (start, end)
    } else {
        (end, start)
    }
}

fn required_date_bounds(
    params: &HashMap<String, String>,
) -> Result<(DateTime<Utc>, DateTime<Utc>), Response> {
    let start = parse_ms_param(params, "startAt").or_else(|| parse_ms_param(params, "startDate"));
    let end = parse_ms_param(params, "endAt").or_else(|| parse_ms_param(params, "endDate"));
    match (start, end) {
        (Some(start), Some(end)) => Ok((start, end)),
        _ => Err(error_response(
            StatusCode::BAD_REQUEST,
            "A valid start and end date are required",
        )),
    }
}

fn is_test_mode(params: &HashMap<String, String>) -> bool {
    params
        .get("testMode")
        .is_some_and(|value| value.eq_ignore_ascii_case("true"))
        || params
            .get("tag")
            .is_some_and(|value| value == "test" || value == "eq.test")
}

fn unit(
    params: &HashMap<String, String>,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
) -> Result<&'static str, Response> {
    match params.get("unit").map(String::as_str) {
        Some("minute") => Ok("minute"),
        Some("hour") => Ok("hour"),
        Some("day") => Ok("day"),
        Some("month") => Ok("month"),
        Some("year") => Ok("year"),
        Some(_) => Err(error_response(StatusCode::BAD_REQUEST, "Invalid unit")),
        None if end - start <= Duration::days(2) => Ok("hour"),
        None => Ok("day"),
    }
}

fn decimal_value(value: Option<Decimal>) -> Value {
    value
        .and_then(|number| number.to_string().parse::<f64>().ok())
        .map(Value::from)
        .unwrap_or(Value::Null)
}

fn filtered_events(
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    filters: &AnalyticsFilterSet,
    audience: &Audience,
) -> QueryBuilder<'static, Postgres> {
    filtered_events_by_name(website_id, start, end, filters, audience, None)
}

fn filtered_events_by_name(
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    filters: &AnalyticsFilterSet,
    audience: &Audience,
    event_name: Option<String>,
) -> QueryBuilder<'static, Postgres> {
    let mut query = QueryBuilder::new("WITH filtered_events AS (SELECT e.*");
    push_event_window(&mut query, website_id, start, end, filters);
    if let Some(name) = event_name {
        query.push(" AND e.event_name = ").push_bind(name);
    }
    audience.push(&mut query, "e", start, end);
    query.push(") ");
    query
}

fn push_event_window(
    query: &mut QueryBuilder<'_, Postgres>,
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    filters: &AnalyticsFilterSet,
) {
    query.push(" FROM website_event e");
    filters.push_session_join(query);
    query
        .push(" WHERE e.website_id = ")
        .push_bind(website_id)
        .push(" AND e.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end);
    filters.push(query);
}

fn push_custom_events(
    query: &mut QueryBuilder<'_, Postgres>,
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    filters: &AnalyticsFilterSet,
    audience: &Audience,
) {
    push_event_window(query, website_id, start, end, filters);
    query.push(" AND e.event_type = 2");
    audience.push(query, "e", start, end);
}

async fn resolve_scope(
    pool: &PgPool,
    website_id: Uuid,
    params: &mut HashMap<String, String>,
) -> Result<(AnalyticsFilterSet, Audience), Response> {
    let audience = Audience::resolve(pool, website_id, params).await?;
    let filters = AnalyticsFilterSet::from_params(params)?;
    Ok((filters, audience))
}

async fn load_series(
    pool: &PgPool,
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    bucket: &str,
    timezone: &str,
    filters: &AnalyticsFilterSet,
    audience: &Audience,
) -> Result<(Vec<Value>, Vec<Value>), sqlx::Error> {
    let mut query = filtered_events(website_id, start, end, filters, audience);
    query.push("SELECT ");
    push_time_bucket(&mut query, "e.created_at", bucket, timezone)
        .expect("validated analytics bucket");
    query.push(
        r#" AS x,
          count(*) FILTER (WHERE e.event_type NOT IN (2, 5))::bigint AS pageviews,
          count(DISTINCT e.session_id) FILTER (WHERE e.event_type NOT IN (2, 5))::bigint AS sessions
        FROM filtered_events e
        GROUP BY 1
        ORDER BY 1"#,
    );
    let rows = query.build().fetch_all(pool).await?;
    let mut pageviews = Vec::with_capacity(rows.len());
    let mut sessions = Vec::with_capacity(rows.len());
    for row in rows {
        let x: String = row.get("x");
        pageviews.push(json!({ "x": x, "y": row.get::<i64, _>("pageviews") }));
        sessions.push(json!({ "x": x, "y": row.get::<i64, _>("sessions") }));
    }
    Ok((pageviews, sessions))
}

async fn pageviews(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Overview, ShareSection::Compare],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = date_bounds(&params);
    let bucket = match unit(&params, start, end) {
        Ok(bucket) => bucket,
        Err(response) => return response,
    };
    let timezone = match analytics_timezone(&pool, &params, false).await {
        Ok(timezone) => timezone,
        Err(response) => return response,
    };
    let Ok((pageviews, sessions)) = load_series(
        &pool, website_id, start, end, bucket, &timezone, &filters, &audience,
    )
    .await
    else {
        return error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Unable to query pageviews",
        );
    };
    let mut body = json!({ "pageviews": pageviews, "sessions": sessions });
    if let Some(compare) = params.get("compare") {
        let (compare_start, compare_end) = match analytics_compare_range(start, end, compare, end) {
            Ok(range) => range,
            Err(response) => return response,
        };
        match load_series(
            &pool,
            website_id,
            compare_start,
            compare_end,
            bucket,
            &timezone,
            &filters,
            &audience,
        )
        .await
        {
            Ok((compare_pageviews, compare_sessions)) => {
                body = json!({
                    "pageviews": body["pageviews"],
                    "sessions": body["sessions"],
                    "startDate": start,
                    "endDate": end,
                    "compare": {
                        "pageviews": compare_pageviews,
                        "sessions": compare_sessions,
                        "startDate": compare_start,
                        "endDate": compare_end
                    }
                });
            }
            Err(error) => {
                return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string())
            }
        }
    }
    json_response(body)
}

async fn active(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Overview, ShareSection::Realtime],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let mut query = QueryBuilder::<Postgres>::new(
        "SELECT count(DISTINCT session_id)::bigint AS visitors FROM website_event e WHERE e.website_id = ",
    );
    query
        .push_bind(website_id)
        .push(" AND e.created_at >= NOW() - INTERVAL '5 minutes'")
        .push(if is_test_mode(&params) {
            " AND e.tag = 'test'"
        } else {
            " AND COALESCE(e.tag, '') != 'test'"
        });
    crate::property_predicate::PropertyPredicates::event_only(&params)
        .push_for_event(&mut query, "e");
    match query.build().fetch_one(&pool).await {
        Ok(row) => json_response(json!({ "visitors": row.get::<i64, _>("visitors") })),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn realtime(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Realtime],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let can_view_rows = website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Realtime],
        ShareDataVisibility::Rows,
    )
    .await
    .is_ok();
    let end = Utc::now();
    let start = end - Duration::minutes(30);
    let bucket = match params.get("unit").map(String::as_str) {
        Some("minute") => "minute",
        Some("hour") => "hour",
        Some("day") => "day",
        Some("month") => "month",
        Some("year") => "year",
        Some(_) => return error_response(StatusCode::BAD_REQUEST, "Invalid unit"),
        None => "minute",
    };
    let timezone = match analytics_timezone(&pool, &params, false).await {
        Ok(timezone) => timezone,
        Err(response) => return response,
    };
    let mut query = filtered_events(website_id, start, end, &filters, &audience);
    query.push(
        r#"
        SELECT e.session_id, e.event_name, e.created_at, s.browser, s.os, s.device, s.country,
               e.url_path, e.referrer_domain, e.hostname, e.event_type
        FROM filtered_events e
        JOIN session s ON s.session_id = e.session_id AND s.website_id = e.website_id
        WHERE e.event_type != 5
        ORDER BY e.created_at DESC
        LIMIT 100
        "#,
    );
    let rows = match query.build().fetch_all(&pool).await {
        Ok(rows) => rows,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let (views, visitors) = match load_series(
        &pool, website_id, start, end, bucket, &timezone, &filters, &audience,
    )
    .await
    {
        Ok(series) => series,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };

    let mut countries: HashMap<String, i64> = HashMap::new();
    let mut urls: HashMap<String, i64> = HashMap::new();
    let mut referrers: HashMap<String, i64> = HashMap::new();
    let mut seen = HashSet::new();
    let mut activity = Vec::new();
    let mut custom_events = 0i64;

    for row in rows {
        let session_id: Uuid = row.get("session_id");
        let event_name: Option<String> = row.get("event_name");
        let country: Option<String> = row.get("country");
        let url_path: String = row.get("url_path");
        let referrer: Option<String> = row.get("referrer_domain");
        let base = json!({
            "sessionId": session_id,
            "eventName": event_name,
            "createdAt": row.get::<Option<DateTime<Utc>>, _>("created_at"),
            "browser": row.get::<Option<String>, _>("browser"),
            "os": row.get::<Option<String>, _>("os"),
            "device": row.get::<Option<String>, _>("device"),
            "country": country,
            "urlPath": url_path,
            "referrerDomain": referrer,
            "hostname": row.get::<Option<String>, _>("hostname")
        });
        if let Some(country) = country.filter(|value| !value.is_empty()) {
            if seen.insert(session_id) {
                *countries.entry(country).or_default() += 1;
                let mut session_event = base.clone();
                session_event["__type"] = json!("session");
                activity.push(session_event);
            }
        } else if seen.insert(session_id) {
            let mut session_event = base.clone();
            session_event["__type"] = json!("session");
            activity.push(session_event);
        }
        *urls.entry(url_path).or_default() += 1;
        if let Some(referrer) = referrer.filter(|value| !value.is_empty()) {
            *referrers.entry(referrer).or_default() += 1;
        }
        if event_name.is_some() {
            custom_events += 1;
        }
        let mut event = base;
        event["__type"] = json!(if event_name.is_some() {
            "event"
        } else {
            "pageview"
        });
        activity.push(event);
    }
    activity.reverse();

    let view_total = views
        .iter()
        .filter_map(|item| item["y"].as_i64())
        .sum::<i64>();
    let visitor_total = visitors
        .iter()
        .filter_map(|item| item["y"].as_i64())
        .sum::<i64>();
    json_response(json!({
        "countries": countries,
        "urls": urls,
        "referrers": referrers,
        "events": if can_view_rows { activity } else { Vec::new() },
        "series": { "views": views, "visitors": visitors },
        "totals": {
            "views": view_total,
            "visitors": visitor_total,
            "events": custom_events,
            "countries": countries.len()
        },
        "timestamp": Utc::now().timestamp_millis()
    }))
}

async fn date_range(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_metadata_pool(&state, &headers, website_id).await {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    match sqlx::query(
        r#"
        SELECT min(created_at) AS start_date, max(created_at) AS end_date
        FROM website_event
        WHERE website_id = $1 AND created_at >= TIMESTAMPTZ '2000-01-01T00:00:00Z'
        "#,
    )
    .bind(website_id)
    .fetch_one(&pool)
    .await
    {
        Ok(row) => json_response(json!({
            "startDate": row.get::<Option<DateTime<Utc>>, _>("start_date"),
            "endDate": row.get::<Option<DateTime<Utc>>, _>("end_date")
        })),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

fn value_column(kind: &str) -> Option<(&'static str, bool)> {
    Some(match kind {
        "path" => ("url_path", false),
        "referrer" => ("referrer_domain", false),
        "title" => ("page_title", false),
        "query" => ("url_query", false),
        "event" => ("event_name", false),
        "tag" => ("tag", false),
        "hostname" => ("hostname", false),
        "utmSource" => ("utm_source", false),
        "utmMedium" => ("utm_medium", false),
        "utmCampaign" => ("utm_campaign", false),
        "utmContent" => ("utm_content", false),
        "utmTerm" => ("utm_term", false),
        "browser" => ("browser", true),
        "os" => ("os", true),
        "device" => ("device", true),
        "language" => ("language", true),
        "country" => ("country", true),
        "city" => ("city", true),
        "region" => ("region", true),
        "distinctId" => ("distinct_id", true),
        _ => return None,
    })
}

async fn values(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[
            ShareSection::Overview,
            ShareSection::Events,
            ShareSection::Sessions,
            ShareSection::Compare,
            ShareSection::Breakdown,
            ShareSection::Utm,
            ShareSection::Attribution,
        ],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let Some((column, session_column)) = params
        .get("type")
        .and_then(|kind| value_column(kind.as_str()))
    else {
        return error_response(StatusCode::BAD_REQUEST, "Invalid value type");
    };
    if params.get("type").is_some_and(|kind| kind == "distinctId") {
        if let Err(response) = website_section_pool(
            &state,
            &headers,
            website_id,
            &[ShareSection::Sessions],
            ShareDataVisibility::Aggregate,
        )
        .await
        {
            return response;
        }
    }
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let search = params
        .get("search")
        .map(|value| format!("%{value}%"))
        .unwrap_or_else(|| "%".to_string());
    let sql = if session_column {
        format!(
            r#"
            SELECT {column}::text AS value, count(*)::bigint AS count
            FROM session
            WHERE website_id = $1 AND created_at BETWEEN $2 AND $3
              AND {column} IS NOT NULL AND {column}::text ILIKE $4
            GROUP BY {column}
            ORDER BY count(*) DESC
            LIMIT 10
            "#
        )
    } else {
        format!(
            r#"
            SELECT {column}::text AS value, count(*)::bigint AS count
            FROM website_event
            WHERE website_id = $1 AND created_at BETWEEN $2 AND $3
              AND {column} IS NOT NULL AND {column}::text ILIKE $4
            GROUP BY {column}
            ORDER BY count(*) DESC
            LIMIT 10
            "#
        )
    };
    match sqlx::query(&sql)
        .bind(website_id)
        .bind(start)
        .bind(end)
        .bind(search)
        .fetch_all(&pool)
        .await
    {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "value": row.get::<String, _>("value"),
                        "count": row.get::<i64, _>("count")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

fn expanded_column(kind: &str) -> Option<(&'static str, bool, bool)> {
    Some(match kind {
        "path" | "entry" | "exit" => ("e.url_path", false, false),
        "fullPath" => (
            "CASE WHEN COALESCE(e.url_query, '') != '' THEN e.url_path || '?' || e.url_query ELSE e.url_path END",
            false,
            false,
        ),
        "referrer" | "domain" => ("e.referrer_domain", false, false),
        "title" => ("e.page_title", false, false),
        "query" => ("e.url_query", false, false),
        "event" => ("e.event_name", false, true),
        "tag" => ("e.tag", false, false),
        "hostname" => ("e.hostname", false, false),
        "utmSource" => ("e.utm_source", false, false),
        "utmMedium" => ("e.utm_medium", false, false),
        "utmCampaign" => ("e.utm_campaign", false, false),
        "utmContent" => ("e.utm_content", false, false),
        "utmTerm" => ("e.utm_term", false, false),
        "browser" => ("s.browser", true, false),
        "os" => ("s.os", true, false),
        "device" => ("s.device", true, false),
        "screen" => ("s.screen", true, false),
        "language" => ("lower(left(s.language, 2))", true, false),
        "country" => ("s.country", true, false),
        "city" => ("s.city", true, false),
        "region" => ("s.region", true, false),
        "distinctId" => ("s.distinct_id", true, false),
        "channel" => (
            "CASE WHEN COALESCE(e.referrer_domain, '') = '' THEN 'direct' ELSE 'referral' END",
            false,
            false,
        ),
        _ => return None,
    })
}

fn expanded_event_filter(kind: &str, custom_only: bool) -> (&'static str, &'static str) {
    if custom_only {
        return ("e.event_type = 2", "count(*)");
    }
    if super::metrics::includes_custom_events_for_dimension(kind) {
        return (
            "e.event_type != 5",
            "count(*) FILTER (WHERE e.event_type NOT IN (2, 5))",
        );
    }
    ("e.event_type NOT IN (2, 5)", "count(*)")
}

async fn expanded_metrics(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Overview, ShareSection::Compare],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let Some(kind) = params.get("type").map(String::as_str) else {
        return error_response(StatusCode::BAD_REQUEST, "Invalid metric type");
    };
    let Some((column, join_session, custom_only)) = expanded_column(kind) else {
        return error_response(StatusCode::BAD_REQUEST, "Invalid metric type");
    };
    let (start, end) = date_bounds(&params);
    let limit = params
        .get("limit")
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or(500)
        .clamp(1, 1000);
    let offset = params
        .get("offset")
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or(0)
        .max(0);
    let search = params
        .get("search")
        .map(|value| format!("%{value}%"))
        .unwrap_or_else(|| "%".to_string());
    let join = if join_session {
        "JOIN session s ON s.session_id = e.session_id AND s.website_id = e.website_id"
    } else {
        "LEFT JOIN session s ON s.session_id = e.session_id AND s.website_id = e.website_id"
    };
    let (event_filter, pageview_count) = expanded_event_filter(kind, custom_only);
    let mut query = filtered_events(website_id, start, end, &filters, &audience);
    query.push(format!(
        r#"
        SELECT name,
               sum(c)::bigint AS pageviews,
               count(DISTINCT session_id)::bigint AS visitors,
               count(DISTINCT visit_id)::bigint AS visits,
               sum(CASE WHEN c = 1 THEN 1 ELSE 0 END)::bigint AS bounces,
               COALESCE(sum(EXTRACT(EPOCH FROM (max_time - min_time))), 0)::bigint AS totaltime
        FROM (
          SELECT ({column})::text AS name, e.session_id, e.visit_id, {pageview_count}::bigint AS c,
                 min(e.created_at) AS min_time, max(e.created_at) AS max_time
          FROM filtered_events e
          {join}
          WHERE {event_filter}
          GROUP BY ({column})::text, e.session_id, e.visit_id
        ) metrics
        WHERE COALESCE(name, '') != '' AND name ILIKE
        "#
    ));
    query.push_bind(search).push(
        r#"
        GROUP BY name
        ORDER BY visitors DESC, visits DESC
        LIMIT
        "#,
    );
    query.push_bind(limit).push(" OFFSET ").push_bind(offset);
    match query.build().fetch_all(&pool).await {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "name": row.get::<String, _>("name"),
                        "pageviews": row.get::<i64, _>("pageviews"),
                        "visitors": row.get::<i64, _>("visitors"),
                        "visits": row.get::<i64, _>("visits"),
                        "bounces": row.get::<i64, _>("bounces"),
                        "totaltime": row.get::<i64, _>("totaltime")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn events(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Rows,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let (page, page_size, offset) = page_params(&params);
    let event_type = match params.get("eventType") {
        Some(value) => match value.parse::<i32>() {
            Ok(value) if value > 0 => Some(value),
            _ => return error_response(StatusCode::BAD_REQUEST, "Invalid event type"),
        },
        None => None,
    };
    let search = params
        .get("search")
        .map(|value| format!("%{value}%"))
        .unwrap_or_else(|| "%".to_string());
    let mut count_query = filtered_events(website_id, start, end, &filters, &audience);
    count_query.push(
        r#"
        SELECT count(*)::bigint AS count
        FROM filtered_events e
        WHERE e.event_type != 5
          AND ((e.event_type = 2 AND COALESCE(e.event_name, '') ILIKE
        "#,
    );
    count_query
        .push_bind(search.clone())
        .push(") OR (e.event_type != 2 AND e.url_path ILIKE ")
        .push_bind(search.clone())
        .push(")) AND (")
        .push_bind(event_type)
        .push("::int IS NULL OR e.event_type = ")
        .push_bind(event_type)
        .push(")");
    let count = match count_query.build().fetch_one(&pool).await {
        Ok(row) => row.get::<i64, _>("count"),
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let mut rows_query = filtered_events(website_id, start, end, &filters, &audience);
    rows_query.push(
        r#"
        SELECT e.event_id, e.website_id, e.session_id, e.visit_id, e.created_at, e.hostname,
               e.url_path, e.url_query, e.referrer_path, e.referrer_query, e.referrer_domain,
               s.country, s.city, s.device, s.os, s.browser, e.page_title, e.event_type,
               e.event_name, EXISTS(
                 SELECT 1 FROM event_data d
                 WHERE d.website_event_id = e.event_id AND d.website_id = e.website_id
               ) AS has_data
        FROM filtered_events e
        LEFT JOIN session s ON s.session_id = e.session_id AND s.website_id = e.website_id
        WHERE e.event_type != 5
          AND ((e.event_type = 2 AND COALESCE(e.event_name, '') ILIKE
        "#,
    );
    rows_query
        .push_bind(search)
        .push(") OR (e.event_type != 2 AND e.url_path ILIKE ")
        .push_bind(
            params
                .get("search")
                .map(|value| format!("%{value}%"))
                .unwrap_or_else(|| "%".to_string()),
        )
        .push(")) AND (")
        .push_bind(event_type)
        .push("::int IS NULL OR e.event_type = ")
        .push_bind(event_type)
        .push(
            r#")
        ORDER BY e.created_at DESC
        LIMIT
        "#,
        )
        .push_bind(page_size)
        .push(" OFFSET ")
        .push_bind(offset);
    let rows = match rows_query.build().fetch_all(&pool).await {
        Ok(rows) => rows,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let data = rows
        .into_iter()
        .map(|row| {
            json!({
                "id": row.get::<Uuid, _>("event_id"),
                "websiteId": row.get::<Uuid, _>("website_id"),
                "sessionId": row.get::<Uuid, _>("session_id"),
                "visitId": row.get::<Uuid, _>("visit_id"),
                "createdAt": row.get::<Option<DateTime<Utc>>, _>("created_at"),
                "hostname": row.get::<Option<String>, _>("hostname"),
                "urlPath": row.get::<String, _>("url_path"),
                "urlQuery": row.get::<Option<String>, _>("url_query"),
                "referrerPath": row.get::<Option<String>, _>("referrer_path"),
                "referrerQuery": row.get::<Option<String>, _>("referrer_query"),
                "referrerDomain": row.get::<Option<String>, _>("referrer_domain"),
                "country": row.get::<Option<String>, _>("country"),
                "city": row.get::<Option<String>, _>("city"),
                "device": row.get::<Option<String>, _>("device"),
                "os": row.get::<Option<String>, _>("os"),
                "browser": row.get::<Option<String>, _>("browser"),
                "pageTitle": row.get::<Option<String>, _>("page_title"),
                "eventType": row.get::<i32, _>("event_type"),
                "eventName": row.get::<Option<String>, _>("event_name"),
                "hasData": row.get::<bool, _>("has_data")
            })
        })
        .collect::<Vec<_>>();
    json_response(json!({ "data": data, "count": count, "page": page, "pageSize": page_size }))
}

fn event_series_query(
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    filters: &AnalyticsFilterSet,
    audience: &Audience,
    bucket: &str,
    timezone: &str,
    limit: i64,
    group_by_property: Option<&str>,
) -> Result<QueryBuilder<'static, Postgres>, Response> {
    let mut query = QueryBuilder::new("WITH filtered_events AS (SELECT e.created_at, e.event_name");
    if group_by_property.is_some() {
        query.push(", e.website_id, e.event_id");
    }
    push_custom_events(&mut query, website_id, start, end, filters, audience);
    query.push(") ");
    if let Some(property) = group_by_property {
        query
            .push(
                r#", property_events AS (
          SELECT e.created_at,
                 COALESCE(CASE
                   WHEN d.data_type = 2 THEN replace(d.number_value::text, '.0000', '')
                   WHEN d.data_type = 4 THEN to_char(date_trunc('hour', d.date_value), 'YYYY-MM-DD HH24:MI:SS')
                   ELSE d.string_value
                 END, '') AS x
          FROM filtered_events e
          JOIN event_data d
            ON d.website_event_id = e.event_id
           AND d.website_id = e.website_id
           AND d.created_at BETWEEN
        "#,
            )
            .push_bind(start)
            .push(" AND ")
            .push_bind(end)
            .push(" AND d.data_key = ")
            .push_bind(property.to_string())
            .push(
                r#"
        ), top_values AS (
          SELECT x
          FROM property_events
          WHERE x != ''
          GROUP BY x
          ORDER BY count(*) DESC
          LIMIT
        "#,
            )
            .push_bind(limit)
            .push(
                r#"
        )
        SELECT e.x, "#,
            );
        push_time_bucket(&mut query, "e.created_at", bucket, timezone)?;
        query.push(
            r#" AS t, count(*)::bigint AS y
        FROM property_events e
        JOIN top_values v ON v.x = e.x
        GROUP BY 1, 2
        ORDER BY 2"#,
        );
        return Ok(query);
    }

    query.push("SELECT event_name AS x, ");
    push_time_bucket(&mut query, "e.created_at", bucket, timezone)?;
    query.push(
        r#" AS t, count(*)::bigint AS y
        FROM filtered_events e
        WHERE event_name IN (
            SELECT event_name FROM filtered_events
            GROUP BY event_name ORDER BY count(*) DESC LIMIT
        "#,
    );
    query.push_bind(limit).push(") GROUP BY 1, 2 ORDER BY 2");
    Ok(query)
}

async fn event_series(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let timezone = match analytics_timezone(&pool, &params, true).await {
        Ok(timezone) => timezone,
        Err(response) => return response,
    };
    let bucket = match unit(&params, start, end) {
        Ok(bucket) => bucket,
        Err(response) => return response,
    };
    let limit = params
        .get("limit")
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or(500)
        .clamp(1, 1000);
    let group_by_property = params
        .get("groupByProperty")
        .map(|value| value.trim())
        .filter(|value| !value.is_empty());
    let mut query = match event_series_query(
        website_id,
        start,
        end,
        &filters,
        &audience,
        bucket,
        &timezone,
        limit,
        group_by_property,
    ) {
        Ok(query) => query,
        Err(response) => return response,
    };
    // Generic plans can miss the property-key index condition on filtered series.
    match query
        .build()
        .persistent(!audience.properties.has_event_filters())
        .fetch_all(&pool)
        .await
    {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "x": row.get::<Option<String>, _>("x"),
                        "t": row.get::<String, _>("t"),
                        "y": row.get::<i64, _>("y")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

fn event_stat_query(
    website_id: Uuid,
    current: (DateTime<Utc>, DateTime<Utc>),
    comparison: (DateTime<Utc>, DateTime<Utc>),
    filters: &AnalyticsFilterSet,
    audience: &Audience,
) -> QueryBuilder<'static, Postgres> {
    // Bound property lookups separately, even when the windows overlap or are a year apart.
    let mut query = QueryBuilder::new("");
    for (select, (start, end)) in [("SELECT 0", current), (" UNION ALL SELECT 1", comparison)] {
        query.push(select).push(
            r#" AS period, count(*) AS events,
               count(DISTINCT e.session_id) AS visitors,
               count(DISTINCT e.visit_id) AS visits,
               count(DISTINCT e.event_name) AS unique_events"#,
        );
        push_custom_events(&mut query, website_id, start, end, filters, audience);
    }
    query.push(" ORDER BY period");
    query
}

fn event_stat_values(row: &sqlx::postgres::PgRow) -> Value {
    json!({
        "events": row.get::<i64, _>("events"),
        "visitors": row.get::<i64, _>("visitors"),
        "visits": row.get::<i64, _>("visits"),
        "uniqueEvents": row.get::<i64, _>("unique_events")
    })
}

async fn event_stats(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let compare = params.get("compare").map(String::as_str).unwrap_or("prev");
    let comparison = match analytics_compare_range(start, end, compare, Utc::now()) {
        Ok(range) => range,
        Err(response) => return response,
    };
    let mut query = event_stat_query(website_id, (start, end), comparison, &filters, &audience);
    match query
        .build()
        .persistent(!audience.properties.has_event_filters())
        .fetch_all(&pool)
        .await
    {
        Ok(rows) => {
            let mut data = event_stat_values(&rows[0]);
            data["comparison"] = event_stat_values(&rows[1]);
            json_response(json!({ "data": data }))
        }
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

fn event_data_json(row: &sqlx::postgres::PgRow) -> Value {
    json!({
        "websiteId": row.get::<Uuid, _>("website_id"),
        "eventId": row.get::<Uuid, _>("website_event_id"),
        "eventName": row.get::<Option<String>, _>("event_name"),
        "dataKey": row.get::<String, _>("data_key"),
        "stringValue": row.get::<Option<String>, _>("string_value"),
        "numberValue": decimal_value(row.get::<Option<Decimal>, _>("number_value")),
        "dateValue": row.get::<Option<DateTime<Utc>>, _>("date_value"),
        "dataType": row.get::<i32, _>("data_type"),
        "createdAt": row.get::<Option<DateTime<Utc>>, _>("created_at")
    })
}

async fn event_data(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Rows,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let (page, page_size, offset) = page_params(&params);
    let mut rows_query = filtered_events_by_name(
        website_id,
        start,
        end,
        &filters,
        &audience,
        params.remove("event"),
    );
    rows_query.push(
        r#"
        , matching AS (
          SELECT d.website_event_id, e.event_name, max(d.created_at) AS created_at
          FROM event_data d
          JOIN filtered_events e ON e.event_id = d.website_event_id AND e.website_id = d.website_id
          WHERE d.website_id =
        "#,
    );
    rows_query
        .push_bind(website_id)
        .push(" AND d.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end)
        .push(
            r#"
          GROUP BY d.website_event_id, e.event_name
        ), selected AS (
          SELECT website_event_id, event_name FROM matching ORDER BY created_at DESC
          LIMIT
        "#,
        )
        .push_bind(page_size)
        .push(" OFFSET ")
        .push_bind(offset)
        .push(
            r#"
        )
        SELECT c.total, d.website_id, d.website_event_id, selected.event_name, d.data_key, d.string_value,
               d.number_value, d.date_value, d.data_type, d.created_at
        FROM (SELECT count(*) AS total FROM matching) c
        LEFT JOIN selected ON true
        LEFT JOIN event_data d ON selected.website_event_id = d.website_event_id AND d.website_id =
        "#,
        )
        .push_bind(website_id)
        .push(" AND d.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end)
        .push(
            r#"
        ORDER BY d.created_at DESC
        "#,
        );
    let rows = match rows_query.build().fetch_all(&pool).await {
        Ok(rows) => rows,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let count = rows[0].get::<i64, _>("total");
    let mut events = Vec::new();
    let mut positions = HashMap::new();
    for row in rows {
        let Some(event_id) = row.get::<Option<Uuid>, _>("website_event_id") else {
            continue;
        };
        let position = *positions.entry(event_id).or_insert_with(|| {
            events.push(json!({
                "websiteId": row.get::<Uuid, _>("website_id"),
                "eventId": event_id,
                "eventName": row.get::<Option<String>, _>("event_name"),
                "eventProperties": []
            }));
            events.len() - 1
        });
        events[position]["eventProperties"]
            .as_array_mut()
            .expect("eventProperties is initialized as an array")
            .push(json!({
                "dataKey": row.get::<String, _>("data_key"),
                "stringValue": row.get::<Option<String>, _>("string_value"),
                "numberValue": decimal_value(row.get::<Option<Decimal>, _>("number_value")),
                "dateValue": row.get::<Option<DateTime<Utc>>, _>("date_value"),
                "dataType": row.get::<i32, _>("data_type"),
                "createdAt": row.get::<Option<DateTime<Utc>>, _>("created_at")
            }));
    }
    json_response(json!({
        "data": events,
        "count": count,
        "page": page,
        "pageSize": page_size
    }))
}

async fn event_data_stats(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let mut query = filtered_events(website_id, start, end, &filters, &audience);
    query.push(
        r#"
        SELECT count(DISTINCT d.website_event_id)::bigint AS events,
               count(DISTINCT d.data_key)::bigint AS properties,
               count(*)::bigint AS records
        FROM event_data d
        JOIN filtered_events e ON e.event_id = d.website_event_id AND e.website_id = d.website_id
        WHERE d.website_id =
        "#,
    );
    query
        .push_bind(website_id)
        .push(" AND d.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end);
    match query.build().fetch_one(&pool).await {
        Ok(row) => json_response(json!({
            "events": row.get::<i64, _>("events"),
            "properties": row.get::<i64, _>("properties"),
            "records": row.get::<i64, _>("records")
        })),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn event_data_events(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let mut query = filtered_events_by_name(
        website_id,
        start,
        end,
        &filters,
        &audience,
        params.remove("event"),
    );
    query.push(
        r#"
        SELECT e.event_name, d.data_key, d.data_type, d.string_value, count(*)::bigint AS total
        FROM event_data d
        JOIN filtered_events e ON e.event_id = d.website_event_id AND e.website_id = d.website_id
        WHERE d.website_id =
        "#,
    );
    query
        .push_bind(website_id)
        .push(" AND d.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end)
        .push(
            " GROUP BY e.event_name, d.data_key, d.data_type, d.string_value \
             ORDER BY 1, 2, 3, 5 DESC LIMIT 500",
        );
    match query.build().fetch_all(&pool).await {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "eventName": row.get::<Option<String>, _>("event_name"),
                        "propertyName": row.get::<String, _>("data_key"),
                        "dataType": row.get::<i32, _>("data_type"),
                        "propertyValue": row.get::<Option<String>, _>("string_value"),
                        "total": row.get::<i64, _>("total")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn event_data_fields(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let mut query = filtered_events_by_name(
        website_id,
        start,
        end,
        &filters,
        &audience,
        params.remove("eventName"),
    );
    query.push(
        r#"
        SELECT d.data_key, d.data_type, count(*)::bigint AS total
        FROM event_filter_data d
        JOIN filtered_events e ON e.event_id = d.website_event_id AND e.website_id = d.website_id
        WHERE d.website_id =
        "#,
    );
    query
        .push_bind(website_id)
        .push(" AND d.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end)
        .push(" GROUP BY d.data_key, d.data_type ORDER BY total DESC, d.data_key");
    match query.build().fetch_all(&pool).await {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "propertyName": row.get::<String, _>("data_key"),
                        "dataType": row.get::<i32, _>("data_type"),
                        "total": row.get::<i64, _>("total")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn event_data_properties(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let mut query = filtered_events(website_id, start, end, &filters, &audience);
    query.push(
        r#"
        SELECT e.event_name, d.data_key, d.data_type, count(*)::bigint AS total
        FROM event_data d
        JOIN filtered_events e ON e.event_id = d.website_event_id AND e.website_id = d.website_id
        WHERE d.website_id =
        "#,
    );
    query
        .push_bind(website_id)
        .push(" AND d.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end)
        .push(
            r#"
        GROUP BY e.event_name, d.data_key, d.data_type
        ORDER BY total DESC
        LIMIT 500
        "#,
        );
    match query.build().fetch_all(&pool).await {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "eventName": row.get::<Option<String>, _>("event_name"),
                        "propertyName": row.get::<String, _>("data_key"),
                        "dataType": row.get::<i32, _>("data_type"),
                        "total": row.get::<i64, _>("total")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn event_data_values(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let Some(property_name) = params.get("propertyName").cloned() else {
        return error_response(StatusCode::BAD_REQUEST, "propertyName is required");
    };
    let additional = match params.get("additionalPropertyNames") {
        Some(raw) => match serde_json::from_str::<Vec<String>>(raw) {
            Ok(names) if (1..=15).contains(&names.len()) => names,
            _ => return error_response(StatusCode::BAD_REQUEST, "Invalid additionalPropertyNames"),
        },
        None => Vec::new(),
    };
    let batch = !additional.is_empty();
    let mut names = vec![property_name];
    names.extend(additional);
    if batch
        && names
            .iter()
            .any(|name| name.is_empty() || name.contains('\0') || name.chars().count() > 500)
    {
        return error_response(StatusCode::BAD_REQUEST, "Invalid property name");
    }
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let data_type = params
        .get("dataType")
        .and_then(|value| value.parse::<i32>().ok());
    let mut query = filtered_events_by_name(
        website_id,
        start,
        end,
        &filters,
        &audience,
        params.remove("eventName"),
    );
    if batch {
        query.push(", counts AS (");
    }
    // The platform picker can use an index-only scan if it only reads the string value.
    let single_string = !batch && data_type == Some(1);
    if single_string {
        query.push("SELECT d.string_value AS value, ");
    } else {
        query.push(
            r#"SELECT d.data_key, CASE
                 WHEN d.data_type = 2 THEN replace(d.number_value::text, '.0000', '')
                 WHEN d.data_type = 4 THEN to_char(date_trunc('hour', d.date_value), 'YYYY-MM-DD HH24:MI:SS')
                 ELSE d.string_value
               END AS value, "#,
        );
    }
    query.push(
        r#"count(*)::bigint AS total
        FROM event_filter_data d
        JOIN filtered_events e ON e.event_id = d.website_event_id AND e.website_id = d.website_id
        WHERE d.website_id =
        "#,
    );
    query
        .push_bind(website_id)
        .push(" AND d.created_at BETWEEN ")
        .push_bind(start)
        .push(" AND ")
        .push_bind(end)
        .push(" AND d.data_key = ANY(")
        .push_bind(names)
        .push(")");
    if let Some(kind) = data_type {
        query.push(" AND d.data_type = ").push_bind(kind);
    }
    query.push(if single_string {
        " GROUP BY value "
    } else {
        " GROUP BY d.data_key, value "
    });
    if batch {
        query.push(
            r#"), ranked AS (
                SELECT *, row_number() OVER (PARTITION BY data_key ORDER BY total DESC, value) AS rank
                FROM counts
            )
            SELECT data_key, value, total FROM ranked WHERE rank <= 100 ORDER BY data_key, rank"#,
        );
    } else {
        query.push("ORDER BY total DESC, value LIMIT 100");
    }
    // Generic plans can rescan the full date index for each event when key selectivity varies.
    match query.build().persistent(false).fetch_all(&pool).await {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    let mut item = json!({
                        "value": row.get::<Option<String>, _>("value"),
                        "total": row.get::<i64, _>("total")
                    });
                    if batch {
                        item["propertyName"] = json!(row.get::<String, _>("data_key"));
                    }
                    item
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn event_data_by_id(
    State(state): State<AppState>,
    Path((website_id, event_id)): Path<(Uuid, Uuid)>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Events],
        ShareDataVisibility::Rows,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    match sqlx::query(
        r#"
        SELECT d.website_id, d.website_event_id, e.event_name, d.data_key, d.string_value,
               d.number_value, d.date_value, d.data_type, d.created_at
        FROM event_data d
        JOIN website_event e ON e.event_id = d.website_event_id AND e.website_id = d.website_id
        WHERE d.website_id = $1 AND d.website_event_id = $2
        ORDER BY d.data_key
        "#,
    )
    .bind(website_id)
    .bind(event_id)
    .fetch_all(&pool)
    .await
    {
        Ok(rows) => json_response(Value::Array(rows.iter().map(event_data_json).collect())),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn sessions(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let (page, page_size, offset) = page_params(&params);
    let search = params
        .get("search")
        .map(|value| format!("%{value}%"))
        .unwrap_or_else(|| "%".to_string());
    let mut count_query = filtered_events(website_id, start, end, &filters, &audience);
    count_query.push(
        r#"
        SELECT count(DISTINCT e.session_id)::bigint AS count
        FROM filtered_events e
        JOIN session s ON s.session_id = e.session_id AND s.website_id = e.website_id
        WHERE e.event_type != 5
          AND (COALESCE(s.distinct_id, '') ILIKE
        "#,
    );
    count_query
        .push_bind(search.clone())
        .push(" OR COALESCE(s.city, '') ILIKE ")
        .push_bind(search.clone())
        .push(" OR COALESCE(s.browser, '') ILIKE ")
        .push_bind(search.clone())
        .push(" OR COALESCE(s.os, '') ILIKE ")
        .push_bind(search.clone())
        .push(" OR COALESCE(s.device, '') ILIKE ")
        .push_bind(search.clone())
        .push(")");
    let count = match count_query.build().fetch_one(&pool).await {
        Ok(row) => row.get::<i64, _>("count"),
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let mut rows_query = filtered_events(website_id, start, end, &filters, &audience);
    rows_query.push(
        r#"
        SELECT s.session_id, s.website_id, max(e.hostname) AS hostname, s.browser, s.os, s.device,
               s.screen, s.language, s.country, s.region, s.city, min(e.created_at) AS first_at,
               max(e.created_at) AS last_at, count(DISTINCT e.visit_id)::bigint AS visits,
               count(*) FILTER (WHERE e.event_type = 1)::bigint AS views,
               count(*) FILTER (WHERE e.event_type = 2)::bigint AS events,
               max(e.created_at) AS created_at
        FROM filtered_events e
        JOIN session s ON s.session_id = e.session_id AND s.website_id = e.website_id
        WHERE e.event_type != 5
          AND (COALESCE(s.distinct_id, '') ILIKE
        "#,
    );
    rows_query
        .push_bind(search.clone())
        .push(" OR COALESCE(s.city, '') ILIKE ")
        .push_bind(search.clone())
        .push(" OR COALESCE(s.browser, '') ILIKE ")
        .push_bind(search.clone())
        .push(" OR COALESCE(s.os, '') ILIKE ")
        .push_bind(search.clone())
        .push(" OR COALESCE(s.device, '') ILIKE ")
        .push_bind(search)
        .push(
            r#")
        GROUP BY s.session_id, s.website_id, s.browser, s.os, s.device, s.screen,
                 s.language, s.country, s.region, s.city
        ORDER BY max(e.created_at) DESC, s.session_id
        LIMIT
        "#,
        )
        .push_bind(page_size)
        .push(" OFFSET ")
        .push_bind(offset);
    let rows = match rows_query.build().fetch_all(&pool).await {
        Ok(rows) => rows,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let data = rows
        .into_iter()
        .map(|row| {
            json!({
                "id": row.get::<Uuid, _>("session_id"),
                "websiteId": row.get::<Uuid, _>("website_id"),
                "hostname": row.get::<Option<String>, _>("hostname"),
                "browser": row.get::<Option<String>, _>("browser"),
                "os": row.get::<Option<String>, _>("os"),
                "device": row.get::<Option<String>, _>("device"),
                "screen": row.get::<Option<String>, _>("screen"),
                "language": row.get::<Option<String>, _>("language"),
                "country": row.get::<Option<String>, _>("country"),
                "region": row.get::<Option<String>, _>("region"),
                "city": row.get::<Option<String>, _>("city"),
                "firstAt": row.get::<Option<DateTime<Utc>>, _>("first_at"),
                "lastAt": row.get::<Option<DateTime<Utc>>, _>("last_at"),
                "visits": row.get::<i64, _>("visits"),
                "views": row.get::<i64, _>("views"),
                "events": row.get::<i64, _>("events"),
                "createdAt": row.get::<Option<DateTime<Utc>>, _>("created_at")
            })
        })
        .collect::<Vec<_>>();
    json_response(json!({ "data": data, "count": count, "page": page, "pageSize": page_size }))
}

async fn session_stats(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let mut query = filtered_events(website_id, start, end, &filters, &audience);
    query.push(
        r#"
        SELECT count(*) FILTER (WHERE e.event_type = 1)::bigint AS pageviews,
               count(DISTINCT e.session_id)::bigint AS visitors,
               count(DISTINCT e.visit_id)::bigint AS visits,
               count(DISTINCT s.country)::bigint AS countries,
               count(*) FILTER (WHERE e.event_type = 2)::bigint AS events
        FROM filtered_events e
        JOIN session s ON s.session_id = e.session_id AND s.website_id = e.website_id
        WHERE e.event_type != 5
        "#,
    );
    match query.build().fetch_one(&pool).await {
        Ok(row) => json_response(json!({
            "pageviews": { "value": row.get::<i64, _>("pageviews") },
            "visitors": { "value": row.get::<i64, _>("visitors") },
            "visits": { "value": row.get::<i64, _>("visits") },
            "countries": { "value": row.get::<i64, _>("countries") },
            "events": { "value": row.get::<i64, _>("events") }
        })),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

fn session_weekly_query(
    website_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    filters: &AnalyticsFilterSet,
    audience: &Audience,
    timezone: &str,
) -> QueryBuilder<'static, Postgres> {
    let mut query = filtered_events(website_id, start, end, filters, audience);
    query
        .push("SELECT extract(dow FROM e.created_at AT TIME ZONE ")
        .push_bind(timezone.to_string())
        .push(")::int AS day, extract(hour FROM e.created_at AT TIME ZONE ")
        .push_bind(timezone.to_string())
        .push(
            r#")::int AS hour,
               count(DISTINCT e.session_id)::bigint AS value
        FROM filtered_events e
        WHERE e.event_type != 5
        GROUP BY 1, 2
        "#,
        );
    query
}

async fn session_weekly(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Overview, ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let timezone = match analytics_timezone(&pool, &params, true).await {
        Ok(timezone) => timezone,
        Err(response) => return response,
    };
    let mut query = session_weekly_query(website_id, start, end, &filters, &audience, &timezone);
    let rows = match query.build().fetch_all(&pool).await {
        Ok(rows) => rows,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let mut weekly = vec![vec![0i64; 24]; 7];
    for row in rows {
        let day = row.get::<i32, _>("day") as usize;
        let hour = row.get::<i32, _>("hour") as usize;
        if day < 7 && hour < 24 {
            weekly[day][hour] = row.get::<i64, _>("value");
        }
    }
    json_response(json!(weekly))
}

async fn session_detail(
    State(state): State<AppState>,
    Path((website_id, session_id)): Path<(Uuid, Uuid)>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let can_delete = website_pool(&state, &headers, website_id, Access::Delete)
        .await
        .is_ok();
    let row = match sqlx::query(
        r#"
        WITH visit_stats AS (
          SELECT visit_id, min(created_at) AS min_at, max(created_at) AS max_at,
                 count(*) FILTER (WHERE event_type = 1)::bigint AS views,
                 count(*) FILTER (WHERE event_type = 2)::bigint AS events
          FROM website_event
          WHERE website_id = $1 AND session_id = $2 AND event_type != 5
          GROUP BY visit_id
        )
        SELECT s.session_id, s.website_id, s.distinct_id, s.browser, s.os, s.device, s.screen,
               s.language, s.country, s.region, s.city, min(v.min_at) AS first_at,
               max(v.max_at) AS last_at, count(*)::bigint AS visits,
               COALESCE(sum(v.views), 0)::bigint AS views,
               COALESCE(sum(v.events), 0)::bigint AS events,
               COALESCE(sum(EXTRACT(EPOCH FROM (v.max_at - v.min_at))), 0)::bigint AS totaltime
        FROM session s
        JOIN visit_stats v ON true
        WHERE s.website_id = $1 AND s.session_id = $2
        GROUP BY s.session_id, s.website_id, s.distinct_id, s.browser, s.os, s.device, s.screen,
                 s.language, s.country, s.region, s.city
        "#,
    )
    .bind(website_id)
    .bind(session_id)
    .fetch_optional(&pool)
    .await
    {
        Ok(Some(row)) => row,
        Ok(None) => return with_rust_header(StatusCode::NOT_FOUND.into_response()),
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    let distinct_id: Option<String> = row.get("distinct_id");
    let mut distinct_ids = Vec::new();
    if let Ok(rows) = sqlx::query(
        "SELECT DISTINCT distinct_id FROM session_link WHERE website_id = $1 AND session_id = $2 ORDER BY distinct_id",
    )
    .bind(website_id)
    .bind(session_id)
    .fetch_all(&pool)
    .await
    {
        distinct_ids.extend(rows.into_iter().map(|item| item.get::<String, _>("distinct_id")));
    }
    if distinct_ids.is_empty() {
        if let Some(value) = distinct_id.clone() {
            distinct_ids.push(value);
        }
    }
    let stitched_session_count = if distinct_ids.len() == 1 {
        sqlx::query(
            "SELECT count(DISTINCT session_id)::bigint AS count FROM session_link WHERE website_id = $1 AND distinct_id = $2",
        )
        .bind(website_id)
        .bind(&distinct_ids[0])
        .fetch_optional(&pool)
        .await
        .ok()
        .flatten()
        .map(|item| item.get::<i64, _>("count").max(1))
        .unwrap_or(1)
    } else {
        1
    };
    json_response(json!({
        "id": row.get::<Uuid, _>("session_id"),
        "websiteId": row.get::<Uuid, _>("website_id"),
        "distinctId": if distinct_ids.len() == 1 { json!(distinct_ids[0]) } else { Value::Null },
        "browser": row.get::<Option<String>, _>("browser"),
        "os": row.get::<Option<String>, _>("os"),
        "device": row.get::<Option<String>, _>("device"),
        "screen": row.get::<Option<String>, _>("screen"),
        "language": row.get::<Option<String>, _>("language"),
        "country": row.get::<Option<String>, _>("country"),
        "region": row.get::<Option<String>, _>("region"),
        "city": row.get::<Option<String>, _>("city"),
        "firstAt": row.get::<Option<DateTime<Utc>>, _>("first_at"),
        "lastAt": row.get::<Option<DateTime<Utc>>, _>("last_at"),
        "visits": row.get::<i64, _>("visits"),
        "views": row.get::<i64, _>("views"),
        "events": row.get::<i64, _>("events"),
        "totaltime": row.get::<i64, _>("totaltime"),
        "canDelete": can_delete,
        "distinctIds": distinct_ids,
        "stitchedSessionCount": stitched_session_count
    }))
}

async fn delete_session(
    State(state): State<AppState>,
    Path((website_id, session_id)): Path<(Uuid, Uuid)>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_pool(&state, &headers, website_id, Access::Delete).await {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let mut transaction = match pool.begin().await {
        Ok(transaction) => transaction,
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    };
    match sqlx::query("SELECT 1 FROM session WHERE website_id = $1 AND session_id = $2 FOR UPDATE")
        .bind(website_id)
        .bind(session_id)
        .fetch_optional(&mut *transaction)
        .await
    {
        Ok(Some(_)) => {}
        Ok(None) => return with_rust_header(StatusCode::NOT_FOUND.into_response()),
        Err(error) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
    for statement in [
        "DELETE FROM event_data WHERE website_id = $1 AND website_event_id IN (SELECT event_id FROM website_event WHERE website_id = $1 AND session_id = $2)",
        "DELETE FROM session_replay_saved WHERE website_id = $1 AND visit_id IN (
            SELECT visit_id FROM website_event WHERE website_id = $1 AND session_id = $2
            UNION ALL
            SELECT visit_id FROM session_replay WHERE website_id = $1 AND session_id = $2
        )",
        "DELETE FROM session_replay WHERE website_id = $1 AND session_id = $2",
        "DELETE FROM heatmap_event WHERE website_id = $1 AND session_id = $2",
        "DELETE FROM session_data WHERE website_id = $1 AND session_id = $2",
        "DELETE FROM revenue WHERE website_id = $1 AND session_id = $2",
        "DELETE FROM session_link WHERE website_id = $1 AND session_id = $2",
        "DELETE FROM website_event WHERE website_id = $1 AND session_id = $2",
        "DELETE FROM session WHERE website_id = $1 AND session_id = $2",
    ] {
        if let Err(error) = sqlx::query(statement)
            .bind(website_id)
            .bind(session_id)
            .execute(&mut *transaction)
            .await
        {
            return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string());
        }
    }
    if let Err(error) = transaction.commit().await {
        return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string());
    }
    json_response(json!({ "ok": true }))
}

async fn session_activity(
    State(state): State<AppState>,
    Path((website_id, session_id)): Path<(Uuid, Uuid)>,
    Query(params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let distinct_id = params.get("distinctId").filter(|id| !id.is_empty());
    if distinct_id.is_some_and(|id| id.encode_utf16().count() > 50) {
        return error_response(StatusCode::BAD_REQUEST, "Invalid distinctId");
    }
    match sqlx::query(
        r#"
        WITH identity AS (
            SELECT COALESCE($5::text, CASE WHEN count(DISTINCT distinct_id) = 1 THEN min(distinct_id) END) AS id
            FROM session_link WHERE website_id = $1 AND session_id = $2
        ), linked AS (
            SELECT session_id, min(created_at) AS linked_at
            FROM session_link WHERE website_id = $1 AND distinct_id = (SELECT id FROM identity)
            GROUP BY session_id
        ), bounds AS (
            SELECT greatest((SELECT reset_at FROM website WHERE website_id=$1),
                     least($3::timestamptz, CASE WHEN bool_or(session_id <> $2)
                       THEN date_trunc('month', min(linked_at), 'UTC') END)) AS since,
                   greatest($4::timestamptz, CASE WHEN bool_or(session_id <> $2)
                     THEN date_trunc('month', max(linked_at), 'UTC') + interval '1 month - 1 millisecond' END) AS until
            FROM linked
        )
        SELECT e.created_at, e.url_path, e.url_query, e.referrer_domain, e.event_id,
               e.event_type, e.event_name, e.visit_id, e.hostname,
               EXISTS(SELECT 1 FROM event_data d WHERE d.website_id = e.website_id
                 AND d.website_event_id = e.event_id AND d.created_at BETWEEN b.since AND b.until) AS has_data
        FROM website_event e CROSS JOIN bounds b
        WHERE e.website_id = $1 AND (e.session_id = $2 OR e.session_id IN (SELECT session_id FROM linked))
          AND e.created_at BETWEEN b.since AND b.until
          AND e.event_type != 5
        ORDER BY e.created_at DESC
        LIMIT 500
        "#,
    )
    .bind(website_id)
    .bind(session_id)
    .bind(start)
    .bind(end)
    .bind(distinct_id)
    .fetch_all(&pool)
    .await
    {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "createdAt": row.get::<Option<DateTime<Utc>>, _>("created_at"),
                        "urlPath": row.get::<String, _>("url_path"),
                        "urlQuery": row.get::<Option<String>, _>("url_query"),
                        "referrerDomain": row.get::<Option<String>, _>("referrer_domain"),
                        "eventId": row.get::<Uuid, _>("event_id"),
                        "eventType": row.get::<i32, _>("event_type"),
                        "eventName": row.get::<Option<String>, _>("event_name"),
                        "visitId": row.get::<Uuid, _>("visit_id"),
                        "hostname": row.get::<Option<String>, _>("hostname"),
                        "hasData": row.get::<bool, _>("has_data")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

fn session_data_json(row: &sqlx::postgres::PgRow) -> Value {
    json!({
        "websiteId": row.get::<Uuid, _>("website_id"),
        "sessionId": row.get::<Uuid, _>("session_id"),
        "dataKey": row.get::<String, _>("data_key"),
        "dataType": row.get::<i32, _>("data_type"),
        "stringValue": row.get::<Option<String>, _>("string_value").map(|value| value.replace(".0000", "")),
        "numberValue": decimal_value(row.get::<Option<Decimal>, _>("number_value")),
        "dateValue": row.get::<Option<DateTime<Utc>>, _>("date_value"),
        "createdAt": row.get::<Option<DateTime<Utc>>, _>("created_at")
    })
}

async fn session_properties(
    State(state): State<AppState>,
    Path((website_id, session_id)): Path<(Uuid, Uuid)>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    match sqlx::query(
        r#"
        SELECT website_id, session_id, data_key, data_type, string_value, number_value,
               date_value, created_at
        FROM session_data
        WHERE website_id = $1 AND session_id = $2
        ORDER BY data_key
        "#,
    )
    .bind(website_id)
    .bind(session_id)
    .fetch_all(&pool)
    .await
    {
        Ok(rows) => json_response(Value::Array(rows.iter().map(session_data_json).collect())),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn session_data_properties(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let property_name = params.get("propertyName").cloned();
    let mut query = filtered_events(website_id, start, end, &filters, &audience);
    query.push(
        r#"
        , filtered_sessions AS (
          SELECT DISTINCT e.session_id, e.website_id
          FROM filtered_events e
          WHERE e.event_type != 5
        ),
        selected_property_sessions AS (
          SELECT DISTINCT d.session_id, d.website_id
          FROM session_data d
          JOIN filtered_sessions f
            ON f.session_id = d.session_id AND f.website_id = d.website_id
          WHERE
        "#,
    );
    query
        .push_bind(property_name.clone())
        .push("::text IS NULL OR d.data_key = ")
        .push_bind(property_name)
        .push(") SELECT d.data_key, d.data_type, count(DISTINCT d.session_id)::bigint AS total FROM session_data d JOIN selected_property_sessions s ON s.session_id = d.session_id AND s.website_id = d.website_id WHERE d.website_id = ")
        .push_bind(website_id)
        .push(
            r#" AND d.data_key != ''
        GROUP BY d.data_key, d.data_type
        ORDER BY total DESC, d.data_key
        LIMIT 500
        "#,
        );
    match query.build().fetch_all(&pool).await {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "propertyName": row.get::<String, _>("data_key"),
                        "dataType": row.get::<i32, _>("data_type"),
                        "total": row.get::<i64, _>("total")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

async fn session_data_values(
    State(state): State<AppState>,
    Path(website_id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let pool = match website_section_pool(
        &state,
        &headers,
        website_id,
        &[ShareSection::Sessions],
        ShareDataVisibility::Aggregate,
    )
    .await
    {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let Some(property_name) = params.get("propertyName").cloned() else {
        return error_response(StatusCode::BAD_REQUEST, "propertyName is required");
    };
    let (filters, audience) = match resolve_scope(&pool, website_id, &mut params).await {
        Ok(scope) => scope,
        Err(response) => return response,
    };
    let (start, end) = match required_date_bounds(&params) {
        Ok(bounds) => bounds,
        Err(response) => return response,
    };
    let data_type = params
        .get("dataType")
        .and_then(|value| value.parse::<i32>().ok());
    let mut query = filtered_events(website_id, start, end, &filters, &audience);
    if data_type == Some(5) {
        query.push(
            r#"SELECT item.value, count(*)::bigint AS total
        FROM filtered_events e
        JOIN session_data d ON d.session_id = e.session_id AND d.website_id = e.website_id
        CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(d.string_value, '[]')::jsonb) item(value)
        WHERE e.event_type != 5 AND d.data_key = "#,
        );
        query
            .push_bind(property_name)
            .push(" AND d.data_type = 5 GROUP BY item.value ORDER BY total DESC LIMIT 500");
    } else {
        query.push(
            r#"
        SELECT CASE
                 WHEN d.data_type = 2 THEN replace(d.number_value::text, '.0000', '')
                 WHEN d.data_type = 4 THEN to_char(date_trunc('hour', d.date_value), 'YYYY-MM-DD HH24:MI:SS')
                 ELSE d.string_value
               END AS value,
               count(*)::bigint AS total
        FROM filtered_events e
        JOIN session_data d ON d.session_id = e.session_id AND d.website_id = e.website_id
        WHERE e.event_type != 5 AND d.data_key =
        "#,
        );
        query
            .push_bind(property_name)
            .push(" AND (")
            .push_bind(data_type)
            .push("::int IS NULL OR d.data_type = ")
            .push_bind(data_type)
            .push(
                r#")
        GROUP BY value
        ORDER BY total DESC
        LIMIT 500
        "#,
            );
    }
    match query.build().fetch_all(&pool).await {
        Ok(rows) => json_response(Value::Array(
            rows.into_iter()
                .map(|row| {
                    json!({
                        "value": row.get::<Option<String>, _>("value"),
                        "total": row.get::<i64, _>("total")
                    })
                })
                .collect(),
        )),
        Err(error) => error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_scope() -> (AnalyticsFilterSet, Audience) {
        (
            AnalyticsFilterSet::from_params(&HashMap::new()).unwrap(),
            Audience::default(),
        )
    }

    async fn session_fixture() -> Option<(AppState, HeaderMap, Uuid, Uuid)> {
        let url = std::env::var("MAAP_PROPERTIES_TEST_DATABASE_URL").ok()?;
        let pool = sqlx::postgres::PgPoolOptions::new()
            .max_connections(1)
            .connect(&url)
            .await
            .unwrap();
        sqlx::raw_sql(
            r#"SET search_path = pg_temp, pg_catalog;
            CREATE TEMP TABLE "user" AS SELECT gen_random_uuid() user_id, 'user'::text role,
                ''::text password, NULL::timestamptz deleted_at;
            CREATE TEMP TABLE website AS SELECT gen_random_uuid() website_id, user_id,
                NULL::uuid team_id, deleted_at FROM "user";
            CREATE TEMP TABLE team (team_id uuid, deleted_at timestamptz);
            CREATE TEMP TABLE team_user (team_id uuid, user_id uuid, role text);
            CREATE TEMP TABLE link (link_id uuid, user_id uuid, team_id uuid, deleted_at timestamptz);
            CREATE TEMP TABLE pixel (pixel_id uuid, user_id uuid, team_id uuid, deleted_at timestamptz);
            CREATE TEMP TABLE board (board_id uuid, user_id uuid, team_id uuid);
            CREATE TEMP TABLE session AS SELECT website_id, gen_random_uuid() session_id,
                distinct_id, NULL::text browser, NULL::text os, NULL::text device, NULL::text screen,
                NULL::text language, NULL::text country, NULL::text region, NULL::text city
                FROM website CROSS JOIN (VALUES ('visitor-blue'), ('visitor-red')) v(distinct_id);
            CREATE TEMP TABLE website_event AS SELECT website_id, session_id, gen_random_uuid() event_id,
                CASE distinct_id WHEN 'visitor-blue' THEN 1 ELSE 2 END visit_id,
                '2026-01-01'::timestamptz created_at, 1 event_type, NULL::text hostname, NULL::text tag
                FROM session;"#,
        )
        .execute(&pool)
        .await
        .unwrap();
        let (user, site, blue): (Uuid, Uuid, Uuid) = sqlx::query_as(
            "SELECT user_id, website_id, session_id FROM website JOIN session USING (website_id)
             WHERE distinct_id = 'visitor-blue'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        let token =
            crate::create_secure_token(&json!({"userId": user}), &crate::secret_hash()).unwrap();
        let mut headers = HeaderMap::new();
        headers.insert("authorization", format!("Bearer {token}").parse().unwrap());
        let state = AppState {
            db: Some(pool),
            http: reqwest::Client::new(),
            td_options: Default::default(),
            node_upstream: None,
            static_root: Default::default(),
            icon_cache: Default::default(),
        };
        Some((state, headers, site, blue))
    }

    #[tokio::test]
    async fn sessions_filter_count_and_rows_by_plain_and_encoded_visitor_id() {
        let Some((state, headers, site, blue)) = session_fixture().await else {
            return;
        };
        for id in ["visitor-blue", "eq.visitor-blue", "c.blue"] {
            let params = HashMap::from([
                ("startAt".into(), "2025-12-31T00:00:00Z".into()),
                ("endAt".into(), "2026-01-02T00:00:00Z".into()),
                ("distinctId".into(), id.into()),
            ]);
            let res = sessions(
                State(state.clone()),
                Path(site),
                Query(params),
                headers.clone(),
            )
            .await;
            assert_eq!(res.status(), StatusCode::OK);
            let bytes = axum::body::to_bytes(res.into_body(), 8192).await.unwrap();
            let body: Value = serde_json::from_slice(&bytes).unwrap();
            assert_eq!(body["count"], 1, "{id}");
            assert_eq!(body["data"].as_array().unwrap().len(), 1, "{id}");
            assert_eq!(body["data"][0]["id"], json!(blue), "{id}");
        }
    }

    #[tokio::test]
    async fn delete_session_removes_only_its_recordings_and_saved_visits() {
        let Some((state, headers, site, blue)) = session_fixture().await else {
            return;
        };
        let pool = state.db.as_ref().unwrap();
        // Blue owns event visit 1 and replay-only visit 3; red owns 2 and 4. Visit 5 is orphaned.
        sqlx::raw_sql(
            r#"CREATE TEMP TABLE event_data (website_id uuid, website_event_id uuid);
            CREATE TEMP TABLE session_data (website_id uuid, session_id uuid);
            CREATE TEMP TABLE session_link (LIKE session_data);
            CREATE TEMP TABLE revenue (LIKE session_data);
            CREATE TEMP TABLE session_replay AS
                SELECT website_id, session_id, visit_id + 2 AS visit_id FROM website_event
                UNION ALL SELECT website_id, gen_random_uuid(), 5 FROM website;
            CREATE TEMP TABLE heatmap_event AS SELECT * FROM session_replay;
            CREATE TEMP TABLE session_replay_saved AS
                SELECT website_id, visit_id FROM website_event
                UNION ALL SELECT website_id, visit_id FROM session_replay
                UNION ALL SELECT gen_random_uuid(), 3;"#,
        )
        .execute(pool)
        .await
        .unwrap();
        let missing =
            sqlx::query_scalar("SELECT session_id FROM session_replay WHERE visit_id = 5")
                .fetch_one(pool)
                .await
                .unwrap();
        for (id, status) in [
            (missing, StatusCode::NOT_FOUND),
            (blue, StatusCode::OK),
            (blue, StatusCode::NOT_FOUND),
        ] {
            let res = delete_session(State(state.clone()), Path((site, id)), headers.clone()).await;
            assert_eq!(res.status(), status);
        }
        let remaining: (Vec<i32>, Vec<i32>, Vec<i32>, Vec<i32>) = sqlx::query_as(
            "SELECT ARRAY(SELECT visit_id FROM session_replay_saved WHERE website_id = $1 ORDER BY 1),
                    ARRAY(SELECT visit_id FROM session_replay_saved WHERE website_id != $1),
                    ARRAY(SELECT visit_id FROM session_replay ORDER BY 1),
                    ARRAY(SELECT visit_id FROM heatmap_event ORDER BY 1)",
        )
        .bind(site)
        .fetch_one(pool)
        .await
        .unwrap();
        assert_eq!(remaining, (vec![2, 4, 5], vec![3], vec![4, 5], vec![4, 5]));
    }

    #[tokio::test]
    async fn string_picker_counts_raw_and_synthetic_platforms_in_the_property_window() {
        let Some((state, headers, site, _)) = session_fixture().await else {
            return;
        };
        let pool = state.db.as_ref().unwrap();
        sqlx::raw_sql(
            r#"CREATE TEMP TABLE browser_pageview AS SELECT event_id FROM website_event WHERE visit_id = 1;
            CREATE TEMP TABLE event_data AS
                SELECT website_id, event_id AS website_event_id, created_at + age AS created_at,
                       'platform'::varchar AS data_key, kind AS data_type, value::varchar AS string_value,
                       NULL::numeric AS number_value, NULL::timestamptz AS date_value
                FROM website_event CROSS JOIN (VALUES
                    (1, 'web', interval '0'), (1, 'iOS', interval '0'),
                    (1, 'old', interval '-2 days'), (3, 'true', interval '0')
                ) p(kind, value, age) WHERE visit_id = 2;"#,
        )
        .execute(pool)
        .await
        .unwrap();
        sqlx::raw_sql(include_str!(
            "../../prisma/migrations/35_event_filter_data/migration.sql"
        ))
        .execute(pool)
        .await
        .unwrap();
        let params = HashMap::from([
            ("startAt".into(), "2025-12-31T00:00:00Z".into()),
            ("endAt".into(), "2026-01-02T00:00:00Z".into()),
            ("propertyName".into(), "platform".into()),
            ("dataType".into(), "1".into()),
        ]);
        let res = event_data_values(State(state), Path(site), Query(params), headers).await;
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), 8192).await.unwrap();
        assert_eq!(
            serde_json::from_slice::<Value>(&bytes).unwrap(),
            json!([{"value": "web", "total": 2}, {"value": "iOS", "total": 1}])
        );
    }

    #[tokio::test]
    async fn event_stats_keep_each_period_and_its_properties_in_scope() {
        let Ok(url) = std::env::var("MAAP_PROPERTIES_TEST_DATABASE_URL") else {
            return;
        };
        let pool = PgPool::connect(&url).await.unwrap();
        let mut db = pool.begin().await.unwrap();
        sqlx::raw_sql(
            r#"CREATE TEMP TABLE website_event (
                event_id int, created_at timestamptz, session_id int, visit_id int,
                event_name text, event_type int, tag text, website_id uuid DEFAULT '00000000-0000-0000-0000-000000000000'
            );
            INSERT INTO website_event (event_id, created_at, session_id, visit_id, event_name, event_type, tag) VALUES
                (1, '2026-01-01 00:00Z', 1, 1, 'Open', 2, NULL),
                (2, '2026-01-01 01:00Z', 1, 1, 'Open', 2, NULL),
                (3, '2026-01-01 02:00Z', 1, 2, 'Buy', 2, NULL),
                (4, '2026-01-01 23:59:59.999Z', 2, 3, NULL, 2, NULL),
                (5, '2026-01-01 03:00Z', 3, 4, 'Open', 1, NULL),
                (6, '2026-01-01 04:00Z', 4, 5, 'Open', 2, 'test'),
                (7, '2025-12-31 23:59:59.999Z', 1, 1, 'Buy', 2, NULL),
                (8, '2025-01-01 12:00Z', 1, 1, 'Open', 2, NULL),
                (9, '2025-06-01 12:00Z', 1, 1, 'Open', 2, NULL),
                (10, '2026-01-01 05:00Z', 5, 6, 'Open', 2, NULL);
            CREATE TEMP TABLE event_data AS
                SELECT website_id, event_id AS website_event_id,
                    CASE WHEN event_id IN (8,10) THEN '2025-12-31 12:00Z'::timestamptz ELSE created_at END AS created_at,
                    'plan'::text AS data_key, 1 AS data_type, 'pro'::text AS string_value
                FROM website_event;
            CREATE TEMP VIEW event_filter_data AS SELECT * FROM event_data;"#,
        )
        .execute(&mut *db)
        .await
        .unwrap();
        let start = "2026-01-01T00:00:00Z".parse::<DateTime<Utc>>().unwrap();
        let end = start + Duration::days(1) - Duration::milliseconds(1);
        let prev = analytics_compare_range(start, end, "prev", end).unwrap();
        let yoy = analytics_compare_range(start, end, "yoy", end).unwrap();
        let mut params = HashMap::from([("epf0".into(), "1.eq.plan.pro".into())]);
        let (release, audience) = resolve_scope(&pool, Uuid::nil(), &mut params)
            .await
            .unwrap();
        let ids = filtered_events_by_name(
            Uuid::nil(),
            start,
            end,
            &release,
            &audience,
            Some("Open".into()),
        )
        .push("SELECT event_id FROM filtered_events ORDER BY event_id")
        .build_query_scalar::<i32>()
        .fetch_all(&mut *db)
        .await
        .unwrap();
        // Property discovery also includes named pageviews.
        assert_eq!(ids, [1, 2, 5]);
        for (test, comparison, current, prior) in [
            (false, prev, [4, 2, 3, 2], [1, 1, 1, 1]),
            (false, yoy, [4, 2, 3, 2], [0, 0, 0, 0]),
            (false, (prev.0, start), [4, 2, 3, 2], [2, 1, 1, 2]),
            (true, prev, [1, 1, 1, 1], [0, 0, 0, 0]),
        ] {
            params.insert("testMode".into(), test.to_string());
            let filters = AnalyticsFilterSet::from_params(&params).unwrap();
            let rows = event_stat_query(Uuid::nil(), (start, end), comparison, &filters, &audience)
                .build()
                .fetch_all(&mut *db)
                .await
                .unwrap();
            let expected = [current, prior].map(|[events, visitors, visits, unique]| {
                json!({"events": events, "visitors": visitors, "visits": visits, "uniqueEvents": unique})
            });
            assert_eq!(
                rows.iter().map(event_stat_values).collect::<Vec<_>>(),
                expected
            );
        }
    }

    #[test]
    fn expanded_session_dimensions_include_custom_events_but_not_pageviews() {
        assert_eq!(
            expanded_event_filter("country", false),
            (
                "e.event_type != 5",
                "count(*) FILTER (WHERE e.event_type NOT IN (2, 5))"
            )
        );
        assert_eq!(
            expanded_event_filter("browser", false),
            ("e.event_type NOT IN (2, 5)", "count(*)")
        );
    }

    #[test]
    fn grouped_event_series_joins_properties_and_weekly_includes_custom_events() {
        let (filters, audience) = test_scope();
        let start = DateTime::<Utc>::from_timestamp_millis(1_000).unwrap();
        let end = DateTime::<Utc>::from_timestamp_millis(2_000).unwrap();
        let grouped = event_series_query(
            Uuid::nil(),
            start,
            end,
            &filters,
            &audience,
            "hour",
            "UTC",
            25,
            Some("plan"),
        )
        .unwrap();
        assert!(grouped.sql().contains("JOIN event_data d"));
        assert!(grouped.sql().contains("d.data_key ="));
        assert!(grouped.sql().contains("AND e.event_type = 2"));
        assert!(grouped.sql().contains("ORDER BY count(*) DESC"));
        assert!(grouped.sql().contains("LIMIT"));

        let ungrouped = event_series_query(
            Uuid::nil(),
            start,
            end,
            &filters,
            &audience,
            "hour",
            "UTC",
            25,
            None,
        )
        .unwrap();
        assert!(ungrouped.sql().contains("SELECT event_name AS x"));
        assert_eq!(ungrouped.sql().matches("FROM website_event").count(), 1);
        assert!(!ungrouped.sql().contains("JOIN event_data d"));

        let weekly = session_weekly_query(Uuid::nil(), start, end, &filters, &audience, "UTC");
        assert!(weekly.sql().contains("WHERE e.event_type != 5"));
        assert!(!weekly.sql().contains("e.event_type NOT IN (2, 5)"));
    }
}
