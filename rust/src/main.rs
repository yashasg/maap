use aes::Aes256;
use aes_gcm::{
    aead::{consts::U16, Aead, KeyInit},
    AesGcm, Nonce,
};
use axum::{
    body::{to_bytes, Body, HttpBody},
    extract::{MatchedPath, Path, Query, Request, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{any, get, post},
    Extension, Json, Router,
};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chrono::{DateTime, Datelike, TimeZone, Timelike, Utc};
use flate2::{write::GzEncoder, Compression};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use pbkdf2::pbkdf2_hmac;
use rand::{distributions::Alphanumeric, Rng, RngCore};
use regex::Regex;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha512};
use sqlx::{PgPool, Row};
use std::{
    collections::{HashMap, HashSet},
    env,
    io::Write,
    path::{Path as FsPath, PathBuf},
    str::FromStr,
    sync::{Arc, LazyLock, Mutex, OnceLock},
    time::{Instant, SystemTime, UNIX_EPOCH},
};
use tokio::sync::{RwLock, Semaphore};
use tokio_stream::{wrappers::ReceiverStream, StreamExt};
use url::Url;
use uuid::Uuid;

mod audience;
mod auth;
mod cohort;
mod collection;
mod mcp;
mod metrics;
mod recording;
mod reports;
mod teams;
mod trackables;
use auth::*;
use collection::*;
use metrics::*;

mod access;
mod acquisition_report;
mod activation_report;
mod analytics_api;
mod app_overview;
mod app_reports_accessibility;
mod app_reports_devices;
mod app_reports_versions;
mod app_settings;
mod boards;
mod dashboard_api;
mod error_reports;
mod event_types;
mod insights;
mod lifecycle;
mod notebooks;
mod properties;
mod property_predicate;
mod retention_report;
mod shares;
mod startup;
mod website_ops;
mod workspace_card_metrics;
mod workspace_folders;
mod workspace_poll;

type Aes256Gcm16 = AesGcm<Aes256, U16>;

const HISTORICAL_CUTOFF_MS: i64 = 5 * 60 * 1000;
const ICON_CACHE_TTL_SECS: u64 = 7 * 24 * 60 * 60;
const ICON_CACHE_CONTROL: &str = "public, max-age=86400, s-maxage=604800";
const GZIP_MIN_BYTES: usize = 1024;
const GZIP_MAX_BYTES: usize = 16 * 1024 * 1024;
const TRACKER_CACHE: &str = "public, max-age=86400, must-revalidate";
const DEFAULT_SLOW_REQUEST_MS: u64 = 200;
pub(crate) const SERVER_TIMING_HEADER: &str = "server-timing";

#[derive(Clone)]
pub struct AppState {
    pub db: Option<PgPool>,
    pub http: reqwest::Client,
    pub td_options: TdOptions,
    pub node_upstream: Option<(String, reqwest::Client)>,
    pub static_root: PathBuf,
    pub icon_cache: Arc<RwLock<HashMap<String, CachedIcon>>>,
}

#[derive(Clone)]
pub struct CachedIcon {
    pub bytes: Vec<u8>,
    pub content_type: String,
    pub expires_at: Instant,
}

#[derive(Clone, Default)]
pub struct TdOptions {
    pub hostname: Option<String>,
    pub test_website_id: Option<String>,
    pub allowed_keys: HashSet<String>,
    telemetry: Option<tokio::sync::mpsc::Sender<BatchSample>>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum SignalDisposition {
    Mapped(SendEnvelope),
    Rejected,
    Dropped,
}

pub fn sha512_hex(parts: &[&str]) -> String {
    let mut hasher = Sha512::new();
    for p in parts {
        hasher.update(p.as_bytes());
    }
    hex::encode(hasher.finalize())
}

pub fn app_secret() -> String {
    env::var("APP_SECRET")
        .ok()
        .filter(|s| !s.trim().is_empty() && s.trim() != "replace-me-with-a-random-string")
        .expect("Set APP_SECRET to a nonempty secret before starting Maap")
}

pub fn secret_hash() -> String {
    sha512_hex(&[&app_secret()])
}

pub fn deterministic_uuid(parts: &[&str]) -> Uuid {
    let sec = secret_hash();
    let mut all: Vec<&str> = parts.to_vec();
    all.push(&sec);
    let digest = sha512_hex(&all);
    Uuid::new_v5(&Uuid::NAMESPACE_DNS, digest.as_bytes())
}

pub fn to_js_utc_string(dt: DateTime<Utc>) -> String {
    dt.format("%a, %d %b %Y %H:%M:%S GMT").to_string()
}

pub fn start_of_hour_utc(dt: DateTime<Utc>) -> DateTime<Utc> {
    Utc.with_ymd_and_hms(dt.year(), dt.month(), dt.day(), dt.hour(), 0, 0)
        .single()
        .unwrap_or(dt)
}

pub fn start_of_month_utc(dt: DateTime<Utc>) -> DateTime<Utc> {
    Utc.with_ymd_and_hms(dt.year(), dt.month(), 1, 0, 0, 0)
        .single()
        .unwrap_or(dt)
}

// Mirrors the tracker's safeDecodeURI/safeDecodeURIComponent: a malformed URI stays intact.
fn decode_uri(value: &str, preserve_delimiters: bool) -> String {
    let bytes = value.as_bytes();
    if !bytes.contains(&b'%') {
        return value.to_owned();
    }
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] != b'%' {
            decoded.push(bytes[index]);
            index += 1;
            continue;
        }
        let Some(pair) = value
            .get(index + 1..index + 3)
            .filter(|s| s.bytes().all(|b| b.is_ascii_hexdigit()))
        else {
            return value.to_owned();
        };
        let byte = u8::from_str_radix(pair, 16).expect("two hex digits");
        if preserve_delimiters && b";,/?:@&=+$#".contains(&byte) {
            decoded.extend_from_slice(&bytes[index..index + 3]);
        } else {
            decoded.push(byte);
        }
        index += 3;
    }
    String::from_utf8(decoded).unwrap_or_else(|_| value.to_owned())
}

pub fn with_rust_header(mut res: Response) -> Response {
    res.headers_mut()
        .insert("x-maap-server", HeaderValue::from_static("rust"));
    res
}

pub fn json_response(value: Value) -> Response {
    with_rust_header(Json(value).into_response())
}

const CHUNK_BYTES: usize = 32 * 1024;
type JsonChunks = tokio::sync::mpsc::Sender<std::io::Result<Vec<u8>>>;

async fn stream_json<F>(produce: impl FnOnce(JsonChunks) -> F + Send + 'static) -> Response
where
    F: std::future::Future<Output = std::io::Result<()>> + Send,
{
    let (tx, mut rx) = tokio::sync::mpsc::channel(2);
    tokio::spawn(async move {
        tokio::select! {
            _ = tx.closed() => (),
            result = produce(tx.clone()) => if let Err(error) = result {
                let _ = tx.send_timeout(Err(error), std::time::Duration::from_secs(30)).await;
            }
        }
    });
    // Reject initial query failures before committing the status. A later error
    // aborts the body rather than closing a partial JSON document successfully.
    let first = match rx.recv().await {
        Some(Ok(bytes)) => bytes,
        Some(Err(error)) => {
            return error_response(StatusCode::INTERNAL_SERVER_ERROR, error.to_string())
        }
        None => return status_response(StatusCode::INTERNAL_SERVER_ERROR),
    };
    let body = if rx.is_closed() && rx.is_empty() {
        Body::from(first)
    } else {
        Body::from_stream(tokio_stream::once(Ok(first)).chain(ReceiverStream::new(rx)))
    };
    with_rust_header(([(header::CONTENT_TYPE, "application/json")], body).into_response())
}

async fn send_chunk(tx: &JsonChunks, chunk: Vec<u8>) -> std::io::Result<()> {
    tx.send_timeout(Ok(chunk), std::time::Duration::from_secs(30))
        .await
        .map_err(std::io::Error::other)
}

pub fn status_response(status: StatusCode) -> Response {
    if status.is_client_error() || status.is_server_error() {
        return error_response(
            status,
            status.canonical_reason().unwrap_or("Request failed"),
        );
    }
    with_rust_header(status.into_response())
}

pub fn error_response(status: StatusCode, message: impl Into<String>) -> Response {
    let message = message.into();
    let code = match status {
        StatusCode::BAD_REQUEST => "bad-request",
        StatusCode::UNAUTHORIZED => "unauthorized",
        StatusCode::FORBIDDEN => "forbidden",
        StatusCode::NOT_FOUND => "not-found",
        StatusCode::SERVICE_UNAVAILABLE => "service-unavailable",
        StatusCode::NOT_IMPLEMENTED => "not-implemented",
        _ => "server-error",
    };
    let message = if status == StatusCode::INTERNAL_SERVER_ERROR {
        eprintln!("API error: {message}");
        "Server error".to_owned()
    } else {
        message
    };
    with_rust_header(
        (
            status,
            Json(json!({
                "error": {
                    "message": message,
                    "code": code,
                    "status": status.as_u16()
                }
            })),
        )
            .into_response(),
    )
}

pub fn page_params(params: &HashMap<String, String>) -> (i64, i64, i64) {
    let page = params
        .get("page")
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(1)
        .max(1);
    let page_size = params
        .get("pageSize")
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(20)
        .clamp(1, 500);
    (page, page_size, (page - 1).saturating_mul(page_size))
}

async fn heartbeat(State(state): State<AppState>) -> Response {
    if let Some((upstream, client)) = &state.node_upstream {
        let url = format!("{upstream}/api/heartbeat");
        let Ok(res) = client.get(&url).send().await else {
            return with_rust_header(StatusCode::SERVICE_UNAVAILABLE.into_response());
        };
        if !res.status().is_success() {
            return with_rust_header(StatusCode::SERVICE_UNAVAILABLE.into_response());
        }
    }
    with_rust_header(Json(json!({ "ok": true })).into_response())
}

pub fn fallback_os_icon(store_url: &str) -> &'static str {
    static PLAY_RE: OnceLock<Regex> = OnceLock::new();
    static MAC_RE: OnceLock<Regex> = OnceLock::new();
    let play_re = PLAY_RE.get_or_init(|| Regex::new(r"(?i)play\.google\.com").unwrap());
    let mac_re = MAC_RE.get_or_init(|| Regex::new(r"(?i)(/mac/|mt=12)").unwrap());
    if play_re.is_match(store_url) {
        "/images/os/android-os.png"
    } else if mac_re.is_match(store_url) {
        "/images/os/mac-os.png"
    } else {
        "/images/os/ios.png"
    }
}

pub async fn resolve_app_icon_url(client: &reqwest::Client, store_url: &str) -> Option<String> {
    static APPLE_RE: OnceLock<Regex> = OnceLock::new();
    static PLAY_RE: OnceLock<Regex> = OnceLock::new();
    static OG_RE_1: OnceLock<Regex> = OnceLock::new();
    static OG_RE_2: OnceLock<Regex> = OnceLock::new();

    let apple_re = APPLE_RE.get_or_init(|| {
        Regex::new(r"(?i)^https?://(?:itunes|apps)\.apple\.com/(?:([a-z]{2})/)?[^?#]*?\bid(\d+)")
            .unwrap()
    });
    if let Some(caps) = apple_re.captures(store_url) {
        let country = caps
            .get(1)
            .map(|m| m.as_str().to_ascii_lowercase())
            .unwrap_or_else(|| "us".to_string());
        let id = caps.get(2)?.as_str();
        let lookup = format!("https://itunes.apple.com/lookup?id={id}&country={country}");
        let res = client.get(&lookup).send().await.ok()?;
        if !res.status().is_success() {
            return None;
        }
        let data: Value = res.json().await.ok()?;
        let item = data.get("results")?.as_array()?.first()?;
        return item
            .get("artworkUrl100")
            .or_else(|| item.get("artworkUrl512"))
            .or_else(|| item.get("artworkUrl60"))
            .and_then(|v| v.as_str())
            .map(str::to_string);
    }

    let play_re = PLAY_RE.get_or_init(|| {
        Regex::new(
            r"(?i)^https?://play\.google\.com/store/apps/details\?[^#]*\bid=([A-Za-z0-9._]+)",
        )
        .unwrap()
    });
    if let Some(caps) = play_re.captures(store_url) {
        let pkg = caps.get(1)?.as_str();
        let page = format!("https://play.google.com/store/apps/details?id={pkg}&hl=en_US&gl=US");
        let res = client.get(&page).send().await.ok()?;
        if !res.status().is_success() {
            return None;
        }
        let html = res.text().await.ok()?;
        let og1 = OG_RE_1.get_or_init(|| {
            Regex::new(r#"(?i)<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']"#)
                .unwrap()
        });
        let og2 = OG_RE_2.get_or_init(|| {
            Regex::new(r#"(?i)<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']"#)
                .unwrap()
        });
        return og1
            .captures(&html)
            .or_else(|| og2.captures(&html))
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string());
    }

    None
}

async fn handle_app_icon(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
    req: Request,
) -> Response {
    let store_url = params.get("url").map(String::as_str).unwrap_or("").trim();
    if store_url.is_empty() {
        return with_rust_header(StatusCode::BAD_REQUEST.into_response());
    }

    {
        let cache = state.icon_cache.read().await;
        if let Some(hit) = cache.get(store_url) {
            if hit.expires_at > Instant::now() {
                let mut res = Response::new(Body::from(hit.bytes.clone()));
                res.headers_mut().insert(
                    header::CONTENT_TYPE,
                    HeaderValue::from_str(&hit.content_type)
                        .unwrap_or_else(|_| HeaderValue::from_static("image/png")),
                );
                res.headers_mut().insert(
                    header::CACHE_CONTROL,
                    HeaderValue::from_static(ICON_CACHE_CONTROL),
                );
                return with_rust_header(res);
            }
        }
    }

    if let Some(icon_url) = resolve_app_icon_url(&state.http, store_url).await {
        if let Ok(upstream) = state.http.get(&icon_url).send().await {
            if upstream.status().is_success() {
                let content_type = upstream
                    .headers()
                    .get(header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("image/png")
                    .to_string();
                if let Ok(bytes) = upstream.bytes().await {
                    let vec = bytes.to_vec();
                    state.icon_cache.write().await.insert(
                        store_url.to_string(),
                        CachedIcon {
                            bytes: vec.clone(),
                            content_type: content_type.clone(),
                            expires_at: Instant::now()
                                + std::time::Duration::from_secs(ICON_CACHE_TTL_SECS),
                        },
                    );
                    let mut res = Response::new(Body::from(vec));
                    res.headers_mut().insert(
                        header::CONTENT_TYPE,
                        HeaderValue::from_str(&content_type)
                            .unwrap_or_else(|_| HeaderValue::from_static("image/png")),
                    );
                    res.headers_mut().insert(
                        header::CACHE_CONTROL,
                        HeaderValue::from_static(ICON_CACHE_CONTROL),
                    );
                    return with_rust_header(res);
                }
            }
        }
    }

    let fallback_path = fallback_os_icon(store_url);
    let host = req
        .headers()
        .get(header::HOST)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("127.0.0.1:3000");
    let scheme = req
        .headers()
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("http");
    let location = format!("{scheme}://{host}{fallback_path}");
    let mut res = Response::new(Body::empty());
    *res.status_mut() = StatusCode::FOUND;
    if let Ok(loc) = HeaderValue::from_str(&location) {
        res.headers_mut().insert(header::LOCATION, loc);
    }
    with_rust_header(res)
}

async fn handle_create_website(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    let Some(pool) = &state.db else {
        return with_rust_header(StatusCode::SERVICE_UNAVAILABLE.into_response());
    };
    let Some((user_id, role)) = check_bearer_auth(pool, &headers, "/api/websites").await else {
        return with_rust_header(StatusCode::UNAUTHORIZED.into_response());
    };
    if !matches!(role.as_str(), "admin" | "user") {
        return error_response(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Website {
        id: Option<Uuid>,
        name: String,
        domain: String,
        team_id: Option<Uuid>,
        share_id: Option<String>,
    }
    let Ok(input) = serde_json::from_value::<Website>(body) else {
        return error_response(StatusCode::BAD_REQUEST, "Invalid website");
    };
    let (name, domain) = (input.name.trim(), input.domain.trim());
    static DOMAIN: OnceLock<Regex> = OnceLock::new();
    let domain_pattern = DOMAIN.get_or_init(|| Regex::new(r"(?i)^(localhost(:[1-9][0-9]{0,4})?|([a-z0-9_-]{1,63}\.)+[a-z0-9_-]{2,63}|(https?://)?((apps|itunes)\.apple\.com/([a-z]{2}/)?(mac-)?app/([^/\s?#]+/)?id[0-9]+([/?#]\S*)?|play\.google\.com/store/apps/details\?([^#\s]*&)?id=[a-z0-9._]+([&#]\S*)?))$").unwrap());
    if name.is_empty()
        || name.chars().count() > 100
        || domain.chars().count() > 500
        || !domain_pattern.is_match(domain)
        || input
            .share_id
            .as_deref()
            .is_some_and(|s| s.chars().count() > 50)
    {
        return error_response(StatusCode::BAD_REQUEST, "Invalid website");
    }
    let team_id = input.team_id;
    if let Some(team) = team_id {
        let allowed = sqlx::query_scalar::<_, bool>(
            "SELECT EXISTS(SELECT 1 FROM team t WHERE t.team_id=$1 AND t.deleted_at IS NULL AND
             ($3 OR EXISTS(SELECT 1 FROM team_user u WHERE u.team_id=t.team_id AND u.user_id=$2
             AND u.role IN ('team-owner','team-manager','team-member'))))",
        )
        .bind(team)
        .bind(user_id)
        .bind(role == "admin")
        .fetch_one(pool)
        .await;
        match allowed {
            Ok(true) => (),
            Ok(false) => return error_response(StatusCode::UNAUTHORIZED, "Unauthorized"),
            Err(_) => {
                return error_response(StatusCode::INTERNAL_SERVER_ERROR, "Unable to verify team")
            }
        }
    }
    let id = input.id.unwrap_or_else(Uuid::new_v4);
    let owner = team_id.is_none().then_some(user_id);
    let now = Utc::now();
    let mut tx = match pool.begin().await {
        Ok(tx) => tx,
        Err(_) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Unable to create website",
            )
        }
    };
    let inserted = sqlx::query(r#"INSERT INTO website (website_id,name,domain,user_id,team_id,created_by,created_at,updated_at)
        SELECT $1,$2,$3,$4,$5,$6,$7,$7 WHERE NOT EXISTS(
        SELECT 1 FROM link WHERE link_id=$1 UNION ALL SELECT 1 FROM pixel WHERE pixel_id=$1
        UNION ALL SELECT 1 FROM board WHERE board_id=$1 UNION ALL SELECT 1 FROM "user" WHERE user_id=$1)
        ON CONFLICT (website_id) DO NOTHING"#)
        .bind(id).bind(name).bind(domain).bind(owner).bind(team_id).bind(user_id).bind(now).execute(&mut *tx).await;
    match inserted {
        Ok(r) if r.rows_affected() == 1 => (),
        Ok(_) => return error_response(StatusCode::BAD_REQUEST, "ID already in use."),
        Err(_) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Unable to create website",
            )
        }
    }
    let slug = input.share_id.filter(|s| !s.is_empty());
    if let Some(ref slug) = slug {
        let inserted = sqlx::query("INSERT INTO share (share_id,entity_id,share_type,name,slug,parameters,created_at,updated_at)
            VALUES ($1,$2,1,$3,$4,'{\"overview\":true,\"events\":true}'::jsonb,$5,$5) ON CONFLICT (slug) DO NOTHING")
            .bind(Uuid::new_v4()).bind(id).bind(name).bind(slug).bind(now).execute(&mut *tx).await;
        match inserted {
            Ok(r) if r.rows_affected() == 1 => (),
            Ok(_) => {
                return error_response(StatusCode::BAD_REQUEST, "That share ID is already taken.")
            }
            Err(_) => {
                return error_response(StatusCode::INTERNAL_SERVER_ERROR, "Unable to create share")
            }
        }
    }
    if tx.commit().await.is_err() {
        return error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Unable to create website",
        );
    }
    with_rust_header(
        Json(json!({
            "id": id,
            "name": name,
            "domain": domain,
            "userId": owner,
            "teamId": team_id,
            "createdBy": user_id,
            "createdAt": now,
            "updatedAt": now,
            "shareId": slug,
            "recorderEnabled": false, "replayConfig": null, "resetAt": null, "deletedAt": null
        }))
        .into_response(),
    )
}

fn parse_ms_param(params: &HashMap<String, String>, key: &str) -> Option<DateTime<Utc>> {
    let raw = params.get(key)?;
    if let Ok(ms) = raw.parse::<i64>() {
        return Utc.timestamp_millis_opt(ms).single();
    }
    DateTime::parse_from_rfc3339(raw)
        .ok()
        .map(|dt| dt.with_timezone(&Utc))
}

fn is_hop_by_hop(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        "connection"
            | "keep-alive"
            | "proxy-authenticate"
            | "proxy-authorization"
            | "te"
            | "trailer"
            | "transfer-encoding"
            | "upgrade"
            | "content-length"
            | "host"
    )
}

async fn convert_reqwest_response(resp: reqwest::Response) -> Response {
    let status = resp.status();
    let headers = resp.headers().clone();
    let Ok(bytes) = resp.bytes().await else {
        return status_response(StatusCode::BAD_GATEWAY);
    };
    let mut out = Response::new(Body::from(bytes));
    *out.status_mut() = status;
    for (name, value) in &headers {
        if !is_hop_by_hop(name.as_str()) {
            out.headers_mut().append(name, value.clone());
        }
    }
    out
}

fn content_type_for_path(path: &FsPath) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "webmanifest" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "txt" | "map" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn sanitize_rel_path(raw: &str) -> Option<String> {
    let trimmed = raw.trim_matches('/');
    if trimmed.contains('\\') {
        return None;
    }
    let mut parts = Vec::new();
    for seg in trimmed.split('/') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            return None;
        }
        parts.push(seg);
    }
    Some(parts.join("/"))
}

async fn serve_file_bytes(
    file_path: &FsPath,
    cache_control: Option<&'static str>,
) -> Option<Response> {
    let meta = tokio::fs::metadata(file_path).await.ok()?;
    if !meta.is_file() {
        return None;
    }
    let bytes = tokio::fs::read(file_path).await.ok()?;
    Some(file_response(file_path, Body::from(bytes), cache_control))
}

fn file_response(file_path: &FsPath, body: Body, cache_control: Option<&'static str>) -> Response {
    let mut res = Response::new(body);
    res.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(content_type_for_path(file_path)),
    );
    if let Some(cc) = cache_control {
        res.headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static(cc));
    }
    with_rust_header(res)
}

fn precompressed_asset(path: &FsPath) -> bool {
    matches!(
        path.extension().and_then(|x| x.to_str()),
        Some("js" | "mjs" | "css")
    )
}

async fn try_serve_static_or_spa(
    static_root: &FsPath,
    method: &axum::http::Method,
    uri_path: &str,
    headers: &HeaderMap,
    severed: bool,
) -> Option<Response> {
    if *method != axum::http::Method::GET && *method != axum::http::Method::HEAD {
        return None;
    }
    if uri_path.starts_with("/api/")
        || uri_path == "/v2"
        || uri_path.starts_with("/v2/")
        || uri_path == "/mcp"
        || uri_path == "/app-icon"
    {
        return None;
    }

    if let Some(rest) = uri_path.strip_prefix("/_next/static/") {
        let rel = sanitize_rel_path(rest)?;
        if rel.is_empty() {
            return None;
        }
        let target = static_root.join(".next/static").join(rel);
        let cache = Some("public, max-age=31536000, immutable");
        if !precompressed_asset(&target) {
            return serve_file_bytes(&target, cache).await;
        }
        if !tokio::fs::metadata(&target).await.ok()?.is_file() {
            return None;
        }
        let mut choices = [
            ("br", "br", encoding_quality(headers, "br")),
            ("gzip", "gz", encoding_quality(headers, "gzip")),
            ("identity", "", encoding_quality(headers, "identity")),
        ];
        choices.sort_by(|a, b| b.2.total_cmp(&a.2));
        for (coding, extension, quality) in choices {
            if quality <= 0.0 {
                break;
            }
            let file = if extension.is_empty() {
                target.clone()
            } else {
                target.with_added_extension(extension)
            };
            if let Some(mut res) = serve_file_bytes(&file, cache).await {
                if coding != "identity" {
                    res.headers_mut()
                        .insert(header::CONTENT_ENCODING, HeaderValue::from_static(coding));
                    res.headers_mut().insert(
                        header::CONTENT_TYPE,
                        HeaderValue::from_static(content_type_for_path(&target)),
                    );
                }
                append_vary_accept_encoding(res.headers_mut());
                return Some(res);
            }
        }
        let mut res = status_response(StatusCode::NOT_ACCEPTABLE);
        append_vary_accept_encoding(res.headers_mut());
        return Some(res);
    }

    let rel = sanitize_rel_path(uri_path)?;
    if !rel.is_empty() {
        let pub_file = static_root.join("public").join(&rel);
        let cache = if rel == "script.js" || rel == "recorder.js" {
            Some(TRACKER_CACHE)
        } else {
            None
        };
        if let Some(res) = serve_file_bytes(&pub_file, cache).await {
            return Some(res);
        }
    }

    if severed {
        let redirect_target = match rel.split('/').collect::<Vec<_>>().as_slice() {
            ["settings"] => Some("/settings/preferences".to_owned()),
            ["admin"] => Some("/admin/users".to_owned()),
            ["teams", id] if Uuid::parse_str(id).is_ok() => Some(format!("/teams/{id}/websites")),
            ["teams", id, "settings"] if Uuid::parse_str(id).is_ok() => {
                Some(format!("/teams/{id}/settings/preferences"))
            }
            ["teams", id, "dashboard"] if Uuid::parse_str(id).is_ok() => {
                Some("/dashboard".to_owned())
            }
            ["teams", id, "dashboard", "edit"] if Uuid::parse_str(id).is_ok() => {
                Some("/dashboard/edit".to_owned())
            }
            _ => None,
        };
        if let Some(target) = redirect_target {
            return Some(with_rust_header(
                axum::response::Redirect::temporary(&target).into_response(),
            ));
        }
    }

    // Never serve full HTML documents to Next.js RSC / segment-prefetch requests.
    if headers.contains_key("rsc") {
        return None;
    }

    let app_dir = static_root.join(".next/server/app");
    // Next rewrites team-scoped URLs to the same pages; the browser retains the team path.
    let segments: Vec<_> = rel.split('/').collect();
    let rel = match segments.as_slice() {
        ["teams", id, rest @ ..] if Uuid::parse_str(id).is_ok() => {
            if rest.is_empty() {
                "websites".to_owned()
            } else {
                rest.join("/")
            }
        }
        _ => rel,
    };
    let mut candidates = Vec::new();
    if severed && rel == "logout" {
        candidates.push(app_dir.join("login.html"));
    }
    if severed && rel.starts_with("share/") {
        candidates.push(app_dir.join("share.html"));
    }
    if rel.is_empty() {
        candidates.push(app_dir.join("index.html"));
    } else {
        candidates.push(app_dir.join(format!("{rel}.html")));
        candidates.push(app_dir.join(&rel).join("index.html"));
        candidates.push(app_dir.join("(main)").join(format!("{rel}.html")));
        candidates.push(app_dir.join("(main)").join(&rel).join("index.html"));
    }

    let parts: Vec<_> = rel.split('/').collect();
    let shell_route = match parts.as_slice() {
        ["websites" | "links" | "pixels" | "boards" | "console", id, ..]
        | ["admin" | "settings", "users" | "teams" | "websites", id] => Uuid::parse_str(id).is_ok(),
        _ => false,
    };
    if severed && shell_route {
        candidates.push(app_dir.join("(main)/websites.html"));
        candidates.push(app_dir.join("websites.html"));
    }

    for candidate in candidates {
        if let Some(res) = serve_file_bytes(&candidate, Some("no-cache")).await {
            return Some(res);
        }
    }

    None
}

async fn fallback_proxy(State(state): State<AppState>, req: Request) -> Response {
    let severed = state.node_upstream.is_none();
    let req_method = req.method().clone();
    let req_path = req.uri().path().to_string();
    if let Some(static_res) = try_serve_static_or_spa(
        &state.static_root,
        &req_method,
        &req_path,
        req.headers(),
        severed,
    )
    .await
    {
        return static_res;
    }
    let Some((upstream, client)) = &state.node_upstream else {
        return with_rust_header(
            (
                StatusCode::NOT_FOUND,
                [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
                "Not Found",
            )
                .into_response(),
        );
    };
    let path_and_query = req
        .uri()
        .path_and_query()
        .map(|pq| pq.as_str())
        .unwrap_or("/");
    let url = format!("{upstream}{path_and_query}");
    let method = req.method().clone();
    let headers = req.headers().clone();
    let Ok(body_bytes) = to_bytes(req.into_body(), 16 * 1024 * 1024).await else {
        return status_response(StatusCode::PAYLOAD_TOO_LARGE);
    };

    let mut rb = client.request(method, &url);
    for (k, v) in &headers {
        if !is_hop_by_hop(k.as_str()) && k != header::ACCEPT_ENCODING {
            rb = rb.header(k.as_str(), v.as_bytes());
        }
    }
    if !body_bytes.is_empty() {
        rb = rb.body(body_bytes);
    }

    match rb.send().await {
        Ok(resp) => convert_reqwest_response(resp).await,
        Err(_) => StatusCode::BAD_GATEWAY.into_response(),
    }
}

fn encoding_quality(headers: &HeaderMap, coding: &str) -> f32 {
    let mut wildcard = None;
    for value in headers.get_all(header::ACCEPT_ENCODING) {
        for entry in value.to_str().unwrap_or_default().split(',') {
            let mut parts = entry.split(';').map(str::trim);
            let name = parts.next().unwrap_or_default();
            let quality = parts.next().map_or(1.0, |param| {
                param
                    .split_once('=')
                    .filter(|(key, _)| key.trim().eq_ignore_ascii_case("q"))
                    .and_then(|(_, value)| value.trim().parse::<f32>().ok())
                    .filter(|v| (0.0..=1.0).contains(v))
                    .unwrap_or(0.0)
            });
            if name.eq_ignore_ascii_case(coding) {
                return quality;
            }
            if name == "*" {
                wildcard = Some(quality);
            }
        }
    }
    // Implicit identity is the fallback, unless explicitly excluded by *;q=0.
    if coding == "identity" && wildcard != Some(0.0) {
        return f32::MIN_POSITIVE;
    }
    wildcard.unwrap_or_default()
}

fn is_compressible_content_type(headers: &HeaderMap) -> bool {
    let Some(ct) = headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
    else {
        return false;
    };
    let mime = ct.split(';').next().unwrap_or("").trim();
    (mime
        .as_bytes()
        .get(..5)
        .is_some_and(|prefix| prefix.eq_ignore_ascii_case(b"text/"))
        && !mime.eq_ignore_ascii_case("text/event-stream"))
        || mime.eq_ignore_ascii_case("application/json")
        || mime.eq_ignore_ascii_case("application/javascript")
        || mime.eq_ignore_ascii_case("image/svg+xml")
}

fn append_vary_accept_encoding(headers: &mut HeaderMap) {
    let already_varies = headers.get_all(header::VARY).iter().any(|val| {
        val.to_str().ok().is_some_and(|raw| {
            raw.split(',')
                .map(str::trim)
                .any(|token| token == "*" || token.eq_ignore_ascii_case("accept-encoding"))
        })
    });
    if !already_varies {
        headers.append(header::VARY, HeaderValue::from_static("Accept-Encoding"));
    }
}

async fn compress_response(req: Request, next: Next) -> Response {
    let is_head = *req.method() == axum::http::Method::HEAD;
    let path = req.uri().path();
    let gzip = encoding_quality(req.headers(), "gzip");
    let client_accepts_gzip = !(path.starts_with("/_next/static/")
        && precompressed_asset(FsPath::new(path)))
        && gzip > 0.0
        && gzip >= encoding_quality(req.headers(), "identity");
    let mut res = next.run(req).await;

    let status = res.status();
    if status.is_informational()
        || status == StatusCode::NO_CONTENT
        || status == StatusCode::NOT_MODIFIED
        || res.headers().contains_key(header::CONTENT_ENCODING)
        || !is_compressible_content_type(res.headers())
    {
        return res;
    }

    append_vary_accept_encoding(res.headers_mut());

    if is_head || !client_accepts_gzip {
        return res;
    }

    if res
        .headers()
        .get(header::CONTENT_LENGTH)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse::<usize>().ok())
        .is_some_and(|len| len < GZIP_MIN_BYTES || len > GZIP_MAX_BYTES)
    {
        return res;
    }

    let (mut parts, body) = res.into_parts();
    if body.size_hint().upper().is_none() {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::fast());
        let compressed = body
            .into_data_stream()
            .map(Some)
            .chain(tokio_stream::once(None))
            .map(move |chunk| -> std::io::Result<Vec<u8>> {
                if let Some(bytes) = chunk {
                    encoder.write_all(&bytes.map_err(std::io::Error::other)?)?;
                    encoder.flush()?;
                } else {
                    encoder.try_finish()?;
                }
                Ok(std::mem::take(encoder.get_mut()))
            });
        parts
            .headers
            .insert(header::CONTENT_ENCODING, HeaderValue::from_static("gzip"));
        parts.headers.remove(header::CONTENT_LENGTH);
        return Response::from_parts(parts, Body::from_stream(compressed));
    }
    let Ok(bytes) = to_bytes(body, GZIP_MAX_BYTES).await else {
        return status_response(StatusCode::INTERNAL_SERVER_ERROR);
    };

    if bytes.len() < GZIP_MIN_BYTES {
        return Response::from_parts(parts, Body::from(bytes));
    }

    let mut encoder = GzEncoder::new(Vec::new(), Compression::fast());
    if encoder.write_all(&bytes).is_err() {
        return Response::from_parts(parts, Body::from(bytes));
    }
    let Ok(compressed) = encoder.finish() else {
        return Response::from_parts(parts, Body::from(bytes));
    };

    if compressed.len() >= bytes.len() {
        return Response::from_parts(parts, Body::from(bytes));
    }

    parts
        .headers
        .insert(header::CONTENT_ENCODING, HeaderValue::from_static("gzip"));
    parts.headers.remove(header::CONTENT_LENGTH);
    Response::from_parts(parts, Body::from(compressed))
}

fn parse_slow_request_ms(raw: Option<&str>) -> u64 {
    raw.and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(DEFAULT_SLOW_REQUEST_MS)
}

fn slow_request_threshold_ms() -> u64 {
    static THRESHOLD: OnceLock<u64> = OnceLock::new();
    *THRESHOLD
        .get_or_init(|| parse_slow_request_ms(env::var("MAAP_SLOW_REQUEST_MS").ok().as_deref()))
}

fn append_server_timing(headers: &mut HeaderMap, dur_ms: f64) {
    let mut parts: Vec<String> = headers
        .get_all(SERVER_TIMING_HEADER)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .collect();
    parts.push(format!("total;dur={dur_ms:.1}"));
    let combined = parts.join(", ");
    if let Ok(value) = HeaderValue::from_str(&combined) {
        headers.insert(SERVER_TIMING_HEADER, value);
    }
}

const LATENCY_MS: [u64; 15] = [
    1, 5, 10, 25, 50, 100, 200, 300, 500, 750, 1000, 2000, 5000, 10000, 30000,
];
type Buckets = [u64; LATENCY_MS.len() + 1];
type RouteLatencies = HashMap<String, Buckets>;
static LATENCIES: LazyLock<Mutex<RouteLatencies>> = LazyLock::new(Mutex::default);

fn record_latency(route: &str, dur_ms: f64) {
    let bucket = LATENCY_MS.partition_point(|&limit| (limit as f64) < dur_ms);
    let mut routes = LATENCIES.lock().unwrap();
    if let Some(counts) = routes.get_mut(route) {
        counts[bucket] += 1;
    } else {
        routes.entry(route.to_owned()).or_default()[bucket] += 1;
    }
}

fn archive_latencies(
    dir: &FsPath,
    now: DateTime<Utc>,
    routes: &RouteLatencies,
) -> std::io::Result<()> {
    use std::fs::{self, DirBuilder, OpenOptions};
    #[cfg(unix)]
    use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};

    let mut directory = DirBuilder::new();
    let mut file = OpenOptions::new();
    #[cfg(unix)]
    {
        directory.mode(0o700);
        file.mode(0o600);
    }
    directory.recursive(true).create(dir)?;
    let today = now.date_naive();
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let name = entry.file_name();
        if let Ok(day) =
            chrono::NaiveDate::parse_from_str(&name.to_string_lossy(), "routes-%F.jsonl")
        {
            if (today - day).num_days() > 7 && entry.file_type()?.is_file() {
                fs::remove_file(entry.path())?;
            }
        }
    }
    let mut line = serde_json::to_vec(&(now, routes))?;
    line.push(b'\n');
    let mut file = file
        .create(true)
        .append(true)
        .open(dir.join(format!("routes-{today}.jsonl")))?;
    if file.metadata()?.len() + line.len() as u64 > 32 * 1024 * 1024 {
        return Err(std::io::Error::other("daily route history limit reached"));
    }
    file.write_all(&line)
}

async fn log_latencies(mut shutdown: tokio::sync::oneshot::Receiver<()>) {
    let history = env::var_os("MAAP_LATENCY_DIR").map(PathBuf::from);
    loop {
        let stopping = tokio::select! {
            _ = tokio::time::sleep(std::time::Duration::from_secs(60)) => false,
            _ = &mut shutdown => true,
        };
        let routes = std::mem::take(&mut *LATENCIES.lock().unwrap());
        for (route, counts) in &routes {
            eprintln!("request latency: route={route} counts={counts:?}");
        }
        if let Some(dir) = history.clone().filter(|_| !routes.is_empty()) {
            let now = Utc::now();
            match tokio::task::spawn_blocking(move || archive_latencies(&dir, now, &routes)).await {
                Ok(Ok(())) => (),
                Ok(Err(err)) => eprintln!("route history write failed: {err}"),
                Err(err) => eprintln!("route history task failed: {err}"),
            }
        }
        if stopping {
            break;
        }
    }
}

async fn record_server_timing(req: Request, next: Next) -> Response {
    let started = Instant::now();
    let api = req.uri().path().starts_with("/api/");
    let matched = req.extensions().get::<MatchedPath>().cloned();
    let route = matched.as_ref().map_or("fallback", MatchedPath::as_str);
    let mut res = next.run(req).await;
    let elapsed = started.elapsed();
    let dur_ms = elapsed.as_secs_f64() * 1000.0;
    record_latency(route, dur_ms);
    if api {
        append_server_timing(res.headers_mut(), dur_ms);
    }
    let threshold_ms = slow_request_threshold_ms();
    if threshold_ms > 0 && elapsed.as_millis() >= u128::from(threshold_ms) {
        let timing = if route == "/api/websites/{website_id}/app-reports/overview" {
            res.headers()
                .get(SERVER_TIMING_HEADER)
                .and_then(|value| value.to_str().ok())
                .unwrap_or_default()
        } else {
            res.extensions()
                .get::<collection::IngestionTiming>()
                .map_or("", |timing| timing.0.as_str())
        };
        eprintln!(
            "slow request: route={route} status={} dur={dur_ms:.1}ms timing={timing}",
            res.status().as_u16()
        );
    }
    res
}

fn build_csp() -> String {
    let live = if env::var("NODE_ENV").ok().as_deref() == Some("development") {
        " http://localhost:8400"
    } else {
        ""
    };
    let mut connect_src = vec!["'self'".to_string(), "https:".to_string()];
    if let Some(origin) = env::var("API_URL")
        .ok()
        .and_then(|v| Url::parse(&v).ok())
        .map(|u| u.origin())
        .filter(|o| o.is_tuple())
        .map(|o| o.ascii_serialization())
    {
        connect_src.push(origin);
    }
    let mut frame_ancestors = vec!["'self'".to_string()];
    if let Ok(urls) = env::var("ALLOWED_FRAME_URLS") {
        let trimmed = urls.trim();
        if !trimmed.is_empty() {
            frame_ancestors.push(trimmed.to_string());
        }
    }
    format!(
        "default-src 'self'; img-src 'self' https: data: blob:; script-src 'self' 'unsafe-eval' 'unsafe-inline'{live}; style-src 'self' 'unsafe-inline'; connect-src {}{live}; frame-src 'self' http: https:; frame-ancestors {};",
        connect_src.join(" "),
        frame_ancestors.join(" "),
    )
}

fn analytics_slots(pool_size: u32) -> Arc<Semaphore> {
    // Leave room for concurrent writes without requiring a separate pool.
    Arc::new(Semaphore::new(pool_size.saturating_sub(3).max(1) as usize))
}

type AnalyticsSlot = Extension<Arc<tokio::sync::OwnedSemaphorePermit>>;

async fn limit_analytics(
    State(slots): State<Arc<Semaphore>>,
    mut req: Request,
    next: Next,
) -> Response {
    if matches!(
        *req.method(),
        axum::http::Method::DELETE | axum::http::Method::PATCH
    ) {
        return next.run(req).await;
    }
    let slot = slots
        .acquire_owned()
        .await
        .expect("analytics semaphore stays open");
    let slot = Arc::new(slot);
    req.extensions_mut().insert(slot.clone());
    next.run(req).await
}

#[cfg(test)]
fn build_router(state: AppState) -> Router {
    router_with_tracker(state, None)
}

fn router_with_tracker(state: AppState, tracker: Option<(String, String)>) -> Router {
    let send = post(handle_send).options(|| async { StatusCode::NO_CONTENT });
    let mut collection = Router::new().route("/api/send", send.clone());
    let mut router = Router::new();
    if let Some((path, script)) = tracker {
        collection = collection.route(&path, send);
        let bytes = axum::body::Bytes::from(script);
        router = router.route(
            "/script.js",
            get(move || async move {
                file_response(
                    FsPath::new("script.js"),
                    Body::from(bytes),
                    Some(TRACKER_CACHE),
                )
            }),
        );
    }
    let collection = collection
        .route(
            "/api/batch",
            post(handle_batch).options(|| async { StatusCode::NO_CONTENT }),
        )
        .route(
            "/api/record",
            post(recording::record).options(|| async { StatusCode::NO_CONTENT }),
        )
        .route(
            "/v2",
            post(handle_v2).options(|| async { StatusCode::NO_CONTENT }),
        )
        .route(
            "/v2/",
            post(handle_v2).options(|| async { StatusCode::NO_CONTENT }),
        )
        .route(
            "/v2/namespace/{*namespace}",
            post(handle_v2).options(|| async { StatusCode::NO_CONTENT }),
        )
        .layer(middleware::map_response_with_state(
            state.clone(),
            collection_cors,
        ));
    let slots = analytics_slots(
        state
            .db
            .as_ref()
            .map_or(1, |db| db.options().get_max_connections()),
    );
    let router = router
        .route(
            "/api/websites/{website_id}/metrics",
            get(handle_website_metrics),
        )
        .route(
            "/api/websites/{website_id}/stats",
            get(handle_website_stats),
        );
    let router = analytics_api::register_analytics_routes(router);
    let router = properties::register_routes(router);
    let router = reports::register_analytics_routes(router);
    let router = acquisition_report::register_routes(router);
    let router = activation_report::register_routes(router);
    let router = retention_report::register_routes(router);
    let router = app_reports_versions::register_versions_routes(router);
    let router = app_reports_devices::register_devices_routes(router);
    let router = app_reports_accessibility::register_accessibility_routes(router);
    let router = event_types::register_event_type_routes(router);
    let router = error_reports::register_routes(router);
    let router = insights::register_routes(router);
    let router = workspace_card_metrics::register_routes(router);
    let router = router
        .route(
            "/api/websites/{website_id}/export",
            get(website_ops::export),
        )
        .route_layer(middleware::from_fn_with_state(
            slots.clone(),
            limit_analytics,
        ))
        .route(
            "/api/websites/{website_id}/app-reports/overview",
            get(app_overview::get_app_overview)
                .layer(Extension((slots, app_overview::OverviewReads::default()))),
        )
        .merge(collection)
        .route("/api/heartbeat", get(heartbeat))
        .route("/app-icon", get(handle_app_icon))
        .route("/api/auth/login", post(handle_login));
    let router = dashboard_api::register_dashboard_routes(router);
    let router = app_settings::register_routes(router);
    let router = notebooks::register_routes(router);
    let router = auth::register_routes(router);
    let router = reports::register_routes(router);
    let router = recording::register_routes(router);
    let router = teams::register_routes(router);
    let router = trackables::register_routes(router);
    let router = boards::register_routes(router);
    let router = shares::register_routes(router);
    let router = website_ops::register_routes(router);
    let router = workspace_folders::register_routes(router);
    let router = workspace_poll::register_routes(router);
    let api: Router = router.with_state(state.clone());
    let mcp_api = api.clone();
    let mcp_state = state.clone();
    let csp = HeaderValue::from_str(&build_csp()).ok();
    let force_ssl = env::var("FORCE_SSL").ok().is_some_and(|v| !v.is_empty());
    api.route(
        "/mcp",
        any(move |req: Request| {
            let state = mcp_state.clone();
            let api = mcp_api.clone();
            async move { mcp::handle(state, api, req).await }
        }),
    )
    .fallback(any(fallback_proxy).with_state(state))
    .layer(middleware::from_fn(compress_response))
    .layer(middleware::from_fn(record_server_timing))
    .layer(axum::middleware::map_response(move |mut res: Response| {
        let csp = csp.clone();
        async move {
            let headers = res.headers_mut();
            if let Some(csp) = csp {
                headers
                    .entry(header::CONTENT_SECURITY_POLICY)
                    .or_insert(csp);
            }
            headers
                .entry(header::X_CONTENT_TYPE_OPTIONS)
                .or_insert_with(|| HeaderValue::from_static("nosniff"));
            headers
                .entry(header::REFERRER_POLICY)
                .or_insert_with(|| HeaderValue::from_static("strict-origin-when-cross-origin"));
            if force_ssl {
                headers
                    .entry(header::STRICT_TRANSPORT_SECURITY)
                    .or_insert_with(|| {
                        HeaderValue::from_static("max-age=63072000; includeSubDomains; preload")
                    });
            }
            res
        }
    }))
}

fn db_max_connections(raw: Option<&std::ffi::OsStr>) -> Result<u32, &'static str> {
    let Some(raw) = raw else {
        return Ok(10);
    };
    raw.to_str()
        .and_then(|s| s.parse().ok())
        .filter(|n| (1..=10).contains(n))
        .ok_or("MAAP_DB_MAX_CONNECTIONS must be an integer from 1 to 10")
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    if env::args().nth(1).as_deref() == Some("--check-db") {
        startup::database(1).await?.close().await;
        return Ok(());
    }
    for key in ["CLICKHOUSE_URL", "REDIS_URL", "CLOUD_MODE"] {
        if env::var_os(key).is_some_and(|value| !value.is_empty()) {
            return Err(format!("{key} requires the Node runtime; set MAAP_SERVER=node").into());
        }
    }
    let _ = app_secret();
    let max_connections = db_max_connections(env::var_os("MAAP_DB_MAX_CONNECTIONS").as_deref())?;
    let db = startup::database(max_connections).await?;
    // A direct launch or container restart can bypass Compose's migration dependency.
    sqlx::query(
        "SELECT dimensions_ready, counts FROM website_event CROSS JOIN daily_event_counts LIMIT 0",
    )
    .execute(&db)
    .await
    .map_err(|error| format!("Database schema not ready; run the migration job: {error}"))?;

    let allowed_keys: HashSet<String> = env::var("TD_ALLOWED_KEYS")
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect();

    let telemetry = match env::var("MAAP_TELEMETRY_WEBSITE_ID") {
        Err(env::VarError::NotPresent) => None,
        Ok(id) if id.is_empty() => None,
        Ok(id) => {
            let website = Uuid::parse_str(&id)
                .map_err(|_| "MAAP_TELEMETRY_WEBSITE_ID must be a website UUID")?;
            let (tx, rx) = tokio::sync::mpsc::channel(256);
            tokio::spawn(write_batch_telemetry(db.clone(), website, rx));
            Some(tx)
        }
        Err(error) => return Err(error.into()),
    };
    let td_options = TdOptions {
        hostname: env::var("TD_HOSTNAME").ok().filter(|s| !s.is_empty()),
        test_website_id: env::var("TD_TEST_WEBSITE_ID")
            .ok()
            .filter(|s| !s.is_empty()),
        allowed_keys,
        telemetry,
    };

    let node_upstream = if env::var("MAAP_NODE_FALLBACK").ok().as_deref() == Some("1") {
        let port = env::var("MAAP_NODE_PORT").unwrap_or_else(|_| "3001".to_string());
        Some((format!("http://127.0.0.1:{port}"), node_client()?))
    } else {
        None
    };

    let http = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::limited(5))
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("Mozilla/5.0 (compatible; MaapIconBot/1.0)")
        .build()
        .expect("http client");

    let static_root = env::var("MAAP_STATIC_ROOT")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."));

    let tracker = startup::tracker(
        &static_root,
        &env::var("COLLECT_API_ENDPOINT").unwrap_or_default(),
    )?;
    let state = AppState {
        db: Some(db),
        http,
        td_options,
        node_upstream,
        static_root,
        icon_cache: Arc::new(RwLock::new(HashMap::new())),
    };

    let host = env::var("HOSTNAME").unwrap_or_else(|_| "0.0.0.0".to_string());
    let port: u16 = env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(3000);
    let addr = format!("{host}:{port}");
    let router = router_with_tracker(state.clone(), tracker);
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("bind listener");
    println!("maap-server (rust) listening on http://{addr}");
    let (stop, shutdown) = tokio::sync::oneshot::channel();
    let logger = tokio::spawn(log_latencies(shutdown));
    if let Some(pool) = &state.db {
        tokio::spawn(app_overview::backfill_dimensions(pool.clone()));
        tokio::spawn(metrics::refresh_event_days(pool.clone()));
    }
    let server = axum::serve(listener, router);
    #[cfg(unix)]
    let server = {
        let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
        server.with_graceful_shutdown(async move {
            term.recv().await;
        })
    };
    server.await?;
    let _ = stop.send(());
    logger.await?;
    Ok(())
}

fn node_client() -> Result<reqwest::Client, reqwest::Error> {
    reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(15))
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tower::ServiceExt;

    #[tokio::test]
    async fn analytics_queues_before_database_work_and_recovers_after_cancellation() {
        let slots = analytics_slots(1);
        let router = Router::new()
            .route("/report", get(|| async { StatusCode::OK }))
            .route_layer(middleware::from_fn_with_state(
                slots.clone(),
                limit_analytics,
            ))
            .route("/ingest", post(|| async { StatusCode::OK }));
        let read = || {
            router
                .clone()
                .oneshot(Request::get("/report").body(Body::empty()).unwrap())
        };
        let held = slots.try_acquire().unwrap();
        assert!(
            tokio::time::timeout(std::time::Duration::from_millis(10), read())
                .await
                .is_err()
        );
        let write = router
            .clone()
            .oneshot(Request::post("/ingest").body(Body::empty()).unwrap());
        assert_eq!(write.await.unwrap().status(), StatusCode::OK);
        drop(held);
        assert_eq!(read().await.unwrap().status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn browser_ingestion_cors_fails_closed_without_a_database() {
        let router = router_with_tracker(
            AppState {
                db: None,
                http: reqwest::Client::new(),
                td_options: TdOptions::default(),
                node_upstream: None,
                static_root: PathBuf::from("."),
                icon_cache: Arc::new(RwLock::new(HashMap::new())),
            },
            Some(("/custom".into(), "tracker".into())),
        );
        for path in [
            "/api/send",
            "/custom",
            "/api/batch",
            "/v2",
            "/v2/",
            "/v2/namespace/browser",
            "/v2/namespace/browser/",
        ] {
            let valid_body = if matches!(path, "/api/send" | "/custom") {
                r#"{"type":"event","payload":{"website":"11111111-1111-4111-8111-111111111111","url":"/"}}"#
            } else {
                "[]"
            };
            for (method, body, status) in [
                ("OPTIONS", "", StatusCode::NO_CONTENT),
                ("POST", "[", StatusCode::BAD_REQUEST),
                ("POST", valid_body, StatusCode::SERVICE_UNAVAILABLE),
                (
                    "POST",
                    &" ".repeat(2 * 1024 * 1024 + 1),
                    StatusCode::PAYLOAD_TOO_LARGE,
                ),
                ("DELETE", "", StatusCode::METHOD_NOT_ALLOWED),
            ] {
                let response = router
                    .clone()
                    .oneshot(
                        Request::builder()
                            .uri(path)
                            .method(method)
                            .header(header::ORIGIN, "https://browser.example")
                            .header(header::CONTENT_TYPE, "application/json")
                            .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
                            .header(
                                header::ACCESS_CONTROL_REQUEST_HEADERS,
                                "content-type,x-umami-cache",
                            )
                            .body(Body::from(body.to_owned()))
                            .unwrap(),
                    )
                    .await
                    .unwrap();
                assert_eq!(response.status(), status, "{method} {path}");
                assert!(!response
                    .headers()
                    .contains_key(header::ACCESS_CONTROL_ALLOW_ORIGIN));
                assert_eq!(response.headers()[header::VARY], "Origin");
                assert!(!response
                    .headers()
                    .contains_key(header::ACCESS_CONTROL_ALLOW_CREDENTIALS));
                if method == "OPTIONS" {
                    assert!(to_bytes(response.into_body(), 1024)
                        .await
                        .unwrap()
                        .is_empty());
                }
            }
        }

        let response = router
            .oneshot(
                Request::builder()
                    .uri("/api/me")
                    .header(header::ORIGIN, "https://browser.example")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        assert!(!response
            .headers()
            .contains_key(header::ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    #[test]
    fn malformed_uri_returns_the_original_not_a_partially_decoded_path() {
        for path in ["/My%20App/%zz", "/My%20App/%C3", "/My%20App/%"] {
            assert_eq!(decode_uri(path, true), path);
        }
    }

    #[tokio::test]
    async fn router_attaches_csp_and_security_headers() {
        let router = build_router(AppState {
            db: None,
            http: reqwest::Client::new(),
            td_options: TdOptions::default(),
            node_upstream: None,
            static_root: PathBuf::from("."),
            icon_cache: Arc::new(RwLock::new(HashMap::new())),
        });
        let response = router
            .oneshot(
                Request::builder()
                    .uri("/api/heartbeat")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let csp = response.headers()[header::CONTENT_SECURITY_POLICY]
            .to_str()
            .unwrap();
        assert!(csp.contains("default-src 'self'"));
        assert!(csp.contains("frame-ancestors 'self'"));
        assert_eq!(
            response.headers()[header::X_CONTENT_TYPE_OPTIONS],
            "nosniff"
        );
        assert_eq!(
            response.headers()[header::REFERRER_POLICY],
            "strict-origin-when-cross-origin"
        );
    }

    #[test]
    fn maps_navigation_and_custom_signals_with_test_mode_and_platforms() {
        let now_ms = DateTime::parse_from_rfc3339("2026-03-01T10:23:00Z")
            .unwrap()
            .timestamp_millis();
        let batch: Vec<Value> = serde_json::from_value(json!([
            {
                "receivedAt": "2026-03-01T10:20:30+0000",
                "appID": "3D452373-9D34-41F4-A80D-5B03ADD59B1C",
                "clientUser": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "sessionID": "DB99DEC6-7289-421E-96BD-E9824658F4BD",
                "type": "TelemetryDeck.Navigation.pathChanged",
                "isTestMode": "false",
                "payload": {
                    "TelemetryDeck.Navigation.destinationPath": "/library",
                    "TelemetryDeck.AppInfo.version": "1.2.3",
                    "TelemetryDeck.AppInfo.buildNumber": "42",
                    "TelemetryDeck.Device.modelName": "iPad14,3",
                    "TelemetryDeck.Device.operatingSystem": "iOS",
                    "TelemetryDeck.Device.systemMajorMinorVersion": "iOS 18.4",
                    "TelemetryDeck.Device.systemVersion": "iOS 18.4.1",
                    "TelemetryDeck.Device.screenResolutionWidth": "834.0",
                    "TelemetryDeck.Device.screenResolutionHeight": "1194.0",
                    "TelemetryDeck.UserPreference.language": "fr-CA",
                    "shelf": "fiction"
                }
            },
            {
                "receivedAt": "2026-03-01T10:20:31+0000",
                "appID": "3D452373-9D34-41F4-A80D-5B03ADD59B1C",
                "clientUser": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "sessionID": "DB99DEC6-7289-421E-96BD-E9824658F4BD",
                "type": "MAAP.acceptanceTapped",
                "isTestMode": "false",
                "floatValue": 2.5,
                "payload": {
                    "TelemetryDeck.AppInfo.version": "1.2.3",
                    "source": "library"
                }
            }
        ]))
        .unwrap();
        let nav = &batch[0];

        let opts = TdOptions::default();
        let SignalDisposition::Mapped(mapped) = map_signal(nav, &opts, now_ms) else {
            panic!("expected mapped navigation");
        };
        assert_eq!(mapped.kind, "event");
        assert_eq!(mapped.payload.name, None);
        assert_eq!(mapped.payload.url.as_deref(), Some("/library"));
        assert_eq!(
            mapped.payload.website.as_deref(),
            Some("3d452373-9d34-41f4-a80d-5b03add59b1c")
        );
        assert_eq!(mapped.payload.hostname.as_deref(), Some("app.ios"));
        assert_eq!(mapped.payload.device.as_deref(), Some("tablet"));
        assert_eq!(mapped.payload.os.as_deref(), Some("iOS 18.4"));
        assert!(!mapped
            .payload
            .data
            .as_ref()
            .unwrap()
            .contains_key("TelemetryDeck.Device.systemMajorMinorVersion"));
        assert_eq!(mapped.payload.screen.as_deref(), Some("834x1194"));
        assert_eq!(mapped.payload.language.as_deref(), Some("fr-CA"));
        assert_eq!(mapped.payload.browser.as_deref(), Some("App 1.2.3"));
        assert_eq!(mapped.payload.tag, None);
        assert_eq!(mapped.payload.timestamp, None);
        assert_eq!(
            mapped.payload.data.as_ref().unwrap().get("shelf"),
            Some(&Value::String("fiction".to_string()))
        );

        // Test mode tags event with "test" on same website
        let mut test_sig = batch[1].clone();
        test_sig["isTestMode"] = json!("true");
        test_sig["receivedAt"] = json!("2026-03-01T10:10:00+0000");
        let SignalDisposition::Mapped(mapped_test) = map_signal(&test_sig, &opts, now_ms) else {
            panic!("expected mapped test signal");
        };
        assert_eq!(mapped_test.payload.tag.as_deref(), Some("test"));
        assert_eq!(
            mapped_test.payload.name.as_deref(),
            Some("MAAP.acceptanceTapped")
        );
        assert!(mapped_test.payload.timestamp.is_some());
        assert_eq!(
            mapped_test.payload.data.as_ref().unwrap().get("floatValue"),
            Some(&json!(2.5))
        );

        // macOS and Android platform mapping
        let mac_sig = json!({
            "appID": "CF80C54B-E250-4D04-BA0F-568C176EAD2B",
            "type": "AppLaunched",
            "clientUser": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "payload": {
                "TelemetryDeck.Device.operatingSystem": "macOS",
                "TelemetryDeck.Device.systemMajorMinorVersion": "macOS 15.3",
                "TelemetryDeck.Device.systemVersion": "macOS 15.3.1",
                "TelemetryDeck.Device.modelName": "Mac16,1"
            }
        });
        let SignalDisposition::Mapped(mapped_mac) =
            map_signal(&mac_sig, &TdOptions::default(), now_ms)
        else {
            panic!("expected mac signal");
        };
        assert_eq!(mapped_mac.payload.hostname.as_deref(), Some("app.macos"));
        assert_eq!(mapped_mac.payload.device.as_deref(), Some("desktop"));
        assert_eq!(mapped_mac.payload.os.as_deref(), Some("macOS 15.3"));

        let android_sig = json!({
            "appID": "CF80C54B-E250-4D04-BA0F-568C176EAD2B",
            "type": "AppLaunched",
            "clientUser": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "payload": {
                "TelemetryDeck.Device.operatingSystem": "Android",
                "TelemetryDeck.Device.systemMajorMinorVersion": "Android 15",
                "TelemetryDeck.Device.systemVersion": "Android 15.0.1",
                "TelemetryDeck.Device.modelName": "Pixel 9"
            }
        });
        let SignalDisposition::Mapped(mapped_android) =
            map_signal(&android_sig, &TdOptions::default(), now_ms)
        else {
            panic!("expected android signal");
        };
        assert_eq!(
            mapped_android.payload.hostname.as_deref(),
            Some("app.android")
        );
        assert_eq!(mapped_android.payload.device.as_deref(), Some("mobile"));
        assert_eq!(mapped_android.payload.os.as_deref(), Some("Android 15"));
    }

    #[test]
    fn retains_error_id_on_error_signals_unless_excluded_by_the_allowlist() {
        let signal = json!({
            "appID": "3D452373-9D34-41F4-A80D-5B03ADD59B1C",
            "type": "TelemetryDeck.Error.occurred",
            "payload": {
                "TelemetryDeck.Error.id": "ImportObject.jsonDecode",
                "TelemetryDeck.Error.category": "thrown-exception",
                "TelemetryDeck.Error.message": "Could not decode private.json"
            }
        });
        let SignalDisposition::Mapped(mapped) = map_signal(&signal, &TdOptions::default(), 0)
        else {
            panic!("expected mapped error signal");
        };
        let data = mapped.payload.data.unwrap();
        assert_eq!(
            data.get("TelemetryDeck.Error.id"),
            Some(&json!("ImportObject.jsonDecode"))
        );
        assert_eq!(data["TelemetryDeck.Error.category"], "thrown-exception");
        assert!(!data.contains_key("TelemetryDeck.Error.message"));

        let options = TdOptions {
            allowed_keys: HashSet::from(["TelemetryDeck.Error.message".to_string()]),
            ..Default::default()
        };
        let SignalDisposition::Mapped(replaced) = map_signal(&signal, &options, 0) else {
            panic!("expected mapped error signal with replacement allowlist");
        };
        let data = replaced.payload.data.unwrap();
        assert_eq!(
            data["TelemetryDeck.Error.message"],
            "Could not decode private.json"
        );
        assert!(!data.contains_key("TelemetryDeck.Error.id"));
        assert!(!data.contains_key("TelemetryDeck.Error.category"));
    }

    #[test]
    fn retains_app_sdk_and_device_report_values_per_event_without_widening_the_allowlist() {
        let now_ms = DateTime::parse_from_rfc3339("2026-03-01T10:23:00Z")
            .unwrap()
            .timestamp_millis();
        let client_user = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        let first_signal = json!({
            "appID": "3D452373-9D34-41F4-A80D-5B03ADD59B1C",
            "clientUser": client_user,
            "type": "TelemetryDeck.Navigation.pathChanged",
            "payload": {
                "TelemetryDeck.Navigation.destinationPath": "/first",
                "TelemetryDeck.AppInfo.version": "1.2.3",
                "TelemetryDeck.AppInfo.buildNumber": "42",
                "TelemetryDeck.SDK.name": "SwiftSDK",
                "TelemetryDeck.SDK.version": "2.9.0",
                "TelemetryDeck.Device.operatingSystem": "iOS",
                "TelemetryDeck.Device.platform": "iOS",
                "TelemetryDeck.Device.orientation": "portrait",
                "TelemetryDeck.Device.screenResolutionWidth": "834.0",
                "TelemetryDeck.Device.screenResolutionHeight": "1194.0",
                "TelemetryDeck.RunContext.language": "en",
                "TelemetryDeck.UserPreference.colorScheme": "dark",
                "TelemetryDeck.UserPreference.language": "fr",
                "TelemetryDeck.UserPreference.region": "CA",
                "TelemetryDeck.UserPreference.layoutDirection": "leftToRight",
                "TelemetryDeck.Error.category": "thrown-exception",
                "TelemetryDeck.Error.id": "ImportObject.jsonDecode",
                "TelemetryDeck.Error.message": "/Users/alice/private.json could not be decoded",
                "TelemetryDeck.Accessibility.isBoldTextEnabled": "true",
                "TelemetryDeck.Accessibility.isReduceMotionEnabled": "false",
                "TelemetryDeck.Accessibility.preferredContentSizeCategory": "AccessibilityS",
                "TelemetryDeck.Accessibility.isInvertColorsEnabled": "private",
                "TelemetryDeck.Accessibility.unknown": "true",
                "TelemetryDeck.SDK.nameAndVersion": "SwiftSDK 2.9.0",
                "TelemetryDeck.Calendar.hourOfDay": "25",
                "TelemetryDeck.Retention.totalSessionsCount": "2147483648",
                "TelemetryDeck.Retention.averageSessionSeconds": "-1",
                "TelemetryDeck.RunContext.isSimulator": "maybe",
                "TelemetryDeck.RunContext.extensionIdentifier": "private",
                "TelemetryDeck.Private.installID": "private-first",
                "releaseChannel": "stable"
            }
        });
        let second_signal = json!({
            "appID": "3D452373-9D34-41F4-A80D-5B03ADD59B1C",
            "clientUser": client_user,
            "type": "MAAP.secondLaunch",
            "payload": {
                "TelemetryDeck.AppInfo.version": "1.3.0",
                "TelemetryDeck.AppInfo.buildNumber": "43",
                "TelemetryDeck.SDK.version": "3.0.0",
                "TelemetryDeck.Device.operatingSystem": "iOS",
                "TelemetryDeck.Device.platform": "iOS",
                "TelemetryDeck.Device.orientation": "landscape",
                "TelemetryDeck.Device.screenResolutionWidth": "1194.0",
                "TelemetryDeck.Device.screenResolutionHeight": "834.0",
                "TelemetryDeck.UserPreference.language": "de",
                "TelemetryDeck.UserPreference.region": "DE",
                "TelemetryDeck.UserPreference.layoutDirection": "rightToLeft",
                "TelemetryDeck.UserPreference.colorScheme": "light",
                "TelemetryDeck.Localization.locale": "de_DE",
                "TelemetryDeck.Private.installID": "private-second",
                "releaseChannel": "beta"
            }
        });

        let SignalDisposition::Mapped(first) =
            map_signal(&first_signal, &TdOptions::default(), now_ms)
        else {
            panic!("expected first signal");
        };
        let SignalDisposition::Mapped(second) =
            map_signal(&second_signal, &TdOptions::default(), now_ms)
        else {
            panic!("expected second signal");
        };
        assert_eq!(first.payload.name, None);
        assert_eq!(second.payload.name.as_deref(), Some("MAAP.secondLaunch"));

        let first_data = first.payload.data.as_ref().unwrap();
        assert_eq!(
            first_data.get("TelemetryDeck.AppInfo.version"),
            Some(&json!("1.2.3"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.AppInfo.buildNumber"),
            Some(&json!("42"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.SDK.name"),
            Some(&json!("SwiftSDK"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.SDK.version"),
            Some(&json!("2.9.0"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.Device.operatingSystem"),
            Some(&json!("iOS"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.Device.platform"),
            Some(&json!("iOS"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.Device.orientation"),
            Some(&json!("portrait"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.Device.screenResolutionWidth"),
            Some(&json!("834.0"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.Device.screenResolutionHeight"),
            Some(&json!("1194.0"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.UserPreference.colorScheme"),
            Some(&json!("dark"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.RunContext.language"),
            Some(&json!("en"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.UserPreference.language"),
            Some(&json!("fr"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.UserPreference.region"),
            Some(&json!("CA"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.UserPreference.layoutDirection"),
            Some(&json!("leftToRight"))
        );
        assert_eq!(
            first_data.get("TelemetryDeck.Error.category"),
            Some(&json!("thrown-exception"))
        );
        assert_eq!(first_data.get("releaseChannel"), Some(&json!("stable")));
        assert_eq!(
            first_data["TelemetryDeck.SDK.nameAndVersion"],
            "SwiftSDK 2.9.0"
        );
        assert!(!first_data.contains_key("TelemetryDeck.Calendar.hourOfDay"));
        assert!(!first_data.contains_key("TelemetryDeck.Retention.totalSessionsCount"));
        assert!(!first_data.contains_key("TelemetryDeck.Retention.averageSessionSeconds"));
        assert!(!first_data.contains_key("TelemetryDeck.RunContext.isSimulator"));
        assert!(!first_data.contains_key("TelemetryDeck.RunContext.extensionIdentifier"));
        assert!(!first_data.contains_key("TelemetryDeck.Error.id"));
        assert!(!first_data.contains_key("TelemetryDeck.Error.message"));
        assert_eq!(
            first_data["TelemetryDeck.Accessibility.isBoldTextEnabled"],
            "true"
        );
        assert_eq!(
            first_data["TelemetryDeck.Accessibility.isReduceMotionEnabled"],
            "false"
        );
        assert!(
            !first_data.contains_key("TelemetryDeck.Accessibility.preferredContentSizeCategory")
        );
        assert!(!first_data.contains_key("TelemetryDeck.Accessibility.isInvertColorsEnabled"));
        assert!(!first_data.contains_key("TelemetryDeck.Accessibility.unknown"));
        assert!(!first_data.contains_key("TelemetryDeck.Private.installID"));

        let second_data = second.payload.data.as_ref().unwrap();
        assert_eq!(
            second_data.get("TelemetryDeck.AppInfo.version"),
            Some(&json!("1.3.0"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.AppInfo.buildNumber"),
            Some(&json!("43"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.SDK.version"),
            Some(&json!("3.0.0"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.Device.operatingSystem"),
            Some(&json!("iOS"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.Device.platform"),
            Some(&json!("iOS"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.Device.orientation"),
            Some(&json!("landscape"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.Device.screenResolutionWidth"),
            Some(&json!("1194.0"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.Device.screenResolutionHeight"),
            Some(&json!("834.0"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.UserPreference.colorScheme"),
            Some(&json!("light"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.UserPreference.language"),
            Some(&json!("de"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.UserPreference.region"),
            Some(&json!("DE"))
        );
        assert_eq!(
            second_data.get("TelemetryDeck.UserPreference.layoutDirection"),
            Some(&json!("rightToLeft"))
        );
        assert_eq!(second_data.get("releaseChannel"), Some(&json!("beta")));
        assert!(!second_data.contains_key("TelemetryDeck.SDK.name"));
        assert!(!second_data.contains_key("TelemetryDeck.RunContext.language"));
        assert!(!second_data.contains_key("TelemetryDeck.Error.category"));
        assert!(!second_data.contains_key("TelemetryDeck.Localization.locale"));
        assert!(!second_data.contains_key("TelemetryDeck.Private.installID"));

        let mut fields = Vec::new();
        flatten_event_data(second_data, "", &mut fields);
        for key in [
            "TelemetryDeck.AppInfo.version",
            "TelemetryDeck.AppInfo.buildNumber",
            "TelemetryDeck.SDK.version",
            "TelemetryDeck.Device.operatingSystem",
            "TelemetryDeck.Device.platform",
            "TelemetryDeck.Device.orientation",
            "TelemetryDeck.Device.screenResolutionWidth",
            "TelemetryDeck.Device.screenResolutionHeight",
            "TelemetryDeck.UserPreference.language",
            "TelemetryDeck.UserPreference.region",
            "TelemetryDeck.UserPreference.layoutDirection",
            "TelemetryDeck.UserPreference.colorScheme",
        ] {
            let field = fields.iter().find(|field| field.key == key).unwrap();
            assert_eq!(field.data_type, 1);
            assert!(field.string_value.is_some());
        }

        let options = TdOptions {
            allowed_keys: HashSet::from([
                "releaseChannel".to_string(),
                "TelemetryDeck.Error.id".to_string(),
                "TelemetryDeck.Accessibility.isBoldTextEnabled".to_string(),
                "TelemetryDeck.Accessibility.isInvertColorsEnabled".to_string(),
            ]),
            ..Default::default()
        };
        let SignalDisposition::Mapped(replaced) = map_signal(&first_signal, &options, now_ms)
        else {
            panic!("expected replacement allowlist signal");
        };
        assert_eq!(
            replaced.payload.data,
            Some(Map::from_iter([
                ("releaseChannel".to_string(), json!("stable")),
                (
                    "TelemetryDeck.Error.id".to_string(),
                    json!("ImportObject.jsonDecode")
                ),
                (
                    "TelemetryDeck.Accessibility.isBoldTextEnabled".to_string(),
                    json!("true")
                )
            ]))
        );
    }

    #[test]
    fn secure_token_roundtrip_and_cloudflare_headers() {
        let secret = sha512_hex(&["unit-test-secret"]);
        let claims = json!({ "userId": "92807305-f74b-4e88-8ba9-c85688f7cc91", "role": "admin" });
        let tok = create_secure_token(&claims, &secret).expect("create token");
        let parsed = parse_secure_token(&tok, &secret).expect("parse token");
        assert_eq!(
            parsed.get("userId").and_then(|v| v.as_str()),
            Some("92807305-f74b-4e88-8ba9-c85688f7cc91")
        );

        let mut headers = HeaderMap::new();
        headers.insert("cf-ipcountry", HeaderValue::from_static("US"));
        headers.insert("cf-region-code", HeaderValue::from_static("WA"));
        headers.insert("cf-ipcity", HeaderValue::from_static("Seattle"));
        let (country, region, city) = extract_location_headers(&headers);
        assert_eq!(country.as_deref(), Some("US"));
        assert_eq!(region.as_deref(), Some("US-WA"));
        assert_eq!(city.as_deref(), Some("Seattle"));
    }

    #[test]
    fn fallback_os_icon_selects_matching_platform() {
        assert_eq!(
            fallback_os_icon("https://apps.apple.com/us/app/xpenshare/id6741827585"),
            "/images/os/ios.png"
        );
        assert_eq!(
            fallback_os_icon("https://apps.apple.com/app/id6741827585?mt=12"),
            "/images/os/mac-os.png"
        );
        assert_eq!(
            fallback_os_icon("https://play.google.com/store/apps/details?id=com.example.app"),
            "/images/os/android-os.png"
        );
    }

    #[tokio::test]
    async fn reverse_proxy_strips_chunked_transfer_encoding_cleanly() {
        let upstream_app = Router::new()
            .route(
                "/api/heartbeat",
                get(|| async { Json(json!({ "ok": true })) }),
            )
            .route(
                "/api/custom-fallback-test",
                post(|Json(body): Json<Value>| async move {
                    Json(json!({ "token": "tok-123", "echo": body })).into_response()
                }),
            )
            .route(
                "/redirect-test",
                get(|| async {
                    (
                        StatusCode::TEMPORARY_REDIRECT,
                        axum::response::AppendHeaders([
                            (header::LOCATION, "/login"),
                            (header::SET_COOKIE, "first=1"),
                            (header::SET_COOKIE, "second=2"),
                        ]),
                    )
                }),
            );
        let up_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let up_addr = up_listener.local_addr().unwrap();
        tokio::spawn(async move {
            axum::serve(up_listener, upstream_app).await.unwrap();
        });

        let state = AppState {
            db: None,
            http: reqwest::Client::new(),
            td_options: TdOptions::default(),
            node_upstream: Some((format!("http://{up_addr}"), node_client().unwrap())),
            static_root: PathBuf::from("."),
            icon_cache: Arc::new(RwLock::new(HashMap::new())),
        };
        let proxy_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let proxy_addr = proxy_listener.local_addr().unwrap();
        tokio::spawn(async move {
            axum::serve(proxy_listener, build_router(state))
                .await
                .unwrap();
        });

        let client = node_client().unwrap();
        let redirect = client
            .get(format!("http://{proxy_addr}/redirect-test"))
            .send()
            .await
            .unwrap();
        assert_eq!(redirect.status(), StatusCode::TEMPORARY_REDIRECT);
        assert_eq!(redirect.headers()[header::LOCATION], "/login");
        assert_eq!(
            redirect
                .headers()
                .get_all(header::SET_COOKIE)
                .iter()
                .count(),
            2
        );
        let hb = client
            .get(format!("http://{proxy_addr}/api/heartbeat"))
            .send()
            .await
            .unwrap();
        assert_eq!(hb.status(), StatusCode::OK);
        assert_eq!(
            hb.headers()
                .get("x-maap-server")
                .and_then(|v| v.to_str().ok()),
            Some("rust")
        );

        let login = client
            .post(format!("http://{proxy_addr}/api/custom-fallback-test"))
            .json(&json!({ "username": "admin", "password": "umami" }))
            .send()
            .await
            .unwrap();
        assert_eq!(login.status(), StatusCode::OK);
        let payload: Value = login.json().await.unwrap();
        assert_eq!(
            payload.get("token").and_then(|v| v.as_str()),
            Some("tok-123")
        );
    }

    #[tokio::test]
    async fn serves_static_app_routes_and_assets_when_node_is_severed() {
        let dir = std::env::temp_dir().join(format!("maap-static-test-{}", Uuid::new_v4()));
        tokio::fs::create_dir_all(dir.join(".next/server/app/(main)"))
            .await
            .unwrap();
        tokio::fs::create_dir_all(dir.join(".next/static/chunks"))
            .await
            .unwrap();
        tokio::fs::create_dir_all(dir.join("public/images/os"))
            .await
            .unwrap();

        tokio::fs::write(
            dir.join(".next/server/app/login.html"),
            "<!doctype html><html><head><title>Login | Maap</title></head><body><script src=\"/_next/static/chunks/app.js\"></script></body></html>",
        )
        .await
        .unwrap();
        tokio::fs::write(
            dir.join(".next/server/app/(main)/websites.html"),
            "<!doctype html><html><head><title>Websites | Maap</title></head><body>Maap SPA</body></html>",
        )
        .await
        .unwrap();
        tokio::fs::write(
            dir.join(".next/static/chunks/app.js"),
            "console.log('maap-static');",
        )
        .await
        .unwrap();
        tokio::fs::write(dir.join("public/images/os/ios.png"), b"\x89PNG\r\n\x1a\n")
            .await
            .unwrap();

        let state = AppState {
            db: None,
            http: reqwest::Client::new(),
            td_options: TdOptions::default(),
            node_upstream: None,
            static_root: dir.clone(),
            icon_cache: Arc::new(RwLock::new(HashMap::new())),
        };
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move {
            axum::serve(listener, build_router(state)).await.unwrap();
        });

        let client = reqwest::Client::new();

        // 1. Pre-rendered /login route served directly by Rust with Node severed
        let login_res = client
            .get(format!("http://{addr}/login"))
            .send()
            .await
            .unwrap();
        assert_eq!(login_res.status(), StatusCode::OK);
        assert_eq!(login_res.headers().get("x-maap-server").unwrap(), "rust");
        let login_html = login_res.text().await.unwrap();
        assert!(login_html.contains("Login | Maap"));

        // 2. Route-group /(main)/websites route & dynamic SPA fallback /websites/<uuid>
        for route in [
            "/websites",
            "/websites/cf80c54b-e250-4d04-ba0f-568c176ead2b",
        ] {
            let res = client
                .get(format!("http://{addr}{route}"))
                .send()
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::OK);
            assert_eq!(res.headers().get("x-maap-server").unwrap(), "rust");
            assert!(res.text().await.unwrap().contains("Websites | Maap"));
        }

        // 3. Immutable /_next/static chunk served by Rust
        let chunk_res = client
            .get(format!("http://{addr}/_next/static/chunks/app.js"))
            .send()
            .await
            .unwrap();
        assert_eq!(chunk_res.status(), StatusCode::OK);
        assert_eq!(chunk_res.headers().get("x-maap-server").unwrap(), "rust");
        assert_eq!(
            chunk_res.headers().get(header::CACHE_CONTROL).unwrap(),
            "public, max-age=31536000, immutable"
        );

        // 4. /app-icon 302 fallback followed all the way to /images/os/ios.png served by Rust
        let icon_res = client
            .get(format!(
                "http://{addr}/app-icon?url=https://apps.apple.com/app/id999999999"
            ))
            .send()
            .await
            .unwrap();
        assert_eq!(icon_res.status(), StatusCode::OK);
        assert_eq!(icon_res.headers().get("x-maap-server").unwrap(), "rust");
        assert_eq!(
            icon_res.bytes().await.unwrap().as_ref(),
            b"\x89PNG\r\n\x1a\n"
        );

        // 5. Next.js redirects mirrored in Rust when Node is severed (browser nav + RSC fetch)
        let no_redirect = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap();
        let team_id = "cf80c54b-e250-4d04-ba0f-568c176ead2b";
        for (from, to) in [
            ("/settings", "/settings/preferences"),
            ("/settings/", "/settings/preferences"),
            ("/admin", "/admin/users"),
            (
                &format!("/teams/{team_id}"),
                &format!("/teams/{team_id}/websites"),
            ),
            (
                &format!("/teams/{team_id}/settings"),
                &format!("/teams/{team_id}/settings/preferences"),
            ),
            (&format!("/teams/{team_id}/dashboard"), "/dashboard"),
            (
                &format!("/teams/{team_id}/dashboard/edit"),
                "/dashboard/edit",
            ),
        ] {
            let res = no_redirect
                .get(format!("http://{addr}{from}"))
                .send()
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::TEMPORARY_REDIRECT);
            assert_eq!(res.headers().get(header::LOCATION).unwrap(), to);
            assert_eq!(res.headers().get("x-maap-server").unwrap(), "rust");
        }
        let rsc_redirect = no_redirect
            .get(format!("http://{addr}/settings"))
            .header("rsc", "1")
            .send()
            .await
            .unwrap();
        assert_eq!(rsc_redirect.status(), StatusCode::TEMPORARY_REDIRECT);
        assert_eq!(
            rsc_redirect.headers().get(header::LOCATION).unwrap(),
            "/settings/preferences"
        );

        // 6. All settings sub-pages & dynamic settings shells serve HTML
        tokio::fs::create_dir_all(dir.join(".next/server/app/(main)/settings"))
            .await
            .unwrap();
        for slug in [
            "preferences",
            "profile",
            "teams",
            "security",
            "api-keys",
            "websites",
        ] {
            tokio::fs::write(
                dir.join(format!(".next/server/app/(main)/settings/{slug}.html")),
                format!("<!doctype html><html><head><title>{slug} | Maap</title></head></html>"),
            )
            .await
            .unwrap();
            for route in [
                format!("/settings/{slug}"),
                format!("/teams/{team_id}/settings/{slug}"),
            ] {
                let res = client
                    .get(format!("http://{addr}{route}"))
                    .send()
                    .await
                    .unwrap();
                assert_eq!(res.status(), StatusCode::OK, "{route}");
                assert_eq!(
                    res.headers().get(header::CONTENT_TYPE).unwrap(),
                    "text/html; charset=utf-8"
                );
                assert!(res
                    .text()
                    .await
                    .unwrap()
                    .contains(&format!("{slug} | Maap")));
            }
        }
        for dynamic_settings in [
            format!("/settings/teams/{team_id}"),
            format!("/settings/websites/{team_id}"),
            format!("/websites/{team_id}/settings"),
            format!("/websites/{team_id}/app-reports/settings"),
        ] {
            let res = client
                .get(format!("http://{addr}{dynamic_settings}"))
                .send()
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::OK, "{dynamic_settings}");
            assert_eq!(
                res.headers().get(header::CONTENT_TYPE).unwrap(),
                "text/html; charset=utf-8"
            );
            assert!(res.text().await.unwrap().contains("Websites | Maap"));
        }

        // 7. Unknown routes return text/plain 404 (prevents 0-byte download under nosniff)
        let not_found = client
            .get(format!("http://{addr}/does-not-exist"))
            .send()
            .await
            .unwrap();
        assert_eq!(not_found.status(), StatusCode::NOT_FOUND);
        assert_eq!(
            not_found.headers().get(header::CONTENT_TYPE).unwrap(),
            "text/plain; charset=utf-8"
        );

        let _ = tokio::fs::remove_dir_all(dir).await;
    }

    #[tokio::test]
    async fn gzip_middleware_compresses_large_compressible_responses_and_sets_vary() {
        use flate2::read::GzDecoder;
        use std::io::Read;

        let large_json = json!({
            "items": (0..100)
                .map(|i| json!({ "id": i, "label": "telemetry-overview-payload" }))
                .collect::<Vec<_>>()
        });
        let expected_json = serde_json::to_vec(&large_json).unwrap();
        assert!(expected_json.len() >= GZIP_MIN_BYTES);

        let large_js = "console.log('maap-bundle-chunk');\n".repeat(80);
        assert!(large_js.len() >= GZIP_MIN_BYTES);

        let large_png = vec![0x89u8; 4096];

        let dir = std::env::temp_dir().join(format!("maap-gzip-test-{}", Uuid::new_v4()));
        tokio::fs::create_dir_all(dir.join(".next/static/chunks"))
            .await
            .unwrap();
        tokio::fs::create_dir_all(dir.join("public/images"))
            .await
            .unwrap();
        tokio::fs::write(dir.join("public/script.js"), &large_js)
            .await
            .unwrap();
        tokio::fs::write(dir.join("public/images/large.png"), &large_png)
            .await
            .unwrap();

        let app_router = build_router(AppState {
            db: None,
            http: reqwest::Client::new(),
            td_options: TdOptions::default(),
            node_upstream: None,
            static_root: dir.clone(),
            icon_cache: Arc::new(RwLock::new(HashMap::new())),
        });

        // Configurable trackers still use runtime gzip.
        let js_res = app_router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/script.js")
                    .header(header::ACCEPT_ENCODING, "br, gzip")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(js_res.status(), StatusCode::OK);
        assert_eq!(js_res.headers()[header::CONTENT_ENCODING], "gzip");
        assert_eq!(js_res.headers()[header::VARY], "Accept-Encoding");
        let js_compressed = to_bytes(js_res.into_body(), 1024 * 1024).await.unwrap();
        assert!(js_compressed.len() < large_js.len());
        let mut js_decoded = String::new();
        GzDecoder::new(&js_compressed[..])
            .read_to_string(&mut js_decoded)
            .unwrap();
        assert_eq!(js_decoded, large_js);

        tokio::fs::write(dir.join(".next/static/chunks/bundle.js"), &large_js)
            .await
            .unwrap();
        for (accept, status) in [
            ("br, gzip", StatusCode::OK),
            ("*;q=0", StatusCode::NOT_ACCEPTABLE),
        ] {
            let res = app_router
                .clone()
                .oneshot(
                    Request::get("/_next/static/chunks/bundle.js")
                        .header(header::ACCEPT_ENCODING, accept)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(res.status(), status);
            assert!(!res.headers().contains_key(header::CONTENT_ENCODING));
            if status == StatusCode::OK {
                assert_eq!(to_bytes(res.into_body(), 10000).await.unwrap(), large_js);
            }
        }

        let css = dir.join(".next/static/chunks/bundle.css");
        tokio::fs::write(&css, "original").await.unwrap();
        tokio::fs::write(css.with_added_extension("br"), "brotli")
            .await
            .unwrap();
        tokio::fs::write(css.with_added_extension("gz"), "gzipped")
            .await
            .unwrap();
        for (accept, coding, expected) in [
            ("br, gzip", Some("br"), "brotli"),
            ("GZip;q=0.8, br;q=0.2", Some("gzip"), "gzipped"),
            ("br;q=0, *", Some("gzip"), "gzipped"),
            ("gzip;q=0.2, identity;q=1", None, "original"),
            ("br;q=0, gzip;q=0", None, "original"),
        ] {
            let res = app_router
                .clone()
                .oneshot(
                    Request::get("/_next/static/chunks/bundle.css")
                        .header(header::ACCEPT_ENCODING, accept)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(
                res.headers()[header::CONTENT_TYPE],
                "text/css; charset=utf-8"
            );
            assert_eq!(res.headers()[header::VARY], "Accept-Encoding");
            assert_eq!(
                res.headers()[header::CACHE_CONTROL],
                "public, max-age=31536000, immutable"
            );
            assert_eq!(
                res.headers()
                    .get(header::CONTENT_ENCODING)
                    .map(|v| v.to_str().unwrap()),
                coding
            );
            assert_eq!(to_bytes(res.into_body(), 100).await.unwrap(), expected);
        }

        // Small (<1KB) JSON response is not compressed but still carries Vary
        let small_res = app_router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/heartbeat")
                    .header(header::ACCEPT_ENCODING, "gzip")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(small_res.status(), StatusCode::OK);
        assert!(!small_res.headers().contains_key(header::CONTENT_ENCODING));
        assert_eq!(small_res.headers()[header::VARY], "Accept-Encoding");
        let small_body = to_bytes(small_res.into_body(), 1024).await.unwrap();
        assert_eq!(
            serde_json::from_slice::<Value>(&small_body).unwrap(),
            json!({ "ok": true })
        );

        // Binary image/png >=1KB is skipped
        let png_res = app_router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/images/large.png")
                    .header(header::ACCEPT_ENCODING, "gzip")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(png_res.status(), StatusCode::OK);
        assert!(!png_res.headers().contains_key(header::CONTENT_ENCODING));
        assert!(!png_res.headers().contains_key(header::VARY));
        assert_eq!(
            to_bytes(png_res.into_body(), 1024 * 1024)
                .await
                .unwrap()
                .as_ref(),
            large_png.as_slice()
        );

        // Missing Accept-Encoding, non-gzip, or gzip;q=0 skips compression while keeping Vary
        for accept in [
            None,
            Some("br, deflate"),
            Some("gzip;q=0"),
            Some("gzip; q=0.000"),
        ] {
            let mut req = Request::builder().uri("/script.js");
            if let Some(val) = accept {
                req = req.header(header::ACCEPT_ENCODING, val);
            }
            let res = app_router
                .clone()
                .oneshot(req.body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::OK);
            assert!(
                !res.headers().contains_key(header::CONTENT_ENCODING),
                "{accept:?}"
            );
            assert_eq!(res.headers()[header::VARY], "Accept-Encoding");
            assert_eq!(
                to_bytes(res.into_body(), 1024 * 1024)
                    .await
                    .unwrap()
                    .as_ref(),
                large_js.as_bytes()
            );
        }

        // >=1KB JSON compresses cleanly, respects HEAD, and avoids duplicating Vary
        let json_payload = large_json.clone();
        let json_router = Router::new()
            .route(
                "/large.json",
                get(move || {
                    let payload = json_payload.clone();
                    async move {
                        let mut res = Json(payload).into_response();
                        res.headers_mut()
                            .insert(header::VARY, HeaderValue::from_static("Accept-Encoding"));
                        res
                    }
                }),
            )
            .layer(middleware::from_fn(compress_response));

        let json_res = json_router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/large.json")
                    .header(header::ACCEPT_ENCODING, "gzip;q=0.8")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(json_res.status(), StatusCode::OK);
        assert_eq!(json_res.headers()[header::CONTENT_ENCODING], "gzip");
        assert_eq!(json_res.headers().get_all(header::VARY).iter().count(), 1);
        let json_compressed = to_bytes(json_res.into_body(), 1024 * 1024).await.unwrap();
        assert!(json_compressed.len() < expected_json.len());
        let mut json_decoded = Vec::new();
        GzDecoder::new(&json_compressed[..])
            .read_to_end(&mut json_decoded)
            .unwrap();
        assert_eq!(
            serde_json::from_slice::<Value>(&json_decoded).unwrap(),
            large_json
        );

        let head_res = json_router
            .oneshot(
                Request::builder()
                    .method(axum::http::Method::HEAD)
                    .uri("/large.json")
                    .header(header::ACCEPT_ENCODING, "gzip")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(head_res.status(), StatusCode::OK);
        assert!(!head_res.headers().contains_key(header::CONTENT_ENCODING));
        assert_eq!(head_res.headers().get_all(header::VARY).iter().count(), 1);

        let _ = tokio::fs::remove_dir_all(dir).await;
    }

    #[tokio::test]
    async fn gzip_stream_delivers_first_chunk_before_completion_and_propagates_errors() {
        use flate2::read::GzDecoder;
        use std::io::Read;
        let gate = Arc::new(tokio::sync::Notify::new());
        let ready = gate.clone();
        let router = Router::new()
            .route(
                "/rows",
                get(move || async move {
                    stream_json(move |tx| async move {
                        send_chunk(&tx, b"[1".to_vec()).await?;
                        ready.notified().await;
                        send_chunk(&tx, b",2]".to_vec()).await
                    })
                    .await
                }),
            )
            .layer(middleware::from_fn(compress_response));
        let req = Request::get("/rows")
            .header(header::ACCEPT_ENCODING, "gzip")
            .body(Body::empty())
            .unwrap();
        let (mut body, mut compressed) =
            tokio::time::timeout(std::time::Duration::from_secs(2), async {
                let res = router.oneshot(req).await.unwrap();
                assert_eq!(res.headers()[header::CONTENT_ENCODING], "gzip");
                let mut body = res.into_body().into_data_stream();
                let bytes = body.next().await.unwrap().unwrap().to_vec();
                (body, bytes)
            })
            .await
            .unwrap();
        gate.notify_one();
        while let Some(chunk) = body.next().await {
            compressed.extend(chunk.unwrap());
        }
        let mut decoded = String::new();
        GzDecoder::new(&compressed[..])
            .read_to_string(&mut decoded)
            .unwrap();
        assert_eq!(decoded, "[1,2]");
        let res = stream_json(|_| async { Err(std::io::Error::other("initial")) }).await;
        assert_eq!(res.status(), StatusCode::INTERNAL_SERVER_ERROR);
        let res = stream_json(|tx| async move {
            send_chunk(&tx, vec![b'[']).await?;
            Err(std::io::Error::other("late"))
        })
        .await;
        assert!(to_bytes(res.into_body(), 64).await.is_err());
    }

    #[tokio::test]
    async fn dropping_stream_releases_analytics_slot() {
        let slots = analytics_slots(1);
        let router = Router::new()
            .route("/rows", get(|Extension(slot): Extension<Arc<tokio::sync::OwnedSemaphorePermit>>| async move {
                stream_json(move |tx| async move {
                    let _slot = slot;
                    send_chunk(&tx, vec![b'[']).await?;
                    std::future::pending().await
                }).await
            }))
            .route_layer(middleware::from_fn_with_state(slots.clone(), limit_analytics));
        let res = router
            .oneshot(Request::get("/rows").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(slots.available_permits(), 0);
        drop(res);
        let _slot = tokio::time::timeout(std::time::Duration::from_secs(2), slots.acquire())
            .await
            .unwrap()
            .unwrap();
    }

    #[test]
    fn pool_size_defaults_to_ten_and_rejects_invalid_overrides() {
        assert_eq!(db_max_connections(None), Ok(10));
        assert_eq!(db_max_connections(Some("1".as_ref())), Ok(1));
        assert_eq!(db_max_connections(Some("10".as_ref())), Ok(10));
        for invalid in ["", "0", "-1", "11", "1.5", "abc"] {
            assert!(db_max_connections(Some(invalid.as_ref())).is_err());
        }
    }

    #[tokio::test]
    async fn latency_counts_fast_and_slow_requests_without_path_values() {
        let template = "/v2/namespace/{*test_namespace}";
        let router = Router::new()
            .route("/mcp", post(|| async { StatusCode::UNAUTHORIZED }))
            .route(
                template,
                post(|| async {
                    let mut res = StatusCode::OK.into_response();
                    res.extensions_mut()
                        .insert(collection::IngestionTiming("events=1".into()));
                    res
                }),
            )
            .layer(middleware::from_fn(record_server_timing));
        let mcp_before = LATENCIES
            .lock()
            .unwrap()
            .get("/mcp")
            .copied()
            .unwrap_or_default();
        let mcp = router
            .clone()
            .oneshot(Request::post("/mcp").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(mcp.status(), StatusCode::UNAUTHORIZED);
        assert!(!mcp.headers().contains_key(SERVER_TIMING_HEADER));
        for namespace in ["first", "second"] {
            let res = router
                .clone()
                .oneshot(
                    Request::post(format!("/v2/namespace/{namespace}?key=private"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert!(!res.headers().contains_key(SERVER_TIMING_HEADER));
        }
        record_latency(template, 30000.0);
        record_latency(template, 30001.0);
        let routes = LATENCIES.lock().unwrap();
        assert!(routes["/mcp"].iter().sum::<u64>() > mcp_before.iter().sum::<u64>());
        assert_eq!(routes[template].iter().sum::<u64>(), 4);
        assert_eq!(routes[template][LATENCY_MS.len() - 1], 1);
        assert_eq!(routes[template][LATENCY_MS.len()], 1);
    }

    #[test]
    fn route_history_survives_replacement_and_expires_only_old_histograms() {
        let dir = env::temp_dir().join(format!("maap-routes-{}", Uuid::new_v4()));
        let now = Utc.with_ymd_and_hms(2026, 12, 29, 12, 0, 0).unwrap();
        let routes = HashMap::from([("/v2/{*namespace}".to_owned(), [1; 16])]);
        for days in [8, 7, 0, 0] {
            archive_latencies(&dir, now - chrono::Duration::days(days), &routes).unwrap();
        }
        assert!(!dir.join("routes-2026-12-21.jsonl").exists());
        assert!(dir.join("routes-2026-12-22.jsonl").exists());
        let path = dir.join("routes-2026-12-29.jsonl");
        let log = std::fs::read_to_string(&path).unwrap();
        assert_eq!(log.lines().count(), 2);
        for line in log.lines() {
            assert_eq!(
                serde_json::from_str::<Value>(line).unwrap(),
                json!([now, routes])
            );
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(dir.metadata().unwrap().permissions().mode() & 0o777, 0o700);
            assert_eq!(path.metadata().unwrap().permissions().mode() & 0o777, 0o600);
        }
        std::fs::File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_len(32 * 1024 * 1024)
            .unwrap();
        assert!(archive_latencies(&dir, now, &routes).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn server_timing_middleware_scopes_to_api_and_preserves_handler_entries() {
        let dir = std::env::temp_dir().join(format!("maap-timing-test-{}", Uuid::new_v4()));
        tokio::fs::create_dir_all(dir.join(".next/static/chunks"))
            .await
            .unwrap();
        tokio::fs::write(dir.join(".next/static/chunks/app.js"), "console.log(1);")
            .await
            .unwrap();

        let app_router = build_router(AppState {
            db: None,
            http: reqwest::Client::new(),
            td_options: TdOptions::default(),
            node_upstream: None,
            static_root: dir.clone(),
            icon_cache: Arc::new(RwLock::new(HashMap::new())),
        });

        let hb_res = app_router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/heartbeat")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(hb_res.status(), StatusCode::OK);
        let hb_timing = hb_res
            .headers()
            .get(SERVER_TIMING_HEADER)
            .and_then(|v| v.to_str().ok())
            .expect("heartbeat should include Server-Timing");
        let hb_dur = hb_timing
            .strip_prefix("total;dur=")
            .and_then(|s| s.parse::<f64>().ok())
            .expect("total;dur should be numeric");
        assert!(hb_dur >= 0.0);

        let static_res = app_router
            .oneshot(
                Request::builder()
                    .uri("/_next/static/chunks/app.js")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(static_res.status(), StatusCode::OK);
        assert!(!static_res.headers().contains_key(SERVER_TIMING_HEADER));

        let phased_router = Router::new()
            .route(
                "/api/phased",
                get(|| async {
                    let mut res = StatusCode::OK.into_response();
                    res.headers_mut().insert(
                        SERVER_TIMING_HEADER,
                        HeaderValue::from_static("auth;dur=1.2, summary;dur=14.3"),
                    );
                    res
                }),
            )
            .layer(middleware::from_fn(compress_response))
            .layer(middleware::from_fn(record_server_timing));

        let phased_res = phased_router
            .oneshot(
                Request::builder()
                    .uri("/api/phased")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(phased_res.status(), StatusCode::OK);
        assert_eq!(
            phased_res
                .headers()
                .get_all(SERVER_TIMING_HEADER)
                .iter()
                .count(),
            1
        );
        let phased_timing = phased_res.headers()[SERVER_TIMING_HEADER].to_str().unwrap();
        let phased_total = phased_timing
            .strip_prefix("auth;dur=1.2, summary;dur=14.3, total;dur=")
            .and_then(|s| s.parse::<f64>().ok())
            .expect("phased timing should preserve entries and append numeric total;dur");
        assert!(phased_total >= 0.0);

        assert_eq!(parse_slow_request_ms(None), DEFAULT_SLOW_REQUEST_MS);
        assert_eq!(parse_slow_request_ms(Some("0")), 0);
        assert_eq!(parse_slow_request_ms(Some(" 350 ")), 350);
        assert_eq!(parse_slow_request_ms(Some("nope")), DEFAULT_SLOW_REQUEST_MS);

        let _ = tokio::fs::remove_dir_all(dir).await;
    }
}
