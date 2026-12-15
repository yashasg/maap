use crate::{
    access::{website_pool, Access},
    check_bearer_auth, error_response, json_response, status_response, AppState,
};
use axum::{
    extract::{rejection::JsonRejection, Path, State},
    http::{HeaderMap, StatusCode},
    response::Response,
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::Row;
use std::collections::BTreeSet;
use url::Url;
use uuid::Uuid;

pub(crate) fn normalize_browser_origin(value: &str) -> Option<String> {
    // Reject raw paths and credentials before the URL parser can discard them.
    let input = value.trim();
    let (scheme, rest) = input.split_once("://")?;
    if !scheme.eq_ignore_ascii_case("http") && !scheme.eq_ignore_ascii_case("https") {
        return None;
    }
    let authority = rest.strip_suffix('/').unwrap_or(rest);
    if authority.is_empty()
        || authority.ends_with(':')
        || authority.contains(['/', '?', '#', '@', '\\', '*', '%'])
        || authority
            .chars()
            .any(|c| c.is_whitespace() || c.is_control())
    {
        return None;
    }
    let url = Url::parse(input).ok()?;
    if let Some(host) = url.domain() {
        let domain = host.strip_suffix('.').unwrap_or(host);
        if domain.len() > 253
            || domain.split('.').any(|label| {
                label.is_empty()
                    || label.len() > 63
                    || label.starts_with('-')
                    || label.ends_with('-')
                    || !label
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || c == b'-')
            })
        {
            return None;
        }
    }
    Some(url.origin().ascii_serialization())
}

const SELECT_SQL: &str = r#"
    SELECT overview_layout, color_scheme, revenue_display_mode
    FROM app_settings
    WHERE website_id = $1
      AND EXISTS (
          SELECT 1
          FROM website
          WHERE website_id = $1 AND deleted_at IS NULL
      )
"#;

const UPSERT_SQL: &str = r#"
    WITH live_website AS (
        SELECT website_id
        FROM website
        WHERE website_id = $1 AND deleted_at IS NULL
        FOR UPDATE
    )
    INSERT INTO app_settings
        (website_id, overview_layout, color_scheme, revenue_display_mode, created_at, updated_at)
    SELECT website_id, $2, $3, $4, now(), now()
    FROM live_website
    ON CONFLICT (website_id) DO UPDATE SET
        overview_layout = EXCLUDED.overview_layout,
        color_scheme = EXCLUDED.color_scheme,
        revenue_display_mode = EXCLUDED.revenue_display_mode,
        updated_at = now()
    RETURNING overview_layout, color_scheme, revenue_display_mode
"#;

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum OverviewLayout {
    Application,
    Website,
}

impl OverviewLayout {
    fn parse(value: &str) -> Option<Self> {
        match value {
            "application" => Some(Self::Application),
            "website" => Some(Self::Website),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::Application => "application",
            Self::Website => "website",
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
enum ColorScheme {
    Default,
    Vibrant,
    HighContrast,
    Emo,
}

impl ColorScheme {
    fn parse(value: &str) -> Option<Self> {
        match value {
            "default" => Some(Self::Default),
            "vibrant" => Some(Self::Vibrant),
            "high-contrast" => Some(Self::HighContrast),
            "emo" => Some(Self::Emo),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::Default => "default",
            Self::Vibrant => "vibrant",
            Self::HighContrast => "high-contrast",
            Self::Emo => "emo",
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum RevenueDisplayMode {
    None,
    Revenuecat,
}

impl RevenueDisplayMode {
    fn parse(value: &str) -> Option<Self> {
        match value {
            "none" => Some(Self::None),
            "revenuecat" => Some(Self::Revenuecat),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Revenuecat => "revenuecat",
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct AppSettingsInput {
    overview_layout: OverviewLayout,
    color_scheme: ColorScheme,
    revenue_display_mode: RevenueDisplayMode,
}

impl Default for AppSettingsInput {
    fn default() -> Self {
        Self {
            overview_layout: OverviewLayout::Application,
            color_scheme: ColorScheme::Default,
            revenue_display_mode: RevenueDisplayMode::None,
        }
    }
}

impl AppSettingsInput {
    fn from_row(row: &sqlx::postgres::PgRow) -> Option<Self> {
        let overview_layout = row.get::<String, _>("overview_layout");
        let color_scheme = row.get::<String, _>("color_scheme");
        let revenue_display_mode = row.get::<String, _>("revenue_display_mode");

        Some(Self {
            overview_layout: OverviewLayout::parse(&overview_layout)?,
            color_scheme: ColorScheme::parse(&color_scheme)?,
            revenue_display_mode: RevenueDisplayMode::parse(&revenue_display_mode)?,
        })
    }
}

pub(super) fn register_routes(router: Router<AppState>) -> Router<AppState> {
    router
        .route(
            "/api/websites/{website_id}/app-settings",
            get(get_app_settings).post(update_app_settings),
        )
        .route(
            "/api/websites/{website_id}/browser-origins",
            get(get_browser_origins).post(update_browser_origins),
        )
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct BrowserOrigins {
    origins: Vec<String>,
}

async fn get_browser_origins(
    State(state): State<AppState>,
    Path(website_id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    browser_origins(state, parse_uuid(&website_id)?, headers, None).await
}

async fn update_browser_origins(
    State(state): State<AppState>,
    Path(website_id): Path<String>,
    headers: HeaderMap,
    body: Result<Json<BrowserOrigins>, JsonRejection>,
) -> Result<Response, Response> {
    let Json(input) = body.map_err(|_| status_response(StatusCode::BAD_REQUEST))?;
    let mut origins = BTreeSet::new();
    for value in input.origins {
        let origin = normalize_browser_origin(&value)
            .ok_or_else(|| status_response(StatusCode::BAD_REQUEST))?;
        if !origins.insert(origin) {
            return Err(status_response(StatusCode::BAD_REQUEST));
        }
    }
    browser_origins(
        state,
        parse_uuid(&website_id)?,
        headers,
        Some(origins.into_iter().collect()),
    )
    .await
}

async fn browser_origins(
    state: AppState,
    website_id: Uuid,
    headers: HeaderMap,
    replacement: Option<Vec<String>>,
) -> Result<Response, Response> {
    let pool = website_pool(&state, &headers, website_id, Access::Write).await?;
    let (user_id, _) = check_bearer_auth(&pool, &headers, "/api/websites")
        .await
        .ok_or_else(|| status_response(StatusCode::UNAUTHORIZED))?;
    let db_error = |_: sqlx::Error| {
        error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Unable to access browser origins",
        )
    };
    let mut tx = pool.begin().await.map_err(db_error)?;
    // Lock the property even for an empty list so concurrent replacements cannot merge.
    sqlx::query(
        r#"SELECT w.website_id FROM website w
           WHERE w.website_id = $1 AND w.deleted_at IS NULL
             AND ((w.team_id IS NULL AND w.user_id = $2) OR EXISTS (
               SELECT 1 FROM team t JOIN team_user tu ON tu.team_id = t.team_id
               WHERE t.team_id = w.team_id AND t.deleted_at IS NULL
                 AND tu.user_id = $2 AND tu.role = 'team-owner'
             ))
           FOR UPDATE"#,
    )
    .bind(website_id)
    .bind(user_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?
    .ok_or_else(|| status_response(StatusCode::FORBIDDEN))?;

    if let Some(origins) = replacement {
        sqlx::query("DELETE FROM website_browser_origin WHERE website_id = $1")
            .bind(website_id)
            .execute(&mut *tx)
            .await
            .map_err(db_error)?;
        sqlx::query(
            "INSERT INTO website_browser_origin (website_id, origin) SELECT $1, unnest($2::text[])",
        )
        .bind(website_id)
        .bind(origins)
        .execute(&mut *tx)
        .await
        .map_err(db_error)?;
    }
    let origins = sqlx::query_scalar::<_, String>(
        "SELECT origin FROM website_browser_origin WHERE website_id = $1 ORDER BY origin",
    )
    .bind(website_id)
    .fetch_all(&mut *tx)
    .await
    .map_err(db_error)?;
    tx.commit().await.map_err(db_error)?;
    Ok(json_response(json!({ "origins": origins })))
}

fn parse_uuid(value: &str) -> Result<Uuid, Response> {
    Uuid::parse_str(value)
        .map_err(|_| error_response(StatusCode::BAD_REQUEST, "Invalid resource ID"))
}

fn response_json(website_id: Uuid, settings: AppSettingsInput, can_write: bool) -> Response {
    json_response(json!({
        "websiteId": website_id,
        "overviewLayout": settings.overview_layout,
        "colorScheme": settings.color_scheme,
        "revenueDisplayMode": settings.revenue_display_mode,
        "canWrite": can_write,
    }))
}

async fn get_app_settings(
    State(state): State<AppState>,
    Path(website_id): Path<String>,
    headers: HeaderMap,
) -> Response {
    let website_id = match parse_uuid(&website_id) {
        Ok(value) => value,
        Err(response) => return response,
    };
    let pool = match website_pool(&state, &headers, website_id, Access::Read).await {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let can_write = website_pool(&state, &headers, website_id, Access::Write)
        .await
        .is_ok();
    let settings = match sqlx::query(SELECT_SQL)
        .bind(website_id)
        .fetch_optional(&pool)
        .await
    {
        Ok(Some(row)) => match AppSettingsInput::from_row(&row) {
            Some(value) => value,
            None => {
                return error_response(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Invalid app settings data",
                )
            }
        },
        Ok(None) => AppSettingsInput::default(),
        Err(_) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Unable to load app settings",
            )
        }
    };

    response_json(website_id, settings, can_write)
}

async fn update_app_settings(
    State(state): State<AppState>,
    Path(website_id): Path<String>,
    headers: HeaderMap,
    Json(input): Json<AppSettingsInput>,
) -> Response {
    let website_id = match parse_uuid(&website_id) {
        Ok(value) => value,
        Err(response) => return response,
    };
    let pool = match website_pool(&state, &headers, website_id, Access::Write).await {
        Ok(pool) => pool,
        Err(response) => return response,
    };
    let row = match sqlx::query(UPSERT_SQL)
        .bind(website_id)
        .bind(input.overview_layout.as_str())
        .bind(input.color_scheme.as_str())
        .bind(input.revenue_display_mode.as_str())
        .fetch_optional(&pool)
        .await
    {
        Ok(Some(row)) => row,
        Ok(None) => {
            return error_response(StatusCode::UNAUTHORIZED, "Unauthorized");
        }
        Err(_) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Unable to save app settings",
            )
        }
    };
    let Some(settings) = AppSettingsInput::from_row(&row) else {
        return error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Invalid app settings data",
        );
    };

    response_json(website_id, settings, true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_only_exact_browser_origins() {
        for (input, expected) in [
            (" HTTPS://Chaal.Example:443/ ", "https://chaal.example"),
            ("http://example.com:80", "http://example.com"),
            ("https://example.com:8443", "https://example.com:8443"),
            ("http://[::1]:3000/", "http://[::1]:3000"),
            ("https://bücher.de", "https://xn--bcher-kva.de"),
        ] {
            assert_eq!(normalize_browser_origin(input).as_deref(), Some(expected));
        }
        for input in [
            "null",
            "*",
            "example.com",
            "ftp://example.com",
            "https:///example.com",
            "https://*.example.com",
            "https://%2a.example.com",
            "https://example.com/path/..",
            "https://example.com?",
            "https://example.com/#",
            "https://user:pass@example.com",
            "https://@example.com",
            "https://example.com:",
            "https://example.com:65536",
            "https://example..com",
            "https://bad\\host",
            "https://ex\nample.com",
        ] {
            assert!(normalize_browser_origin(input).is_none(), "{input}");
        }
    }

    #[test]
    fn accepts_only_the_documented_finite_options() {
        let valid = serde_json::from_value::<AppSettingsInput>(json!({
            "overviewLayout": "website",
            "colorScheme": "high-contrast",
            "revenueDisplayMode": "revenuecat"
        }));
        assert!(valid.is_ok());

        for invalid in [
            json!({
                "overviewLayout": "dashboard",
                "colorScheme": "default",
                "revenueDisplayMode": "none"
            }),
            json!({
                "overviewLayout": "application",
                "colorScheme": "custom",
                "revenueDisplayMode": "none"
            }),
            json!({
                "overviewLayout": "application",
                "colorScheme": "default",
                "revenueDisplayMode": "stripe"
            }),
        ] {
            assert!(serde_json::from_value::<AppSettingsInput>(invalid).is_err());
        }
    }

    #[test]
    fn queries_are_scoped_to_one_app_record() {
        assert!(SELECT_SQL.contains("WHERE website_id = $1"));
        assert!(SELECT_SQL.contains("deleted_at IS NULL"));
        assert!(UPSERT_SQL.contains("FROM live_website"));
        assert!(UPSERT_SQL.contains("FOR UPDATE"));
        assert!(UPSERT_SQL.contains("ON CONFLICT (website_id) DO UPDATE"));
        assert!(UPSERT_SQL.contains("RETURNING overview_layout"));
    }
}
