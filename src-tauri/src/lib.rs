mod ai;
mod attachments;
mod fs_util;
mod terminal;
mod sync;
mod update;
mod workspace;

use std::path::Path;

use base64::Engine;
use tauri::command;
use tauri::Manager;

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
    fs_util::write_atomic(path, content.as_bytes())
}

/// Read an arbitrary UTF-8 text file (e.g. a referenced annotation document).
#[command]
fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| format!("读取文件失败：{e}"))
}

/// Read an arbitrary binary file (e.g. .xmind archive) as base64.
#[command]
fn read_binary_base64(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("读取文件失败：{e}"))?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

/// Open a local file or folder with the system default application.
#[command]
fn open_path(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在".into());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .spawn()
            .map_err(|e| format!("打开文件失败：{e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("打开文件失败：{e}"))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("打开文件失败：{e}"))?;
    }
    Ok(())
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
    fs_util::write_atomic(path, &bytes)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(terminal::TerminalManager::default())
        .invoke_handler(tauri::generate_handler![
            open_markdown,
            save_markdown,
            save_binary,
            read_binary_base64,
            read_text_file,
            open_path,
            workspace::list_workspace,
            workspace::create_markdown_file,
            attachments::save_attachment,
            attachments::copy_attachment,
            attachments::open_external,
            attachments::reveal_in_folder,
            update::check_update,
            sync::webdav_test,
            sync::webdav_sync,
            sync::cloud_folder_test,
            sync::cloud_folder_sync,
            ai::apply_ai_config,
            ai::prepare_codex_session_home,
            ai::read_ai_cli_status,
            ai::test_ai_connection,
            ai::detect_ai_clis,
            terminal::terminal_create,
            terminal::terminal_write,
            terminal::terminal_interrupt,
            terminal::terminal_resize,
            terminal::terminal_kill,
        ])
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                window
                    .app_handle()
                    .state::<terminal::TerminalManager>()
                    .kill_window_sessions(window.label());
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            app_handle.state::<terminal::TerminalManager>().kill_all();
        }
    });
}