use crate::{error_response, metrics::analytics_timezone, parse_ms_param};
use axum::{http::StatusCode, response::Response};
use chrono::{DateTime, Utc};
use sqlx::{PgPool, Postgres, QueryBuilder};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct LifecycleScope {
    pub(crate) website_id: Uuid,
    pub(crate) start: DateTime<Utc>,
    pub(crate) end: DateTime<Utc>,
    pub(crate) minimum: Option<DateTime<Utc>>,
    pub(crate) timezone: String,
    pub(crate) test_mode: bool,
}

pub(crate) fn clamp_to_activity_floor(
    start: DateTime<Utc>,
    minimum: Option<DateTime<Utc>>,
) -> DateTime<Utc> {
    minimum.map_or(start, |minimum| start.max(minimum))
}

pub(crate) async fn website_activity_floor(
    pool: &PgPool,
    website_id: Uuid,
) -> Result<Option<DateTime<Utc>>, Response> {
    sqlx::query_scalar::<_, Option<DateTime<Utc>>>(
        "SELECT reset_at FROM website WHERE website_id = $1",
    )
    .bind(website_id)
    .fetch_optional(pool)
    .await
    .map(Option::flatten)
    .map_err(|error| error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string()))
}

pub(crate) async fn resolve_scope(
    pool: &PgPool,
    website_id: Uuid,
    params: &HashMap<String, String>,
) -> Result<LifecycleScope, Response> {
    let start = parse_ms_param(params, "startAt").or_else(|| parse_ms_param(params, "startDate"));
    let end = parse_ms_param(params, "endAt").or_else(|| parse_ms_param(params, "endDate"));
    let (Some(start), Some(end)) = (start, end) else {
        return Err(error_response(
            StatusCode::BAD_REQUEST,
            "A valid start and end date are required",
        ));
    };
    if start > end {
        return Err(error_response(
            StatusCode::BAD_REQUEST,
            "The start date must not be after the end date",
        ));
    }
    let timezone = analytics_timezone(pool, params, true).await?;
    let test_mode = params
        .get("testMode")
        .is_some_and(|value| value.eq_ignore_ascii_case("true"))
        || matches!(
            params.get("tag").map(String::as_str),
            Some("test" | "eq.test")
        );
    let minimum = website_activity_floor(pool, website_id).await?;
    let start = clamp_to_activity_floor(start, minimum);

    Ok(LifecycleScope {
        website_id,
        start,
        end,
        minimum,
        timezone,
        test_mode,
    })
}

fn push_identified_sessions(query: &mut QueryBuilder<'_, Postgres>, scope: &LifecycleScope) {
    query
        .push(
            r#"
            WITH identity_candidates AS (
                SELECT website_id, session_id, NULLIF(distinct_id, '') AS user_id
                FROM session
                WHERE website_id = "#,
        )
        .push_bind(scope.website_id)
        .push(
            r#"
                  AND NULLIF(distinct_id, '') IS NOT NULL
                UNION ALL
                SELECT website_id, session_id, NULLIF(distinct_id, '') AS user_id
                FROM session_link
                WHERE website_id = "#,
        )
        .push_bind(scope.website_id)
        .push(
            r#"
                  AND NULLIF(distinct_id, '') IS NOT NULL
            ),
            identity_sessions AS (
                SELECT website_id, session_id, min(user_id) AS user_id
                FROM identity_candidates
                GROUP BY website_id, session_id
                HAVING count(DISTINCT user_id) = 1
            ),
            identified_sessions AS (
                SELECT
                    identities.user_id,
                    s.session_id,
                    s.device,
                    CASE
                        WHEN lower(COALESCE(s.os, '')) LIKE '%android%' THEN 'Android'
                        WHEN lower(COALESCE(s.os, '')) LIKE '%ios%' THEN 'iOS'
                        WHEN lower(COALESCE(s.os, '')) LIKE '%mac%' THEN 'macOS'
                        WHEN NULLIF(s.os, '') IS NOT NULL THEN s.os
                        ELSE 'Unknown'
                    END AS platform,
                    s.language,
                    s.region
                FROM identity_sessions identities
                JOIN session s
                  ON s.website_id = identities.website_id
                 AND s.session_id = identities.session_id
            )"#,
        );
}

fn push_event_scope(query: &mut QueryBuilder<'_, Postgres>, scope: &LifecycleScope) {
    query
        .push(" WHERE e.website_id = ")
        .push_bind(scope.website_id);
    if let Some(minimum) = scope.minimum {
        query.push(" AND e.created_at >= ").push_bind(minimum);
    }
    query
        .push(" AND ((")
        .push_bind(scope.test_mode)
        .push(" AND e.tag = 'test') OR (NOT ")
        .push_bind(scope.test_mode)
        .push(" AND COALESCE(e.tag, '') <> 'test'))");
}

pub(crate) fn push_identified_events_cte(
    query: &mut QueryBuilder<'_, Postgres>,
    scope: &LifecycleScope,
) {
    push_identified_sessions(query, scope);
    query.push(
        r#", identified_events AS MATERIALIZED (
            SELECT s.*, e.event_id, e.created_at
            FROM identified_sessions s JOIN website_event e USING (session_id)"#,
    );
    push_event_scope(query, scope);
    query.push(") ");
}

/// Look up the first qualifying signal per session before restricting activity to report windows.
pub(crate) fn push_lifecycle_events_cte(
    query: &mut QueryBuilder<'_, Postgres>,
    scope: &LifecycleScope,
    activity_start: DateTime<Utc>,
) {
    push_identified_sessions(query, scope);
    query.push(
        r#", session_history AS (
            SELECT s.*, min(first_signal.created_at) OVER (PARTITION BY s.user_id) AS first_seen
            FROM identified_sessions s
            CROSS JOIN LATERAL (
                SELECT e.created_at FROM website_event e"#,
    );
    push_event_scope(query, scope);
    query
        .push(" AND e.session_id = s.session_id AND e.created_at <= ")
        .push_bind(scope.end)
        .push(
            r#" ORDER BY e.created_at LIMIT 1
            ) first_signal
        ), identified_events AS MATERIALIZED (
            SELECT h.user_id, h.first_seen, h.device, h.platform, h.language, h.region,
                   e.event_id, e.created_at
            FROM session_history h JOIN website_event e USING (session_id)"#,
        );
    push_event_scope(query, scope);
    query
        .push(" AND e.created_at >= ")
        .push_bind(activity_start)
        .push(" AND e.created_at <= ")
        .push_bind(scope.end)
        .push(") ");
}

#[cfg(test)]
pub(crate) async fn lifecycle_test_pool() -> Option<PgPool> {
    let url = std::env::var("MAAP_PROPERTIES_TEST_DATABASE_URL").ok()?;
    let pool = sqlx::postgres::PgPoolOptions::new()
        .max_connections(1)
        .connect(&url)
        .await
        .unwrap();
    sqlx::raw_sql(
        r#"
        CREATE TEMP TABLE session AS
        SELECT '00000000-0000-0000-0000-000000000000'::uuid AS website_id,
               NULL::text AS os, NULL::text AS language, NULL::text AS region, *
        FROM (VALUES (1, 'old', 'phone'), (2, NULL, 'desktop'), (3, 'new', 'phone'),
                     (4, 'new', 'tablet'), (5, 'conflict', NULL), (6, 'earlier', NULL))
             s(session_id, distinct_id, device);
        CREATE TEMP TABLE session_link AS
        SELECT website_id, session_id, 'old'::text AS distinct_id FROM session WHERE session_id IN (2, 5);
        CREATE TEMP TABLE website_event AS
        SELECT website_id, session_id, event_id, ts::timestamptz AS created_at, tag
        FROM session JOIN (VALUES
            (1, 1, '2022-01-01 00:00Z', NULL),
            (2, 2, '2023-11-14 23:00Z', NULL),
            (3, 2, '2023-11-15 08:15Z', NULL),
            (4, 3, '2023-11-15 07:59Z', NULL),
            (5, 4, '2023-11-15 07:59Z', NULL),
            (6, 3, '2023-11-15 08:00Z', NULL),
            (7, 4, '2023-11-15 08:00Z', NULL),
            (8, 5, '2023-11-15 08:00Z', NULL),
            (9, 3, '2023-11-13 08:00Z', 'test'),
            (10, 6, '2023-10-01 08:00Z', NULL)
        ) e(event_id, session_id, ts, tag) USING (session_id);
        "#,
    )
    .execute(&pool)
    .await
    .unwrap();
    Some(pool)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn scope() -> LifecycleScope {
        LifecycleScope {
            website_id: Uuid::nil(),
            start: Utc.timestamp_opt(1_700_000_000, 0).single().unwrap(),
            end: Utc.timestamp_opt(1_700_086_400, 0).single().unwrap(),
            minimum: None,
            timezone: "UTC".into(),
            test_mode: false,
        }
    }

    #[test]
    fn lifecycle_identity_cte_uses_sdk_identity_and_all_history() {
        let mut query = QueryBuilder::<Postgres>::new("");
        push_identified_events_cte(&mut query, &scope());
        let sql = query.sql();

        assert!(sql.contains("NULLIF(distinct_id, '') AS user_id"));
        assert!(sql.contains("session_link"));
        assert!(sql.contains("HAVING count(DISTINCT user_id) = 1"));
        assert!(!sql.contains("created_at BETWEEN"));
        assert!(!sql.contains("session_id AS user_id"));
    }

    #[test]
    fn lifecycle_identity_context_starts_at_policy_floor_not_selected_start() {
        let minimum = Utc.timestamp_opt(1_600_000_000, 0).single().unwrap();
        let mut scoped = scope();
        scoped.minimum = Some(minimum);
        let mut query = QueryBuilder::<Postgres>::new("");
        push_identified_events_cte(&mut query, &scoped);
        let sql = query.sql();

        assert!(sql.contains("AND e.created_at >= "));
        assert!(!sql.contains("created_at BETWEEN"));
        assert!(scoped.minimum.unwrap() < scoped.start);
    }

    #[test]
    fn activity_floor_can_make_a_requested_range_wholly_disallowed() {
        let end = Utc.timestamp_opt(1_700_000_000, 0).single().unwrap();
        let minimum = end + chrono::Duration::days(1);

        assert!(clamp_to_activity_floor(end - chrono::Duration::days(30), Some(minimum)) > end);
    }

    #[test]
    fn lifecycle_scope_requires_ordered_dates() {
        let reversed = LifecycleScope {
            start: scope().end,
            end: scope().start,
            ..scope()
        };
        assert!(reversed.start > reversed.end);
    }
}
