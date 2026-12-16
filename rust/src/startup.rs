use sqlx::{postgres::PgPoolOptions, PgPool};
use std::{fs, io, path::Path};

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
