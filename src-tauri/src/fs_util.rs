use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};

static TEMP_SEQ: AtomicU64 = AtomicU64::new(0);

/// Atomically write bytes to a file by writing a sibling temp file first and renaming over the target.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    write_atomic_with_mode(path, bytes, None)
}

/// Atomically write bytes, preserving existing target permissions or applying a Unix mode for new files.
pub fn write_atomic_with_mode(path: &Path, bytes: &[u8], unix_mode: Option<u32>) -> Result<(), String> {
    let _ = unix_mode;
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目录失败：{e}"))?;
        }
    }
    let dir = path.parent().unwrap_or_else(|| Path::new("."));
    let seq = TEMP_SEQ.fetch_add(1, Ordering::Relaxed);
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("file");
    let tmp_path = dir.join(format!(".{file_name}-{}-{seq}.tmp", std::process::id()));

    let write_result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&tmp_path)
            .map_err(|e| format!("创建临时文件失败：{e}"))?;
        file.write_all(bytes).map_err(|e| format!("写入临时文件失败：{e}"))?;
        file.flush().map_err(|e| format!("刷新临时文件失败：{e}"))?;
        drop(file);
        if let Ok(existing) = fs::metadata(path) {
            fs::set_permissions(&tmp_path, existing.permissions())
                .map_err(|e| format!("保留目标文件权限失败：{e}"))?;
        } else {
            #[cfg(unix)]
            if let Some(mode) = unix_mode {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(&tmp_path, fs::Permissions::from_mode(mode))
                    .map_err(|e| format!("设置临时文件权限失败：{e}"))?;
            }
        }
        fs::rename(&tmp_path, path).map_err(|e| format!("替换目标文件失败：{e}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&tmp_path);
    }
    write_result
}

#[cfg(test)]
mod tests {
    use super::write_atomic;
    use std::fs;

    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("ot-fsutil-{tag}-{}-{nanos}", std::process::id()))
    }

    #[test]
    fn write_atomic_creates_and_replaces_file_without_leaving_tmp() {
        let dir = temp_dir("atomic");
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("note.md");
        write_atomic(&file, b"first version").unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "first version");
        write_atomic(&file, b"second longer version").unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "second longer version");
        let leftovers: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
            .collect();
        assert!(leftovers.is_empty(), "temporary files were left behind");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn write_atomic_reports_error_for_missing_parent_target_directory_file_conflict() {
        let dir = temp_dir("err");
        fs::create_dir_all(&dir).unwrap();
        let blocker = dir.join("blocker");
        fs::write(&blocker, b"file").unwrap();
        let bad_target = blocker.join("child.md");
        assert!(write_atomic(&bad_target, b"data").is_err());
        let _ = fs::remove_dir_all(&dir);
    }
}