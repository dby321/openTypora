use std::path::Path;

use tauri::command;

/// Read a Markdown file from an absolute path chosen by the user.
#[command]
fn open_markdown(path: String) -> Result<String, String> {
    let path = Path::new(&path);
    match path.extension().and_then(|e| e.to_str()) {
        Some("md" | "markdown" | "txt") => {}
        _ => return Err("仅支持 .md / .markdown / .txt 文件".into()),
    }
    std::fs::read_to_string(path).map_err(|e| format!("读取文件失败：{e}"))
}

/// Write Markdown content to an absolute path chosen by the user.
#[command]
fn save_markdown(path: String, content: String) -> Result<(), String> {
    let path = Path::new(&path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("创建目录失败：{e}"))?;
    }
    std::fs::write(path, content).map_err(|e| format!("保存文件失败：{e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![open_markdown, save_markdown])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
