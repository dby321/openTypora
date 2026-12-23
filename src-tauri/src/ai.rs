use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use std::io::Read as IoRead;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use toml_edit::{value, DocumentMut, Item, Table};
use url::Url;

use crate::fs_util::{write_atomic, write_atomic_with_mode};

fn write_secret_atomic(path: &Path, content: &str) -> Result<(), String> {
    write_atomic_with_mode(path, content.as_bytes(), Some(0o600))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

#[cfg(unix)]
fn set_private_dir_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700));
}

#[cfg(not(unix))]
fn set_private_dir_permissions(_path: &Path) {}

static SESSION_HOME_SEQ: AtomicU64 = AtomicU64::new(0);
const CORE_CLAUDE_KEYS: [&str; 3] = [
    "ANTHROPIC_BASE_URL",
    "ANTHROPIC_AUTH_TOKEN",
    "ANTHROPIC_MODEL",
];

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AiConfigInput {
    pub profile_type: String,
    pub name: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    #[serde(default)]
    pub wire_api: Option<String>,
    #[serde(default)]
    pub profile_id: Option<String>,
    #[serde(default)]
    pub remove_api_key: Option<bool>,
    #[serde(default)]
    pub extra_env: Option<HashMap<String, String>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiTestResult {
    pub ok: bool,
    pub status: Option<u16>,
    pub latency_ms: u64,
    pub message: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CliConfigSummary {
    pub exists: bool,
    pub model: String,
    pub base_url: String,
    pub provider: String,
    pub wire_api: String,
    pub masked_key: String,
    pub has_api_key: bool,
    pub parse_error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCliStatus {
    pub claude: CliConfigSummary,
    pub codex: CliConfigSummary,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliToolInfo {
    pub name: String,
    pub command: String,
    pub installed: bool,
    pub version: String,
}

pub(crate) fn home_dir() -> Result<PathBuf, String> {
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

fn is_valid_env_key(key: &str) -> bool {
    let mut chars = key.chars();
    match chars.next() {
        Some(c) if c.is_ascii_alphabetic() || c == '_' => {}
        _ => return false,
    }
    chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

fn backup_file_checked(path: &Path) -> Result<Option<PathBuf>, String> {
    if !path.is_file() {
        return Ok(None);
    }
    let name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("config");
    let backup = path.with_file_name(format!("{name}.opentypora.bak"));
    std::fs::copy(path, &backup).map_err(|e| format!("备份原配置失败，已停止写入：{e}"))?;
    Ok(Some(backup))
}

fn codex_provider_key(profile_id: &str) -> String {
    let clean: String = profile_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .flat_map(|c| c.to_lowercase())
        .take(8)
        .collect();
    let suffix = if clean.is_empty() { "default" } else { &clean };
    format!("opentypora-{suffix}")
}

fn read_claude_managed_keys(home: &Path) -> Vec<String> {
    let path = home.join(".opentypora").join("ai-managed.json");
    std::fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|v| {
            v.get("claudeEnvKeys")?.as_array().map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str())
                    .filter(|k| is_valid_env_key(k))
                    .map(|s| s.to_string())
                    .collect()
            })
        })
        .unwrap_or_default()
}

fn merge_claude_settings(
    existing_text: Option<&str>,
    input: &AiConfigInput,
    prev_managed: &[String],
) -> Result<(String, Vec<String>), String> {
    let mut root: serde_json::Value = match existing_text {
        Some(text) => serde_json::from_str::<serde_json::Value>(text).map_err(|e| {
            format!("现有 Claude settings.json 不是合法 JSON，已停止写入以免覆盖：{e}")
        })?,
        None => serde_json::json!({}),
    };
    if !root.is_object() {
        return Err("现有 Claude settings.json 不是 JSON 对象，已停止写入".into());
    }
    let obj = root.as_object_mut().unwrap();
    if obj.get("env").is_some_and(|e| !e.is_object()) {
        return Err("现有 Claude 配置中的 env 不是对象，已停止写入".into());
    }
    let env = obj
        .entry("env")
        .or_insert_with(|| serde_json::json!({}))
        .as_object_mut()
        .unwrap();

    let mut managed_to_clear: BTreeSet<String> = CORE_CLAUDE_KEYS.iter().map(|s| s.to_string()).collect();
    for k in prev_managed {
        if is_valid_env_key(k) {
            managed_to_clear.insert(k.clone());
        }
    }
    for k in managed_to_clear {
        env.remove(&k);
    }
    if input.remove_api_key.unwrap_or(false) {
        env.remove("ANTHROPIC_API_KEY");
    }

    let mut recorded: BTreeSet<String> = CORE_CLAUDE_KEYS.iter().map(|s| s.to_string()).collect();
    let mut new_extra_keys: Vec<String> = Vec::new();
    if let Some(extra) = &input.extra_env {
        let mut keys: Vec<&String> = extra.keys().collect();
        keys.sort();
        for key in keys {
            let value = extra[key].trim();
            if !is_valid_env_key(key) || value.is_empty() {
                continue;
            }
            env.insert(key.clone(), serde_json::Value::String(value.to_string()));
            new_extra_keys.push(key.clone());
        }
    }

    let base = input.base_url.trim();
    let key = input.api_key.trim();
    let model = input.model.trim();
    if !base.is_empty() {
        env.insert("ANTHROPIC_BASE_URL".into(), serde_json::Value::String(base.into()));
    }
    if !key.is_empty() {
        env.insert("ANTHROPIC_AUTH_TOKEN".into(), serde_json::Value::String(key.into()));
    }
    if !model.is_empty() {
        env.insert("ANTHROPIC_MODEL".into(), serde_json::Value::String(model.into()));
    }
    for k in new_extra_keys {
        recorded.insert(k);
    }

    let text = serde_json::to_string_pretty(&root).map_err(|e| format!("序列化配置失败：{e}"))?;
    Ok((text, recorded.into_iter().collect()))
}

fn merge_codex_toml(existing: &str, input: &AiConfigInput) -> Result<String, String> {
    let mut doc = if existing.trim().is_empty() {
        DocumentMut::new()
    } else {
        existing
            .parse::<DocumentMut>()
            .map_err(|e| format!("现有 Codex config.toml 格式有误，已停止写入以免覆盖：{e}"))?
    };
    let provider_key = codex_provider_key(input.profile_id.as_deref().unwrap_or(""));
    let model = input.model.trim();
    let base = input.base_url.trim();
    let wire = match input.wire_api.as_deref() {
        Some("responses") => "responses",
        _ => "chat",
    };
    let name = if input.name.trim().is_empty() {
        "OpenAI Compatible"
    } else {
        input.name.trim()
    };

    doc["model_provider"] = value(provider_key.as_str());
    if !model.is_empty() {
        doc["model"] = value(model);
    } else {
        doc.as_table_mut().remove("model");
    }
    if !doc.get("model_providers").is_some_and(|i| i.is_table()) {
        doc["model_providers"] = Item::Table(Table::new());
    }
    {
        let providers = doc
            .get_mut("model_providers")
            .and_then(|i| i.as_table_mut())
            .ok_or_else(|| "无法访问 model_providers 表".to_string())?;
        if !providers.get(&provider_key).is_some_and(|i| i.is_table()) {
            providers[provider_key.as_str()] = Item::Table(Table::new());
        }
        let mp = providers
            .get_mut(&provider_key)
            .and_then(|i| i.as_table_mut())
            .ok_or_else(|| "无法访问自定义 provider 表".to_string())?;
        mp["name"] = value(name);
        if !base.is_empty() {
            mp["base_url"] = value(base);
        } else {
            mp.remove("base_url");
        }
        mp["env_key"] = value("OPENAI_API_KEY");
        mp["wire_api"] = value(wire);
    }
    Ok(doc.to_string())
}

fn apply_claude_config(home: &Path, input: &AiConfigInput) -> Result<String, String> {
    let dir = home.join(".claude");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建 .claude 目录失败：{e}"))?;
    let path = dir.join("settings.json");
    let existing = if path.is_file() {
        Some(std::fs::read_to_string(&path).map_err(|e| format!("读取现有 Claude 配置失败：{e}"))?)
    } else {
        None
    };
    let prev_managed = read_claude_managed_keys(home);
    let (content, next_managed) = merge_claude_settings(existing.as_deref(), input, &prev_managed)?;
    backup_file_checked(&path)?;
    write_atomic(&path, content.as_bytes())?;

    let state_path = home.join(".opentypora").join("ai-managed.json");
    let state_json = serde_json::to_string_pretty(&serde_json::json!({ "claudeEnvKeys": next_managed }))
        .map_err(|e| format!("序列化管理键记录失败：{e}"))?;
    write_atomic(&state_path, state_json.as_bytes())?;
    Ok(format!("已安全合并写入 Claude Code 配置：{}（原文件已备份）", path.display()))
}

fn merge_auth_json(existing: Option<&str>, api_key: &str) -> Result<String, String> {
    let mut auth = match existing {
        Some(text) => serde_json::from_str::<serde_json::Value>(text)
            .map_err(|e| format!("现有 Codex auth.json 格式有误，已停止写入：{e}"))?,
        None => serde_json::json!({}),
    };
    if !auth.is_object() {
        return Err("现有 Codex auth.json 不是 JSON 对象，已停止写入".into());
    }
    if let Some(obj) = auth.as_object_mut() {
        obj.insert("OPENAI_API_KEY".into(), serde_json::Value::String(api_key.trim().to_string()));
    }
    serde_json::to_string_pretty(&auth).map_err(|e| format!("序列化 auth.json 失败：{e}"))
}

fn apply_codex_config(home: &Path, input: &AiConfigInput) -> Result<String, String> {
    let dir = home.join(".codex");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建 .codex 目录失败：{e}"))?;
    let config_path = dir.join("config.toml");
    let auth_path = dir.join("auth.json");

    let existing_config = if config_path.is_file() {
        Some(std::fs::read_to_string(&config_path).map_err(|e| format!("读取 config.toml 失败：{e}"))?)
    } else {
        None
    };
    let new_config = merge_codex_toml(existing_config.as_deref().unwrap_or(""), input)?;

    let existing_auth = if auth_path.is_file() {
        Some(std::fs::read_to_string(&auth_path).map_err(|e| format!("读取 auth.json 失败：{e}"))?)
    } else {
        None
    };
    let new_auth = if !input.api_key.trim().is_empty() {
        Some(merge_auth_json(existing_auth.as_deref(), &input.api_key)?)
    } else {
        None
    };

    backup_file_checked(&config_path)?;
    write_atomic(&config_path, new_config.as_bytes())?;
    if let Some(auth_text) = new_auth {
        backup_file_checked(&auth_path)?;
        write_secret_atomic(&auth_path, &auth_text)?;
    }
    Ok(format!(
        "已合并更新 Codex 配置（保留其他设置）：{}",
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
    backup_file_checked(&path)?;
    write_atomic(&path, content.as_bytes())?;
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

fn prepare_codex_session_home_in(
    home: &Path,
    temp_root: &Path,
    input: &AiConfigInput,
) -> Result<PathBuf, String> {
    let seq = SESSION_HOME_SEQ.fetch_add(1, Ordering::Relaxed);
    let dir = temp_root.join(format!("opentypora-codex-{}-{seq}", std::process::id()));
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建临时 CODEX_HOME 失败：{e}"))?;
    set_private_dir_permissions(&dir);

    let result = (|| -> Result<(), String> {
        let global_config = home.join(".codex").join("config.toml");
        let base_toml = if global_config.is_file() {
            std::fs::read_to_string(&global_config).unwrap_or_default()
        } else {
            String::new()
        };
        let merged = merge_codex_toml(&base_toml, input)?;
        write_atomic(&dir.join("config.toml"), merged.as_bytes())?;

        let global_auth = home.join(".codex").join("auth.json");
        if !input.api_key.trim().is_empty() {
            let existing = std::fs::read_to_string(&global_auth).ok();
            let auth = merge_auth_json(existing.as_deref(), &input.api_key)
                .or_else(|_| merge_auth_json(None, &input.api_key))?;
            write_secret_atomic(&dir.join("auth.json"), &auth)?;
        } else if global_auth.is_file() {
            let dst_auth = dir.join("auth.json");
            std::fs::copy(&global_auth, &dst_auth)
                .map_err(|e| format!("复制会话 auth.json 失败：{e}"))?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(&dst_auth, std::fs::Permissions::from_mode(0o600));
            }
        }
        Ok(())
    })();

    if let Err(err) = result {
        let _ = std::fs::remove_dir_all(&dir);
        return Err(err);
    }
    Ok(dir)
}

pub(crate) fn is_safe_session_temp_dir(path: &Path) -> bool {
    path.parent() == Some(std::env::temp_dir().as_path())
        && path
            .file_name()
            .and_then(|s| s.to_str())
            .is_some_and(|n| n.starts_with("opentypora-codex-") && n.len() > "opentypora-codex-".len())
}

pub fn cleanup_session_dir(path: &Path) {
    if is_safe_session_temp_dir(path) {
        let _ = std::fs::remove_dir_all(path);
    }
}

pub fn cleanup_stale_session_dirs(temp_root: &Path) {
    let Ok(entries) = std::fs::read_dir(temp_root) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        if !is_safe_session_temp_dir(&path) {
            continue;
        }
        // Never sweep a directory belonging to a currently running creator process (Linux /proc check).
        let creator_pid_alive = entry
            .file_name()
            .to_str()
            .and_then(|n| n.strip_prefix("opentypora-codex-"))
            .and_then(|rest| rest.split('-').next())
            .and_then(|pid| pid.parse::<u32>().ok())
            .is_some_and(|pid| {
                let proc_dir = Path::new("/proc");
                proc_dir.is_dir() && proc_dir.join(pid.to_string()).exists()
            });
        if creator_pid_alive {
            continue;
        }

        // Stale only after 7 days without any activity in root or immediate children (Codex writes session logs in subdirs).
        const STALE_SECS: u64 = 7 * 24 * 3600;
        let mut last_activity = entry.metadata().and_then(|m| m.modified()).ok();
        if let Ok(children) = std::fs::read_dir(&path) {
            for child in children.flatten() {
                if let Ok(modified) = child.metadata().and_then(|m| m.modified()) {
                    if last_activity.map_or(true, |prev| modified > prev) {
                        last_activity = Some(modified);
                    }
                }
            }
        }
        let is_stale = last_activity
            .and_then(|t| t.elapsed().ok())
            .is_some_and(|age| age.as_secs() >= STALE_SECS);
        if is_stale {
            let _ = std::fs::remove_dir_all(&path);
        }
    }
}

#[tauri::command]
pub async fn prepare_codex_session_home(input: AiConfigInput) -> Result<String, String> {
    let home = home_dir()?;
    tauri::async_runtime::spawn_blocking(move || {
        prepare_codex_session_home_in(&home, &std::env::temp_dir(), &input)
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("准备会话环境失败：{e}"))?
}

#[tauri::command]
pub async fn apply_ai_config(input: AiConfigInput) -> Result<String, String> {
    let home = home_dir()?;
    tauri::async_runtime::spawn_blocking(move || apply_ai_config_to(&home, &input))
        .await
        .map_err(|e| format!("应用 AI 配置失败：{e}"))?
}

fn mask_secret(secret: &str) -> String {
    let chars: Vec<char> = secret.chars().collect();
    if chars.is_empty() {
        return String::new();
    }
    if chars.len() <= 8 {
        return "***".into();
    }
    let head: String = chars[..3].iter().collect();
    let tail: String = chars[chars.len() - 4..].iter().collect();
    format!("{head}...{tail}")
}

fn redact_secret(text: &str, secret: &str) -> String {
    if secret.trim().is_empty() {
        return text.to_string();
    }
    text.replace(secret.trim(), "***")
}

fn summary_from_claude(home: &Path) -> CliConfigSummary {
    let path = home.join(".claude").join("settings.json");
    if !path.is_file() {
        return CliConfigSummary::default();
    }
    let text = std::fs::read_to_string(&path).unwrap_or_default();
    let parsed = serde_json::from_str::<serde_json::Value>(&text);
    match parsed {
        Ok(v) if v.is_object() => {
            let env = v.get("env").and_then(|e| e.as_object());
            let get_str = |k: &str| {
                env.and_then(|m| m.get(k))
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_string()
            };
            let token = get_str("ANTHROPIC_AUTH_TOKEN");
            let api_key = get_str("ANTHROPIC_API_KEY");
            let secret = if !token.is_empty() { token } else { api_key.clone() };
            CliConfigSummary {
                exists: true,
                model: get_str("ANTHROPIC_MODEL"),
                base_url: get_str("ANTHROPIC_BASE_URL"),
                provider: "claude".into(),
                wire_api: String::new(),
                masked_key: mask_secret(&secret),
                has_api_key: !secret.is_empty() || !get_str("ANTHROPIC_API_KEY").is_empty(),
                parse_error: None,
            }
        }
        _ => CliConfigSummary {
            exists: true,
            parse_error: Some("settings.json 格式不是合法 JSON 对象".into()),
            ..Default::default()
        },
    }
}

fn summary_from_codex(home: &Path) -> CliConfigSummary {
    let dir = home.join(".codex");
    let config_path = dir.join("config.toml");
    if !config_path.is_file() {
        return CliConfigSummary::default();
    }
    let text = std::fs::read_to_string(&config_path).unwrap_or_default();
    let doc = text.parse::<DocumentMut>();
    let Ok(doc) = doc else {
        return CliConfigSummary {
            exists: true,
            parse_error: Some("config.toml TOML 格式解析失败".into()),
            ..Default::default()
        };
    };
    let model = doc.get("model").and_then(|i| i.as_str()).unwrap_or("").to_string();
    let provider = doc
        .get("model_provider")
        .and_then(|i| i.as_str()).unwrap_or("").to_string();
    let (base_url, wire_api) = if !provider.is_empty() {
        let mp = doc
            .get("model_providers")
            .and_then(|i| i.as_table())
            .and_then(|t| t.get(provider.as_str()));
        (
            mp.and_then(|m| m.get("base_url")).and_then(|i| i.as_str()).unwrap_or("").to_string(),
            mp.and_then(|m| m.get("wire_api")).and_then(|i| i.as_str()).unwrap_or("").to_string(),
        )
    } else {
        (String::new(), String::new())
    };
    let auth_key = std::fs::read_to_string(dir.join("auth.json"))
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.get("OPENAI_API_KEY").and_then(|k| k.as_str()).map(|s| s.to_string()))
        .unwrap_or_default();
    CliConfigSummary {
        exists: true,
        model,
        base_url,
        provider,
        wire_api,
        masked_key: mask_secret(&auth_key),
        has_api_key: !auth_key.is_empty(),
        parse_error: None,
    }
}

fn read_ai_cli_status_from(home: &Path) -> AiCliStatus {
    AiCliStatus {
        claude: summary_from_claude(home),
        codex: summary_from_codex(home),
    }
}

#[tauri::command]
pub async fn read_ai_cli_status() -> Result<AiCliStatus, String> {
    let home = home_dir()?;
    tauri::async_runtime::spawn_blocking(move || Ok(read_ai_cli_status_from(&home)))
        .await
        .map_err(|e| format!("读取 CLI 配置状态失败：{e}"))?
}

fn build_models_url(profile_type: &str, base_url: &str) -> Result<String, String> {
    let raw = base_url.trim();
    if raw.is_empty() {
        return Err("请先填写 Base URL".into());
    }
    let mut url = Url::parse(raw).map_err(|e| format!("Base URL 格式无效：{e}"))?;
    if url.scheme() != "http" && url.scheme() != "https" {
        return Err("Base URL 仅支持 http:// 或 https://".into());
    }
    if url.host_str().is_none() {
        return Err("Base URL 缺少主机名".into());
    }
    url.set_query(None);
    url.set_fragment(None);
    let mut path = url.path().trim_end_matches('/').to_string();
    if path.ends_with("/models") {
        url.set_path(&path);
        return Ok(url.to_string());
    }
    if profile_type == "claude" {
        if !path.ends_with("/v1") {
            path.push_str("/v1");
        }
        path.push_str("/models");
    } else {
        for suffix in ["/chat/completions", "/responses"] {
            if let Some(stripped) = path.strip_suffix(suffix) {
                path = stripped.to_string();
            }
        }
        if path.is_empty() || !path.ends_with("/v1") {
            path.push_str("/v1");
        }
        path.push_str("/models");
    }
    url.set_path(&path);
    Ok(url.to_string())
}

fn run_connection_test(input: &AiConfigInput) -> AiTestResult {
    let profile_type = input.profile_type.trim().to_ascii_lowercase();
    if input.api_key.trim().is_empty() && profile_type != "openai" {
        return AiTestResult {
            ok: false,
            status: None,
            latency_ms: 0,
            message: "请先填写 API Key（Ollama 等本地 OpenAI 兼容服务可留空）".into(),
        };
    }
    let url = match build_models_url(&profile_type, &input.base_url) {
        Ok(u) => u,
        Err(e) => {
            return AiTestResult {
                ok: false,
                status: None,
                latency_ms: 0,
                message: e,
            }
        }
    };
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(12))
        .build();
    let start = Instant::now();
    let mut req = agent.get(&url);
    if profile_type == "claude" {
        if !input.api_key.trim().is_empty() {
            req = req.set("x-api-key", input.api_key.trim());
        }
        req = req.set("anthropic-version", "2023-06-01");
    } else if !input.api_key.trim().is_empty() {
        req = req.set("Authorization", &format!("Bearer {}", input.api_key.trim()));
    }

    match req.call() {
        Ok(resp) => {
            let status = resp.status();
            let mut body = String::new();
            let _ = resp.into_reader().take(8192).read_to_string(&mut body);
            AiTestResult {
                ok: (200..300).contains(&status),
                status: Some(status),
                latency_ms: start.elapsed().as_millis() as u64,
                message: if (200..300).contains(&status) {
                    format!("连接成功（HTTP {status}），模型列表接口可访问")
                } else {
                    format!("接口返回非成功状态码 HTTP {status}")
                },
            }
        }
        Err(ureq::Error::Status(status, resp)) => {
            let mut body = String::new();
            let _ = resp.into_reader().take(4096).read_to_string(&mut body);
            let cleaned = redact_secret(&body, &input.api_key);
            let snippet: String = cleaned.trim().chars().take(220).collect();
            let hint = match status {
                401 | 403 => "鉴权失败，请检查 API Key、协议类型或服务商权限",
                404 => "接口路径不存在，请检查 Base URL 是否多写或少写了 /v1",
                429 => "请求被限流或额度不足，请检查账户额度",
                _ => "服务返回错误状态",
            };
            AiTestResult {
                ok: false,
                status: Some(status),
                latency_ms: start.elapsed().as_millis() as u64,
                message: format!("{hint}（HTTP {status}）{snippet}"),
            }
        }
        Err(ureq::Error::Transport(t)) => AiTestResult {
            ok: false,
            status: None,
            latency_ms: start.elapsed().as_millis() as u64,
            message: redact_secret(&format!("网络连接失败：{t}"), &input.api_key),
        },
    }
}

#[tauri::command]
pub async fn test_ai_connection(input: AiConfigInput) -> Result<AiTestResult, String> {
    tauri::async_runtime::spawn_blocking(move || Ok(run_connection_test(&input)))
        .await
        .map_err(|e| format!("连接测试失败：{e}"))?
}

fn run_output_with_timeout(
    mut cmd: Command,
    timeout: Duration,
) -> Result<(bool, String, String), String> {
    cmd.stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .stdin(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let mut child = cmd.spawn().map_err(|e| format!("启动检测进程失败：{e}"))?;
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                let mut stdout = String::new();
                let mut stderr = String::new();
                if let Some(mut s) = child.stdout.take() {
                    let _ = s.read_to_string(&mut stdout);
                }
                if let Some(mut s) = child.stderr.take() {
                    let _ = s.read_to_string(&mut stderr);
                }
                return Ok((status.success(), stdout, stderr));
            }
            Ok(None) => {
                if start.elapsed() >= timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err("检测命令超时".into());
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(e) => return Err(format!("检测命令状态失败：{e}")),
        }
    }
}

fn detect_one_cli(tool: &str) -> CliToolInfo {
    let command = tool.to_string();
    let result = if cfg!(target_os = "windows") {
        let mut c = Command::new("cmd");
        c.args(["/C", tool, "--version"]);
        run_output_with_timeout(c, Duration::from_secs(6))
    } else {
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".into());
        let mut c = Command::new(shell);
        c.args(["-l", "-c", &format!("command -v {tool} >/dev/null 2>&1 && {tool} --version")]);
        run_output_with_timeout(c, Duration::from_secs(6))
    };
    match result {
        Ok((true, stdout, stderr)) => {
            let raw = if stdout.trim().is_empty() { stderr } else { stdout };
            let first = raw
                .lines()
                .map(|l| l.trim())
                .find(|l| !l.is_empty())
                .unwrap_or("")
                .chars()
                .take(80)
                .collect::<String>();
            CliToolInfo {
                name: tool.into(),
                command,
                installed: true,
                version: if first.is_empty() { "已安装".into() } else { first },
            }
        }
        _ => CliToolInfo {
            name: tool.into(),
            command,
            installed: false,
            version: String::new(),
        },
    }
}

#[tauri::command]
pub async fn detect_ai_clis() -> Result<Vec<CliToolInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        Ok(vec![detect_one_cli("claude"), detect_one_cli("codex")])
    })
    .await
    .map_err(|e| format!("检测 CLI 工具失败：{e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    fn temp_home(name: &str) -> PathBuf {
        let stamp = chrono::Local::now().timestamp_nanos_opt().unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "opentypora-ai-test-{name}-{}-{stamp}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn input(kind: &str) -> AiConfigInput {
        AiConfigInput {
            profile_type: kind.into(),
            name: "测试配置".into(),
            base_url: "https://relay.example.com/v1".into(),
            api_key: "sk-secret-123456".into(),
            model: "test-model".into(),
            wire_api: Some("chat".into()),
            profile_id: Some("Profile_ABC-12345".into()),
            remove_api_key: None,
            extra_env: None,
        }
    }

    #[test]
    fn claude_merges_safely_cleans_removed_extra_and_refuses_corrupt_json() {
        let home = temp_home("claude-safe");
        let claude_dir = home.join(".claude");
        fs::create_dir_all(&claude_dir).unwrap();
        let path = claude_dir.join("settings.json");
        fs::write(
            &path,
            r#"{"env":{"FOO_KEEP":"yes","ANTHROPIC_BASE_URL":"https://old","ANTHROPIC_API_KEY":"keep-user-api-key"},"permissions":{"allow":["Bash"]}}"#,
        )
        .unwrap();

        let mut first = input("claude");
        first.extra_env = Some(HashMap::from([("HTTP_PROXY".into(), "http://127.0.0.1:7890".into())]));
        apply_ai_config_to(&home, &first).unwrap();
        let after1: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(after1["permissions"]["allow"][0], "Bash");
        assert_eq!(after1["env"]["FOO_KEEP"], "yes");
        assert_eq!(after1["env"]["HTTP_PROXY"], "http://127.0.0.1:7890");
        assert_eq!(after1["env"]["ANTHROPIC_API_KEY"], "keep-user-api-key");
        assert!(path.with_file_name("settings.json.opentypora.bak").is_file());

        let second = input("claude");
        apply_ai_config_to(&home, &second).unwrap();
        let after2: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert!(after2["env"].get("HTTP_PROXY").is_none());
        assert_eq!(after2["env"]["ANTHROPIC_API_KEY"], "keep-user-api-key");

        let corrupt = "{ not json";
        fs::write(&path, corrupt).unwrap();
        assert!(apply_ai_config_to(&home, &second).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), corrupt);

        let _ = fs::remove_dir_all(&home);
    }

    #[test]
    fn codex_merge_preserves_toml_sections_comments_and_refuses_corrupt_toml() {
        let home = temp_home("codex-merge");
        let codex_dir = home.join(".codex");
        fs::create_dir_all(&codex_dir).unwrap();
        let cfg = codex_dir.join("config.toml");
        let original = "# 用户自定义配置\nsandbox_mode = \"workspace-write\"\napproval_policy = \"on-request\"\n\n[model_providers.custom_keep]\nname = \"KeepMe\"\nbase_url = \"https://keep.example/v1\"\n\n[mcp_servers.test_mcp]\ncommand = \"npx\"\nargs = [\"-y\", \"test-server\"]\n";
        fs::write(&cfg, original).unwrap();

        let merged = merge_codex_toml(original, &input("codex")).unwrap();
        assert!(merged.contains("# 用户自定义配置"));
        assert!(merged.contains("sandbox_mode"));
        assert!(merged.contains("[mcp_servers.test_mcp]"));
        assert!(merged.contains("[model_providers.custom_keep]"));
        assert!(merged.contains("model_provider = \"opentypora-profilea\""));
        assert!(merged.contains("wire_api = \"chat\""));
        assert!(merged.contains("base_url = \"https://relay.example.com/v1\""));

        fs::write(&cfg, &merged).unwrap();
        let mut resp_input = input("codex");
        resp_input.wire_api = Some("responses".into());
        apply_ai_config_to(&home, &resp_input).unwrap();
        let after: String = fs::read_to_string(&cfg).unwrap();
        assert!(after.contains("wire_api = \"responses\""));
        assert!(after.contains("[mcp_servers.test_mcp]"));

        let bad = "model = \"unclosed\n[[[";
        fs::write(&cfg, bad).unwrap();
        assert!(apply_ai_config_to(&home, &input("codex")).is_err());
        assert_eq!(fs::read_to_string(&cfg).unwrap(), bad);

        let _ = fs::remove_dir_all(&home);
    }

    #[test]
    fn codex_session_home_is_isolated_and_cleanup_guard_protects_paths() {
        let home = temp_home("codex-home");
        let fake_temp = temp_home("codex-temp");
        let codex_dir = home.join(".codex");
        fs::create_dir_all(&codex_dir).unwrap();
        fs::write(
            codex_dir.join("config.toml"),
            "[mcp_servers.keep]\ncommand = \"node\"\n",
        )
        .unwrap();
        fs::write(codex_dir.join("auth.json"), "{\"tokens\":\"oauth-keep\"}").unwrap();

        let dir = prepare_codex_session_home_in(&home, &fake_temp, &input("codex")).unwrap();
        assert!(dir.starts_with(&fake_temp));
        let cfg = fs::read_to_string(dir.join("config.toml")).unwrap();
        assert!(cfg.contains("[mcp_servers.keep]"));
        assert!(cfg.contains("base_url = \"https://relay.example.com/v1\""));
        let auth: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(dir.join("auth.json")).unwrap()).unwrap();
        assert_eq!(auth["tokens"], "oauth-keep");
        assert_eq!(auth["OPENAI_API_KEY"], "sk-secret-123456");

        let global_cfg = fs::read_to_string(codex_dir.join("config.toml")).unwrap();
        assert!(!global_cfg.contains("relay.example.com"));

        assert!(!is_safe_session_temp_dir(&dir));
        let real_dir = std::env::temp_dir().join("opentypora-codex-guard-test");
        assert!(is_safe_session_temp_dir(&real_dir));
        assert!(!is_safe_session_temp_dir(&std::env::temp_dir().join("important-data")));
        assert!(!is_safe_session_temp_dir(&home.join("opentypora-codex-abc")));

        let _ = fs::remove_dir_all(&dir);
        let _ = fs::remove_dir_all(&home);
        let _ = fs::remove_dir_all(&fake_temp);
    }

    #[test]
    fn models_url_rules_and_secret_redaction() {
        assert_eq!(
            build_models_url("claude", "https://api.anthropic.com").unwrap(),
            "https://api.anthropic.com/v1/models"
        );
        assert_eq!(
            build_models_url("claude", "https://api.anthropic.com/v1/").unwrap(),
            "https://api.anthropic.com/v1/models"
        );
        assert_eq!(
            build_models_url("codex", "https://api.openai.com/v1").unwrap(),
            "https://api.openai.com/v1/models"
        );
        assert_eq!(
            build_models_url("codex", "https://api.openai.com").unwrap(),
            "https://api.openai.com/v1/models"
        );
        assert_eq!(
            build_models_url("openai", "https://ollama.local:11434/v1/chat/completions").unwrap(),
            "https://ollama.local:11434/v1/models"
        );
        assert!(build_models_url("codex", "ftp://bad").is_err());
        assert_eq!(redact_secret("bad token sk-abc-123 in msg", "sk-abc-123"), "bad token *** in msg");
    }

    #[test]
    fn connection_test_against_local_mock_server_and_masks_key_on_error() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = std::thread::spawn(move || {
            for i in 0..2 {
                if let Ok((mut stream, _)) = listener.accept() {
                    let mut buf = [0u8; 2048];
                    let _ = stream.read(&mut buf);
                    if i == 0 {
                        let body = "{\"data\":[]}";
                        let resp = format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body);
                        stream.write_all(resp.as_bytes()).unwrap();
                    } else {
                        let body = "invalid key sk-secret-123456 provided";
                        let resp = format!("HTTP/1.1 401 Unauthorized\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body);
                        stream.write_all(resp.as_bytes()).unwrap();
                    }
                }
            }
        });
        let mut ok_input = input("codex");
        ok_input.base_url = format!("http://127.0.0.1:{}", addr.port());
        let r1 = run_connection_test(&ok_input);
        assert!(r1.ok, "expected ok: {}", r1.message);
        assert_eq!(r1.status, Some(200));
        let r2 = run_connection_test(&ok_input);
        assert!(!r2.ok);
        assert_eq!(r2.status, Some(401));
        assert!(!r2.message.contains("sk-secret-123456"));
        assert!(r2.message.contains("***"));
        handle.join().unwrap();
    }

    #[test]
    fn status_summaries_mask_keys() {
        let home = temp_home("status");
        fs::create_dir_all(home.join(".claude")).unwrap();
        fs::write(
            home.join(".claude/settings.json"),
            r#"{"env":{"ANTHROPIC_AUTH_TOKEN":"sk-ant-abcdef1234567890","ANTHROPIC_MODEL":"m"}}"#,
        )
        .unwrap();
        let s = read_ai_cli_status_from(&home);
        assert!(s.claude.has_api_key);
        assert!(!s.claude.masked_key.contains("abcdef123456"));
        assert_eq!(s.claude.model, "m");
        let _ = fs::remove_dir_all(&home);
    }
}