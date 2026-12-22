mod attachments;
mod sync;
mod update;
mod workspace;

use std::path::Path;

use base64::Engine;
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

/// Write text content (Markdown, HTML export, ...) to an absolute path.
#[command]
fn save_markdown(path: String, content: String) -> Result<(), String> {
    let path = Path::new(&path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("创建目录失败：{e}"))?;
    }
    std::fs::write(path, content).map_err(|e| format!("保存文件失败：{e}"))
}

/// Write base64-encoded binary data (e.g. .docx export) to an absolute path.
#[command]
fn save_binary(path: String, data_base64: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("解码二进制数据失败：{e}"))?;
    let path = Path::new(&path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("创建目录失败：{e}"))?;
    }
    std::fs::write(path, bytes).map_err(|e| format!("保存文件失败：{e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            open_markdown,
            save_markdown,
            save_binary,
            workspace::list_workspace,
            workspace::create_markdown_file,
            attachments::save_attachment,
            attachments::copy_attachment,
            attachments::open_external,
            attachments::reveal_in_folder,
            update::check_update,
            sync::webdav_test,
            sync::webdav_sync,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
