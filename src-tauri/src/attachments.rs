use base64::Engine;
use std::path::Path;
use std::process::Command;

const INVALID_NAME_CHARS: [char; 9] = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];

fn sanitize_file_name(name: &str, fallback: &str) -> String {
    let raw = Path::new(name)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(fallback);
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_control() || INVALID_NAME_CHARS.contains(&c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let cleaned = cleaned.trim().trim_matches('.').to_string();
    if cleaned.is_empty() {
        fallback.to_string()
    } else {
        cleaned
    }
}

fn unique_path(dir: &Path, file_name: &str) -> std::path::PathBuf {
    let mut candidate = file_name.to_string();
    if !dir.join(&candidate).exists() {
        return dir.join(candidate);
    }
    let path = Path::new(file_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let ext = path.extension().and_then(|s| s.to_str());
    let mut index = 1u32;
    loop {
        candidate = match ext {
            Some(ext) => format!("{stem}-{index}.{ext}"),
            None => format!("{stem}-{index}"),
        };
        if !dir.join(&candidate).exists() {
            return dir.join(candidate);
        }
        index += 1;
    }
}

fn verify_folder(folder: &str, default: &str) -> Result<String, String> {
    let folder = folder.trim();
    let folder = if folder.is_empty() { default } else { folder };
    if folder.contains("..")
        || folder.starts_with('/')
        || folder.starts_with('\\')
        || folder.contains(':')
    {
        return Err("附件目录不合法".into());
    }
    Ok(folder.to_string())
}

/// Save a base64-encoded image (e.g. pasted from clipboard) under <base_dir>/<folder>.
/// Returns the relative path in POSIX form, e.g. assets/image-1.png.
#[tauri::command]
pub fn save_attachment(
    base_dir: String,
    folder: String,
    file_name: String,
    data_base64: String,
) -> Result<String, String> {
    let folder = verify_folder(&folder, "assets")?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("附件数据解析失败：{e}"))?;
    let clean_name = sanitize_file_name(&file_name, "image.png");
    let dir = Path::new(&base_dir).join(&folder);
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建附件目录失败：{e}"))?;
    let target = unique_path(&dir, &clean_name);
    std::fs::write(&target, bytes).map_err(|e| format!("保存附件失败：{e}"))?;
    let saved_name = target
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(&clean_name);
    Ok(format!("{folder}/{saved_name}"))
}

/// Copy a local image into <base_dir>/<folder> and return its POSIX relative path.
#[tauri::command]
pub fn copy_attachment(
    base_dir: String,
    folder: String,
    source_path: String,
) -> Result<String, String> {
    let folder = verify_folder(&folder, "assets")?;
    let src = Path::new(&source_path);
    if !src.is_file() {
        return Err("图片文件不存在".into());
    }
    let fallback = "image.png";
    let file_name = src
        .file_name()
        .and_then(|s| s.to_str())
        .map(|s| sanitize_file_name(s, fallback))
        .unwrap_or_else(|| fallback.to_string());
    let dir = Path::new(&base_dir).join(&folder);
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建附件目录失败：{e}"))?;
    let target = unique_path(&dir, &file_name);
    std::fs::copy(src, &target).map_err(|e| format!("复制图片失败：{e}"))?;
    let saved_name = target
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(&file_name);
    Ok(format!("{folder}/{saved_name}"))
}

/// Open a URL in the system default browser.
#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    let url = url.trim();
    if !(url.starts_with("http://") || url.starts_with("https://") || url.starts_with("mailto:")) {
        return Err("仅支持打开 http/https/mailto 链接".into());
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn()
            .map_err(|e| format!("打开链接失败：{e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(url)
            .spawn()
            .map_err(|e| format!("打开链接失败：{e}"))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|e| format!("打开链接失败：{e}"))?;
    }
    Ok(())
}

/// Reveal a file (selected) or open a folder in the system file manager.
#[tauri::command]
pub fn reveal_in_folder(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在".into());
    }
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("explorer");
        if target.is_dir() {
            cmd.arg(target);
        } else {
            cmd.arg(format!("/select,{}", target.to_string_lossy()));
        }
        cmd.spawn().map_err(|e| format!("打开文件夹失败：{e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        let mut cmd = Command::new("open");
        if target.is_dir() {
            cmd.arg(target);
        } else {
            cmd.arg("-R").arg(target);
        }
        cmd.spawn().map_err(|e| format!("打开文件夹失败：{e}"))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let dir = if target.is_dir() {
            target.to_path_buf()
        } else {
            target.parent().map(|p| p.to_path_buf()).unwrap_or_default()
        };
        Command::new("xdg-open")
            .arg(dir)
            .spawn()
            .map_err(|e| format!("打开文件夹失败：{e}"))?;
    }
    Ok(())
}
