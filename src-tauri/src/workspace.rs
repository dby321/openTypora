use serde::Serialize;
use std::fs;
use std::path::Path;

const IGNORED_DIRS: [&str; 5] = ["node_modules", "target", "dist", ".git", ".opentypora"];

#[derive(Serialize)]
pub struct WorkspaceNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<WorkspaceNode>,
}

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| matches!(e.to_ascii_lowercase().as_str(), "md" | "markdown" | "txt"))
        .unwrap_or(false)
}

fn list_dir(dir: &Path, depth: usize) -> Vec<WorkspaceNode> {
    if depth > 24 {
        return Vec::new();
    }
    let mut dirs = Vec::new();
    let mut files = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || IGNORED_DIRS.contains(&name.as_str()) {
            continue;
        }
        let Ok(ft) = entry.file_type() else {
            continue;
        };
        if ft.is_dir() {
            let children = list_dir(&path, depth + 1);
            if !children.is_empty() {
                dirs.push(WorkspaceNode {
                    name,
                    path: path.to_string_lossy().to_string(),
                    is_dir: true,
                    children,
                });
            }
        } else if ft.is_file() && is_markdown(&path) {
            files.push(WorkspaceNode {
                name,
                path: path.to_string_lossy().to_string(),
                is_dir: false,
                children: Vec::new(),
            });
        }
    }
    let by_name = |a: &WorkspaceNode, b: &WorkspaceNode| {
        a.name
            .to_lowercase()
            .cmp(&b.name.to_lowercase())
            .then_with(|| a.name.cmp(&b.name))
    };
    dirs.sort_by(by_name);
    files.sort_by(by_name);
    dirs.extend(files);
    dirs
}

/// Recursively list Markdown documents under a workspace folder.
#[tauri::command]
pub fn list_workspace(root: String) -> Result<Vec<WorkspaceNode>, String> {
    let path = Path::new(&root);
    if !path.is_dir() {
        return Err("文件夹不存在或无法访问".into());
    }
    Ok(list_dir(path, 0))
}

/// Create a new Markdown file inside a workspace folder.
#[tauri::command]
pub fn create_markdown_file(dir: String, name: String) -> Result<String, String> {
    let dir_path = Path::new(&dir);
    if !dir_path.is_dir() {
        return Err("目标文件夹不存在".into());
    }
    let mut file_name = name.trim().to_string();
    if file_name.is_empty() {
        file_name = "未命名.md".into();
    }
    if file_name.contains(['/', '\\']) || file_name == "." || file_name == ".." {
        return Err("文件名不能包含路径分隔符".into());
    }
    let has_ext = Path::new(&file_name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| matches!(e.to_ascii_lowercase().as_str(), "md" | "markdown" | "txt"))
        .unwrap_or(false);
    if !has_ext {
        file_name.push_str(".md");
    }
    let full = dir_path.join(&file_name);
    if full.exists() {
        return Err(format!("文件已存在：{file_name}"));
    }
    let title = Path::new(&file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("未命名");
    fs::write(&full, format!("# {title}\n\n")).map_err(|e| format!("创建文件失败：{e}"))?;
    Ok(full.to_string_lossy().to_string())
}
