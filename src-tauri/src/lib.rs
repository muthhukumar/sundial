use rusqlite::{Connection, ErrorCode, OpenFlags};
use serde::Serialize;
use std::path::PathBuf;
use std::process::Command;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// Seconds between the Unix epoch (1970-01-01) and the Apple reference date (2001-01-01).
const APPLE_EPOCH_OFFSET_SECS: f64 = 978_307_200.0;
const USAGE_STREAM: &str = "/app/usage";
const FDA_SETTINGS_URL: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles";

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UsageEvent {
    pub start: i64,
    pub end: i64,
    pub app: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageSnapshot {
    pub events: Vec<UsageEvent>,
    pub now_ms: i64,
    pub generated_at_ms: i64,
    pub source_path: String,
    pub db_modified_ms: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadError {
    pub code: String,
    pub message: String,
    pub detail: Option<String>,
}

impl LoadError {
    fn new(code: &str, message: &str, detail: Option<String>) -> Self {
        Self {
            code: code.to_string(),
            message: message.to_string(),
            detail,
        }
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn apple_secs_to_ms(secs: f64) -> i64 {
    ((secs + APPLE_EPOCH_OFFSET_SECS) * 1000.0).round() as i64
}

fn knowledge_db_path() -> PathBuf {
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    home.join("Library")
        .join("Application Support")
        .join("Knowledge")
        .join("knowledgeC.db")
}

fn classify_open_error(path: &std::path::Path, err: &rusqlite::Error) -> LoadError {
    let detail = err.to_string();
    let lower = detail.to_lowercase();
    let permission = match err {
        rusqlite::Error::SqliteFailure(e, _) => {
            e.extended_code == 23 // SQLITE_AUTH
                || e.code == ErrorCode::AuthorizationForStatementDenied
                || e.code == ErrorCode::OperationInterrupted && lower.contains("permission")
                || (e.code == ErrorCode::CannotOpen && path.exists())
        }
        _ => false,
    };
    if permission || lower.contains("authorization denied") || lower.contains("operation not permitted") {
        return LoadError::new(
            "permission_denied",
            "Sundial doesn't have permission to read Screen Time yet.",
            Some("macOS denied access to the local Screen Time ledger. Turn on Sundial in Full Disk Access, then check again.".to_string()),
        );
    }
    if !path.exists() || matches!(err, rusqlite::Error::SqliteFailure(e, _) if e.code == ErrorCode::CannotOpen) {
        return LoadError::new(
            "not_found",
            "Sundial couldn't find the Screen Time ledger on this Mac.",
            Some(format!("Looked for {}", path.display())),
        );
    }
    LoadError::new(
        "database_error",
        "Sundial couldn't read the Screen Time ledger right now.",
        Some(detail),
    )
}

fn read_usage_from(path: &std::path::Path) -> Result<Vec<UsageEvent>, LoadError> {
    if !path.exists() {
        return Err(LoadError::new(
            "not_found",
            "Sundial couldn't find the Screen Time ledger on this Mac.",
            Some(format!("Looked for {}", path.display())),
        ));
    }
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    let conn = Connection::open_with_flags(path, flags).map_err(|e| classify_open_error(path, &e))?;
    let _ = conn.busy_timeout(Duration::from_millis(1500));
    let mut stmt = conn
        .prepare(
            "SELECT ZSTARTDATE, ZENDDATE, ZVALUESTRING
             FROM ZOBJECT
             WHERE ZSTREAMNAME = ?1
               AND ZVALUESTRING IS NOT NULL
               AND ZSTARTDATE IS NOT NULL
               AND ZENDDATE IS NOT NULL
               AND ZENDDATE > ZSTARTDATE
             ORDER BY ZSTARTDATE",
        )
        .map_err(|e| classify_open_error(path, &e))?;
    let rows = stmt
        .query_map([USAGE_STREAM], |row| {
            let start: f64 = row.get(0)?;
            let end: f64 = row.get(1)?;
            let app: String = row.get(2)?;
            Ok((start, end, app))
        })
        .map_err(|e| classify_open_error(path, &e))?;

    let mut events = Vec::new();
    for row in rows {
        let (start_secs, end_secs, app) = row.map_err(|e| classify_open_error(path, &e))?;
        if !start_secs.is_finite() || !end_secs.is_finite() || end_secs <= start_secs || app.is_empty() {
            continue;
        }
        events.push(UsageEvent {
            start: apple_secs_to_ms(start_secs),
            end: apple_secs_to_ms(end_secs),
            app,
        });
    }
    Ok(events)
}

#[tauri::command]
fn load_usage() -> Result<UsageSnapshot, LoadError> {
    let path = std::env::var_os("SUNDIAL_KNOWLEDGE_DB")
        .map(PathBuf::from)
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(knowledge_db_path);
    let events = read_usage_from(&path)?;
    let modified = std::fs::metadata(&path)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64);
    let now = now_ms();
    Ok(UsageSnapshot {
        events,
        now_ms: now,
        generated_at_ms: now,
        source_path: path.to_string_lossy().to_string(),
        db_modified_ms: modified,
    })
}

#[tauri::command]
fn open_full_disk_access() -> Result<(), String> {
    let status = Command::new("/usr/bin/open")
        .arg(FDA_SETTINGS_URL)
        .status()
        .map_err(|e| format!("Couldn't open System Settings: {e}"))?;
    if status.success() {
        Ok(())
    } else {
        Err("System Settings didn't open. Open Privacy & Security → Full Disk Access yourself.".to_string())
    }
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![load_usage, open_full_disk_access])
        .run(tauri::generate_context!())
        .expect("error while running Sundial");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_apple_epoch_to_unix_millis() {
        assert_eq!(apple_secs_to_ms(0.0), 978_307_200_000);
        assert_eq!(apple_secs_to_ms(819_296_188.0), 1_797_603_388_000);
    }

    #[test]
    fn missing_database_is_not_found() {
        let path = std::env::temp_dir().join("sundial-no-such-knowledgeC.db");
        let err = read_usage_from(&path).unwrap_err();
        assert_eq!(err.code, "not_found");
    }

    #[test]
    fn reads_real_usage_rows_and_drops_empty_events() {
        let dir = std::env::temp_dir().join(format!("sundial-test-{}", now_ms()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("knowledgeC.db");
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch(
            "CREATE TABLE ZOBJECT (ZSTARTDATE REAL, ZENDDATE REAL, ZVALUESTRING TEXT, ZSTREAMNAME TEXT);
             INSERT INTO ZOBJECT VALUES (100.0, 130.0, 'org.mozilla.firefox', '/app/usage');
             INSERT INTO ZOBJECT VALUES (130.0, 130.0, 'com.apple.finder', '/app/usage');
             INSERT INTO ZOBJECT VALUES (140.0, 170.0, 'com.apple.finder', '/other/stream');
             INSERT INTO ZOBJECT VALUES (200.0, 260.0, 'com.superlogical.rex', '/app/usage');",
        )
        .unwrap();
        drop(conn);
        let events = read_usage_from(&path).unwrap();
        assert_eq!(events.len(), 2);
        assert_eq!(events[0].app, "org.mozilla.firefox");
        assert_eq!(events[0].end - events[0].start, 30_000);
        assert_eq!(events[1].app, "com.superlogical.rex");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
