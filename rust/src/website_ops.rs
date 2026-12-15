use crate::{
    access::{website_pool, Access},
    check_bearer_auth, error_response, json_response, metrics, send_chunk, status_response,
    stream_json, AnalyticsSlot, AppState, JsonChunks, CHUNK_BYTES,
};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::Response,
    routing::post,
    Json, Router,
};
use base64::{engine::general_purpose::STANDARD, write::EncoderWriter};
use serde::Deserialize;
use serde_json::Value;
use sqlx::{PgPool, Postgres, QueryBuilder, Row};
use std::{
    collections::HashMap,
    io::{self, Write},
    sync::Mutex,
};
use tokio_stream::StreamExt;
use uuid::Uuid;
use zip::{write::SimpleFileOptions, ZipWriter};

pub(super) fn register_routes(router: Router<AppState>) -> Router<AppState> {
    router.route("/api/websites/{website_id}/transfer", post(transfer))
}

fn csv_cell(s: &str) -> String {
    let s = if s.starts_with(['=', '+', '-', '@', '\t', '\r']) {
        format!("'{s}")
    } else {
        s.into()
    };
    if s.contains([',', '"', '\r', '\n']) {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s
    }
}

pub(super) async fn export(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Query(mut params): Query<HashMap<String, String>>,
    headers: HeaderMap,
    slot: AnalyticsSlot,
) -> Response {
    if let Err(r) = website_pool(&state, &headers, id, Access::Read).await {
        return r;
    }
    let (pool, range, audience) =
        match metrics::authorized_metrics(&state, id, &mut params, &headers).await {
            Ok(scope) => scope,
            Err(response) => return response,
        };
    let mut files = Vec::new();
    for (name, kind) in [
        ("events", "event"),
        ("pages", "path"),
        ("referrers", "referrer"),
        ("browsers", "browser"),
        ("os", "os"),
        ("devices", "device"),
        ("countries", "country"),
    ] {
        match metrics::metric_query(id, range, kind, &params, &audience) {
            Ok(query) => files.push((name, query)),
            Err(response) => return response,
        }
    }
    stream_json(move |tx| async move {
        let _slot = slot;
        write_export(&pool, files, tx).await
    })
    .await
}

// The ZIP and base64 writers hold the sink for the entire archive. Drain it
// between rows so backpressure never blocks a Tokio worker thread.
struct Output(Mutex<Vec<u8>>);

impl Write for &Output {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0.lock().unwrap().write(bytes)
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

async fn write_export(
    pool: &PgPool,
    files: Vec<(&str, QueryBuilder<'static, Postgres>)>,
    tx: JsonChunks,
) -> io::Result<()> {
    let output = Output(Mutex::new(br#"{"zip":""#.to_vec()));
    let mut zip = ZipWriter::new_stream(EncoderWriter::new(&output, &STANDARD));
    let mut scratch = Vec::new();
    for (name, mut query) in files {
        zip.start_file(
            format!("{name}.csv"),
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored),
        )?;
        let mut rows = query.build().fetch(pool);
        let mut bytes = 2; // Preserve the old 4 MiB JSON limit per metric, including brackets.
        while let Some(row) = rows.next().await {
            let row = row.map_err(io::Error::other)?;
            let value = metrics::MetricRow::read(&row).map_err(io::Error::other)?;
            scratch.clear();
            serde_json::to_writer(&mut scratch, &value)?;
            if bytes == 2 {
                zip.write_all(b"x,y")?;
            } else {
                bytes += 1;
            }
            bytes += scratch.len();
            if bytes > 4 * 1024 * 1024 {
                return Err(io::Error::other("Export metric exceeded 4 MiB"));
            }
            write!(zip, "\r\n{},{}", csv_cell(value.x.unwrap_or("")), value.y)?;
            if output.0.lock().unwrap().len() >= CHUNK_BYTES {
                let chunk = std::mem::take(&mut *output.0.lock().unwrap());
                send_chunk(&tx, chunk).await?;
            }
        }
    }
    zip.finish()?.into_inner().finish()?;
    let mut last = output.0.into_inner().unwrap();
    last.extend_from_slice(br#""}"#);
    send_chunk(&tx, last).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;
    use std::io::{Cursor, Read};

    #[tokio::test]
    async fn export_stream_round_trips_csv_across_chunks_and_rejects_oversized_metrics() {
        let Ok(url) = std::env::var("MAAP_PROPERTIES_TEST_DATABASE_URL") else {
            return;
        };
        let pool = PgPool::connect(&url).await.unwrap();
        let db = pool.clone();
        let files = vec![
            ("empty", QueryBuilder::new("SELECT 1 WHERE false")),
            (
                "pages",
                QueryBuilder::new(
                    r#"SELECT '=a,"b"'::text AS x, i::bigint AS y FROM generate_series(1, 5000) i"#,
                ),
            ),
        ];
        let res = stream_json(move |tx| async move { write_export(&db, files, tx).await }).await;
        let mut chunks = res.into_body().into_data_stream();
        let mut bytes = chunks.next().await.unwrap().unwrap().to_vec();
        assert!(!bytes.ends_with(b"}"));
        while let Some(chunk) = chunks.next().await {
            bytes.extend(chunk.unwrap());
        }
        let response: Value = serde_json::from_slice(&bytes).unwrap();
        let data = STANDARD.decode(response["zip"].as_str().unwrap()).unwrap();
        let mut archive = zip::ZipArchive::new(Cursor::new(data)).unwrap();
        assert_eq!(archive.by_name("empty.csv").unwrap().size(), 0);
        let mut csv = String::new();
        archive
            .by_name("pages.csv")
            .unwrap()
            .read_to_string(&mut csv)
            .unwrap();
        assert!(csv.starts_with("x,y\r\n\"'=a,\"\"b\"\"\",1\r\n"));
        assert!(csv.ends_with(",5000"));
        let files = vec![(
            "pages",
            QueryBuilder::new(
                "SELECT repeat('x',500) AS x, i::bigint AS y FROM generate_series(1, 8500) i",
            ),
        )];
        let res = stream_json(move |tx| async move { write_export(&pool, files, tx).await }).await;
        let mut chunks = res.into_body().into_data_stream();
        while let Some(chunk) = chunks.next().await {
            if let Err(error) = chunk {
                assert!(error.to_string().contains("4 MiB"));
                return;
            }
        }
        panic!("oversized export completed");
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Target {
    user_id: Option<Uuid>,
    team_id: Option<Uuid>,
}

async fn transfer(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    let pool = match website_pool(&state, &headers, id, Access::Write).await {
        Ok(p) => p,
        Err(r) => return r,
    };
    let Some((viewer, role)) = check_bearer_auth(&pool, &headers, "/api/websites").await else {
        return status_response(StatusCode::UNAUTHORIZED);
    };
    let Ok(target) = serde_json::from_value::<Target>(body) else {
        return status_response(StatusCode::BAD_REQUEST);
    };
    let (to_user, to_team) = match (target.user_id, target.team_id) {
        (Some(user), _) => (Some(user), None),
        (None, Some(team)) => (None, Some(team)),
        _ => return status_response(StatusCode::BAD_REQUEST),
    };
    let mut tx = match pool.begin().await {
        Ok(tx) => tx,
        Err(e) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    };
    let current = match sqlx::query(
        "SELECT user_id,team_id FROM website WHERE website_id=$1 AND deleted_at IS NULL FOR UPDATE",
    )
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    {
        Ok(Some(r)) => r,
        Ok(None) => return status_response(StatusCode::NOT_FOUND),
        Err(e) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    };
    let (user, team): (Option<Uuid>, Option<Uuid>) =
        (current.get("user_id"), current.get("team_id"));
    let allowed=sqlx::query_scalar::<_,bool>(r#"SELECT CASE WHEN $1::uuid IS NOT NULL THEN
      EXISTS (SELECT 1 FROM "user" WHERE user_id=$1 AND deleted_at IS NULL)
      AND ($6 OR ($1=$5 AND EXISTS(SELECT 1 FROM team_user WHERE team_id=$4 AND user_id=$5 AND role='team-owner')))
      ELSE EXISTS (SELECT 1 FROM team WHERE team_id=$2 AND deleted_at IS NULL)
      AND ($6 OR ($3=$5 AND EXISTS(SELECT 1 FROM team_user WHERE team_id=$2 AND user_id=$5 AND role IN ('team-owner','team-manager')))) END"#)
        .bind(to_user).bind(to_team).bind(user).bind(team).bind(viewer).bind(role=="admin").fetch_one(&mut *tx).await;
    match allowed {
        Ok(true) => (),
        Ok(false) => return status_response(StatusCode::UNAUTHORIZED),
        Err(e) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
    let result:Result<String,sqlx::Error>=async{
        sqlx::query("UPDATE board SET user_id=$1,team_id=$2,updated_at=now() WHERE type='website' AND parameters->>'websiteId'=$3 AND user_id IS NOT DISTINCT FROM $4 AND team_id IS NOT DISTINCT FROM $5").bind(to_user).bind(to_team).bind(id.to_string()).bind(user).bind(team).execute(&mut *tx).await?;
        let row=sqlx::query_scalar("WITH updated AS (UPDATE website SET user_id=$1,team_id=$2,updated_at=now() WHERE website_id=$3 RETURNING *) SELECT jsonb_build_object('id',website_id,'userId',user_id,'teamId',team_id,'domain',domain,'name',name,'createdAt',created_at,'createdBy',created_by,'updatedAt',updated_at,'resetAt',reset_at,'deletedAt',deleted_at,'recorderEnabled',recorder_enabled,'replayConfig',replay_config)::text FROM updated").bind(to_user).bind(to_team).bind(id).fetch_one(&mut *tx).await?;
        tx.commit().await?;
        Ok(row)
    }.await;
    match result {
        Ok(s) => match serde_json::from_str(&s) {
            Ok(v) => json_response(v),
            Err(_) => status_response(StatusCode::INTERNAL_SERVER_ERROR),
        },
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}
