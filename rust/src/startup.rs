use std::{fs, io, path::Path};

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
