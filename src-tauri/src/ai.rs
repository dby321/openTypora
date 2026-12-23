use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConfigInput {
    pub profile_type: String,
    pub name: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub duration_ms: u128,
}

fn home_dir() -> Result<PathBuf, String> {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        if !profile.trim().is_empty() {
            return Ok(PathBuf::from(profile));
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        if !home.trim().is_empty() {
            return Ok(PathBuf::from(home));
        }
    }
    Err("无法确定用户主目录".into())
}

fn toml_escape(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}

fn backup_file(path: &Path) {
    if path.is_file() {
        let backup = path.with_extension(format!(
            "{}.opentypora.bak",
            path.extension().and_then(|e| e.to_str()).unwrap_or("bak")
        ));
        let _ = std::fs::copy(path, backup);
    }
}

fn apply_claude_config(home: &Path, input: &AiConfigInput) -> Result<String, String> {
    let dir = home.join(".claude");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建 .claude 目录失败：{e}"))?;
    let path = dir.join("settings.json");
    let mut root = std::fs::read_to_string(&path)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .filter(|value| value.is_object())
        .unwrap_or_else(|| serde_json::json!({}));
    let env = root
        .as_object_mut()
        .unwrap()
        .entry("env".to_string())
        .or_insert_with(|| serde_json::json!({}));
    let env_obj = env
        .as_object_mut()
        .ok_or_else(|| "现有 Claude 配置中的 env 不是对象，无法写入".to_string())?;
    if !input.base_url.trim().is_empty() {
        env_obj.insert(
            "ANTHROPIC_BASE_URL".into(),
            serde_json::Value::String(input.base_url.trim().to_string()),
        );
    }
    if !input.api_key.trim().is_empty() {
        env_obj.insert(
            "ANTHROPIC_AUTH_TOKEN".into(),
            serde_json::Value::String(input.api_key.trim().to_string()),
        );
    }
    if !input.model.trim().is_empty() {
        env_obj.insert(
            "ANTHROPIC_MODEL".into(),
            serde_json::Value::String(input.model.trim().to_string()),
        );
    }
    backup_file(&path);
    let content = serde_json::to_string_pretty(&root).map_err(|e| format!("序列化配置失败：{e}"))?;
    std::fs::write(&path, content).map_err(|e| format!("写入 Claude 配置失败：{e}"))?;
    Ok(format!("已写入 Claude Code 配置：{}", path.display()))
}

fn apply_codex_config(home: &Path, input: &AiConfigInput) -> Result<String, String> {
    let dir = home.join(".codex");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建 .codex 目录失败：{e}"))?;
    let auth_path = dir.join("auth.json");
    if !input.api_key.trim().is_empty() {
        let mut auth = std::fs::read_to_string(&auth_path)
            .ok()
            .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
            .filter(|value| value.is_object())
            .unwrap_or_else(|| serde_json::json!({}));
        if let Some(obj) = auth.as_object_mut() {
            obj.insert(
                "OPENAI_API_KEY".into(),
                serde_json::Value::String(input.api_key.trim().to_string()),
            );
        }
        backup_file(&auth_path);
        let content = serde_json::to_string_pretty(&auth).map_err(|e| format!("序列化配置失败：{e}"))?;
        std::fs::write(&auth_path, content).map_err(|e| format!("写入 Codex auth 配置失败：{e}"))?;
    }
    let config_path = dir.join("config.toml");
    let name = if input.name.trim().is_empty() { "OpenAI Compatible" } else { input.name.trim() };
    let mut lines: Vec<String> = Vec::new();
    if !input.model.trim().is_empty() {
        lines.push(format!("model = \"{}\"", toml_escape(input.model.trim())));
    }
    lines.push("model_provider = \"openai\"".to_string());
    lines.push(String::new());
    lines.push("[model_providers.openai]".to_string());
    lines.push(format!("name = \"{}\"", toml_escape(name)));
    if !input.base_url.trim().is_empty() {
        lines.push(format!("base_url = \"{}\"", toml_escape(input.base_url.trim())));
    }
    lines.push("env_key = \"OPENAI_API_KEY\"".to_string());
    lines.push("wire_api = \"responses\"".to_string());
    backup_file(&config_path);
    std::fs::write(&config_path, lines.join("\n") + "\n")
        .map_err(|e| format!("写入 Codex 配置失败：{e}"))?;
    Ok(format!(
        "已写入 Codex 配置：{} 与 {}",
        auth_path.display(),
        config_path.display()
    ))
}

fn apply_openai_config(home: &Path, input: &AiConfigInput) -> Result<String, String> {
    let dir = home.join(".opentypora").join("ai");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建 AI 配置目录失败：{e}"))?;
    let path = dir.join("openai.json");
    let content = serde_json::to_string_pretty(&serde_json::json!({
        "name": input.name,
        "baseUrl": input.base_url,
        "apiKey": input.api_key,
        "model": input.model,
    }))
    .map_err(|e| format!("序列化配置失败：{e}"))?;
    std::fs::write(&path, content).map_err(|e| format!("写入配置失败：{e}"))?;
    Ok(format!("已保存通用 OpenAI 兼容配置：{}", path.display()))
}

fn apply_ai_config_to(home: &Path, input: &AiConfigInput) -> Result<String, String> {
    match input.profile_type.trim().to_ascii_lowercase().as_str() {
        "claude" => apply_claude_config(home, input),
        "codex" => apply_codex_config(home, input),
        "openai" => apply_openai_config(home, input),
        other => Err(format!("不支持的 AI 配置类型：{other}")),
    }
}

/// Write the selected AI profile into the local CLI configuration files.
#[tauri::command]
pub async fn apply_ai_config(input: AiConfigInput) -> Result<String, String> {
    let home = home_dir()?;
    tauri::async_runtime::spawn_blocking(move || apply_ai_config_to(&home, &input))
        .await
        .map_err(|e| format!("应用 AI 配置失败：{e}"))?
}

/// Run a CLI command inside the built-in terminal panel.
#[tauri::command]
pub async fn run_cli_command(
    command: String,
    cwd: Option<String>,
    env: Option<HashMap<String, String>>,
) -> Result<CliResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let trimmed = command.trim();
        if trimmed.is_empty() {
            return Err("请输入要执行的命令".into());
        }
        let mut cmd = if cfg!(target_os = "windows") {
            let mut c = Command::new("cmd");
            c.args(["/C", trimmed]);
            #[cfg(windows)]
            {
                c.creation_flags(0x0800_0000);
            }
            c
        } else {
            let mut c = Command::new("/bin/sh");
            c.args(["-c", trimmed]);
            c
        };
        if let Some(dir) = cwd {
            let dir = dir.trim();
            if !dir.is_empty() {
                let path = Path::new(dir);
                if !path.is_dir() {
                    return Err(format!("工作目录不存在：{dir}"));
                }
                cmd.current_dir(path);
            }
        }
        if let Some(envs) = env {
            for (key, value) in envs {
                if !key.trim().is_empty() && !value.trim().is_empty() {
                    cmd.env(key, value);
                }
            }
        }
        let start = Instant::now();
        let output = cmd.output().map_err(|e| format!("启动命令失败：{e}"))?;
        Ok(CliResult {
            stdout: String::from_utf8_lossy(&output.stdout).to_string(),
            stderr: String::from_utf8_lossy(&output.stderr).to_string(),
            exit_code: output.status.code(),
            duration_ms: start.elapsed().as_millis(),
        })
    })
    .await
    .map_err(|e| format!("命令执行失败：{e}"))?
}

/// Resolve a `cd` target relative to the terminal's current directory.
#[tauri::command]
pub fn resolve_cli_dir(current: String, target: String) -> Result<String, String> {
    let raw = target.trim().trim_matches('"').trim_matches('\'');
    if raw.is_empty() {
        return Err("请输入目录路径".into());
    }
    let base = if current.trim().is_empty() {
        std::env::current_dir().map_err(|e| format!("无法获取当前目录：{e}"))?
    } else {
        PathBuf::from(current.trim())
    };
    let candidate = if Path::new(raw).is_absolute() {
        PathBuf::from(raw)
    } else {
        base.join(raw)
    };
    let canonical = std::fs::canonicalize(&candidate)
        .map_err(|e| format!("目录不存在：{e}"))?;
    if !canonical.is_dir() {
        return Err("目标路径不是文件夹".into());
    }
    Ok(canonical.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_home(name: &str) -> PathBuf {
        let stamp = chrono::Local::now().timestamp_nanos_opt().unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "opentypora-ai-test-{name}-{}-{stamp}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn applies_claude_codex_and_openai_configs() {
        let home = temp_home("apply");
        let claude = AiConfigInput {
            profile_type: "claude".into(),
            name: "Claude 中转".into(),
            base_url: "https://api.example.com".into(),
            api_key: "sk-claude".into(),
            model: "claude-sonnet".into(),
        };
        apply_ai_config_to(&home, &claude).unwrap();
        let settings: serde_json::Value = serde_json::from_str(
            &std::fs::read_to_string(home.join(".claude/settings.json")).unwrap(),
        )
        .unwrap();
        assert_eq!(settings["env"]["ANTHROPIC_BASE_URL"], "https://api.example.com");
        assert_eq!(settings["env"]["ANTHROPIC_AUTH_TOKEN"], "sk-claude");
        assert_eq!(settings["env"]["ANTHROPIC_MODEL"], "claude-sonnet");

        let codex = AiConfigInput {
            profile_type: "codex".into(),
            name: "Codex 中转".into(),
            base_url: "https://codex.example.com/v1".into(),
            api_key: "sk-codex".into(),
            model: "gpt-5".into(),
        };
        apply_ai_config_to(&home, &codex).unwrap();
        let auth: serde_json::Value = serde_json::from_str(
            &std::fs::read_to_string(home.join(".codex/auth.json")).unwrap(),
        )
        .unwrap();
        assert_eq!(auth["OPENAI_API_KEY"], "sk-codex");
        let config = std::fs::read_to_string(home.join(".codex/config.toml")).unwrap();
        assert!(config.contains("model = \"gpt-5\""));
        assert!(config.contains("base_url = \"https://codex.example.com/v1\""));

        let openai = AiConfigInput {
            profile_type: "openai".into(),
            name: "通用".into(),
            base_url: "https://openai.example.com".into(),
            api_key: "sk-openai".into(),
            model: "gpt-4o".into(),
        };
        apply_ai_config_to(&home, &openai).unwrap();
        let generic: serde_json::Value = serde_json::from_str(
            &std::fs::read_to_string(home.join(".opentypora/ai/openai.json")).unwrap(),
        )
        .unwrap();
        assert_eq!(generic["apiKey"], "sk-openai");

        let _ = std::fs::remove_dir_all(&home);
    }
}
