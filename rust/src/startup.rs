use sha2::{Digest, Sha256};
use sqlx::{postgres::PgPoolOptions, PgPool};
use std::{fs, io, path::Path, time::Duration};

fn check_version(version: &str) -> Result<(), &'static str> {
    match version.parse::<u32>() {
        Ok(120014..) => Ok(()),
        Ok(_) => Err(
            "Database version is not compatible. Please upgrade to PostgreSQL 12.14 or greater.",
        ),
        Err(_) => Err("Unable to determine database version."),
    }
}

pub async fn database(max_connections: u32) -> Result<PgPool, Box<dyn std::error::Error>> {
    let url = std::env::var("DATABASE_URL")
        .ok()
        .filter(|url| !url.trim().is_empty())
        .ok_or("DATABASE_URL is not defined.")?;
    let pool = PgPoolOptions::new()
        .max_connections(max_connections)
        .connect(&url)
        .await
        .map_err(|error| format!("Unable to connect to the database: {error}"))?;
    if !std::env::var_os("SKIP_DB_CHECK").is_some_and(|v| !v.is_empty()) {
        let version: String = sqlx::query_scalar("SHOW server_version_num")
            .fetch_one(&pool)
            .await
            .map_err(|error| format!("Unable to determine database version: {error}"))?;
        check_version(&version)?;
    }
    Ok(pool)
}

// Fontshare permits self-hosting but not redistribution in the image.
const FONT_URL: &str = "https://cdn.fontshare.com/wf/NWBQYJIM7GCZ5XWD7D26ARB3VDY55ZRT/K63EV2KZIGKLE7RANQ2U42S6SVHU5RJ7/X6XYTKIVDUW7GZTZPZNN4EUM5KH54KHF.woff2";
const FONT_SHA256: &str = "e739aff9b4d02c264341d6d4872edcda28e79373aeda936f659566a1cd3eb47f";

pub async fn ensure_font(
    root: &Path,
    http: &reqwest::Client,
) -> Result<(), Box<dyn std::error::Error>> {
    let path = root.join("public/fonts/satoshi-variable.woff2");
    match fs::read(&path) {
        Ok(bytes) if hex::encode(Sha256::digest(&bytes)) == FONT_SHA256 => return Ok(()),
        Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error.into()),
        _ => {}
    }
    let response = http
        .get(FONT_URL)
        .timeout(Duration::from_secs(10))
        .send()
        .await?
        .error_for_status()?;
    let bytes = response.bytes().await?;
    install_font(&path, &bytes, FONT_SHA256)?;
    Ok(())
}

fn install_font(path: &Path, bytes: &[u8], checksum: &str) -> io::Result<()> {
    if hex::encode(Sha256::digest(bytes)) != checksum {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Unexpected Satoshi font checksum",
        ));
    }
    let temp = path.with_added_extension(format!("{}.tmp", uuid::Uuid::new_v4()));
    let result = fs::write(&temp, bytes).and_then(|_| fs::rename(&temp, path));
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result
}

pub fn tracker(root: &Path, endpoint: &str) -> io::Result<Option<(String, String)>> {
    let path = format!("/{}", endpoint.trim_start_matches('/'));
    if endpoint.is_empty() || path == "/api/send" {
        return Ok(None);
    }
    // The tracker interpolates this path directly into a JavaScript template literal.
    if path == "/"
        || !path
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"/-._~%+&$=,@!".contains(&b))
        || path.split('/').any(|part| matches!(part, "." | ".."))
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "COLLECT_API_ENDPOINT must be a URL path",
        ));
    }
    let source = fs::read_to_string(root.join("public/script.js"))?;
    let script = source.replace("/api/send", &path);
    Ok(Some((path, script)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn database_version_check_enforces_the_documented_postgres_minimum() {
        assert!(check_version("").is_err());
        assert!(check_version("9.4").is_err());
        assert!(check_version("120013").is_err());
        assert!(check_version("120014").is_ok());
        assert!(check_version("160000").is_ok());
    }

    #[test]
    fn font_replacement_requires_verified_bytes() {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        fs::write(&path, "existing").unwrap();
        assert_eq!(
            install_font(&path, b"invalid", FONT_SHA256)
                .unwrap_err()
                .kind(),
            io::ErrorKind::InvalidData
        );
        assert_eq!(fs::read(&path).unwrap(), b"existing");
        install_font(&path, b"new", &hex::encode(Sha256::digest(b"new"))).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"new");
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn tracker_customizes_only_the_in_memory_copy() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        assert_eq!(tracker(&root, "").unwrap(), None);
        assert_eq!(tracker(&root, "api/send").unwrap(), None);
        assert!(tracker(&root, "/${alert()}").is_err());
        fs::create_dir_all(root.join("public")).unwrap();
        let file = root.join("public/script.js");
        fs::write(&file, "`${host}/api/send`").unwrap();
        let (path, script) = tracker(&root, "metrics/collect").unwrap().unwrap();
        assert_eq!(path, "/metrics/collect");
        assert_eq!(script, "`${host}/metrics/collect`");
        assert_eq!(fs::read_to_string(file).unwrap(), "`${host}/api/send`");
        fs::remove_dir_all(root).unwrap();
    }
}
