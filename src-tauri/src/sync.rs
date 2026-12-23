use base64::Engine;
use quick_xml::events::Event;
use quick_xml::Reader;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Duration;

const SYNC_EXTENSIONS: [&str; 11] = [
    "md", "markdown", "txt", "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "xmind",
];
const STATE_FILE: &str = ".opentypora-sync-state.json";
const IGNORED_DIRS: [&str; 3] = ["node_modules", "target", "dist"];

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SyncConfig {
    pub local_dir: String,
    pub remote_url: String,
    pub username: String,
    pub password: String,
    #[serde(default)]
    pub remote_dir: String,
    #[serde(default)]
    pub propagate_deletes: bool,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LocalCloudSyncConfig {
    pub local_dir: String,
    pub cloud_dir: String,
    #[serde(default)]
    pub provider: String,
    #[serde(default)]
    pub remote_dir: String,
    #[serde(default)]
    pub propagate_deletes: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncSummary {
    pub uploaded: u32,
    pub downloaded: u32,
    pub deleted: u32,
    pub skipped: u32,
    pub conflicts: u32,
    pub conflict_files: Vec<String>,
    pub errors: Vec<String>,
    pub message: String,
    pub synced_at: String,
}

#[derive(Serialize, Deserialize, Default)]
struct SyncState {
    /// Identifies the remote target this state belongs to. When the target changes
    /// (for example the remote folder is switched), old entries are cleared so that
    /// deletion propagation cannot accidentally remove local files.
    #[serde(default)]
    target: String,
    #[serde(default)]
    entries: BTreeMap<String, StateEntry>,
}

fn ensure_state_target(state: &mut SyncState, target: &str) -> bool {
    if state.target == target {
        return false;
    }
    state.target = target.to_string();
    state.entries.clear();
    true
}

#[derive(Serialize, Deserialize, Clone)]
struct StateEntry {
    local_hash: String,
    remote_tag: String,
}

#[derive(Default, Clone)]
struct DavItem {
    href: String,
    is_dir: bool,
    modified: String,
    etag: String,
    length: u64,
}

#[derive(Clone)]
struct RemoteFile {
    url: String,
    tag: String,
}

#[derive(Clone)]
struct LocalFile {
    path: PathBuf,
    hash: String,
}

fn make_agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(30))
        .user_agent("openTypora-WebDAV")
        .build()
}

fn auth_header(config: &SyncConfig) -> String {
    let raw = format!("{}:{}", config.username, config.password);
    format!(
        "Basic {}",
        base64::engine::general_purpose::STANDARD.encode(raw.as_bytes())
    )
}

fn encode_segment(segment: &str) -> String {
    const SET: &percent_encoding::AsciiSet = &percent_encoding::NON_ALPHANUMERIC
        .remove(b'-')
        .remove(b'.')
        .remove(b'_')
        .remove(b'~');
    percent_encoding::utf8_percent_encode(segment, SET).to_string()
}

fn normalize_url(input: &str) -> Result<String, String> {
    let trimmed = input.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("请填写 WebDAV 服务器地址".into());
    }
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return Err("WebDAV 地址需以 http:// 或 https:// 开头".into());
    }
    Ok(trimmed.to_string())
}

fn normalize_remote_dir(input: &str) -> Result<String, String> {
    let trimmed = input.trim().trim_matches('/');
    let dir = if trimmed.is_empty() { "openTypora" } else { trimmed };
    if dir.split('/').any(|s| s == ".." || s == ".") {
        return Err("远程目录名称不合法".into());
    }
    Ok(dir.to_string())
}

fn join_remote(root_url: &str, rel: &str) -> String {
    if rel.is_empty() {
        return root_url.trim_end_matches('/').to_string();
    }
    let encoded = rel
        .split('/')
        .filter(|s| !s.is_empty())
        .map(encode_segment)
        .collect::<Vec<_>>()
        .join("/");
    format!("{}/{}", root_url.trim_end_matches('/'), encoded)
}

fn map_request_error(err: ureq::Error, action: &str) -> String {
    match err {
        ureq::Error::Status(401 | 403, _) => "认证失败，请检查用户名和应用密码".to_string(),
        ureq::Error::Status(code, _) => format!("{action}失败（HTTP {code}）"),
        ureq::Error::Transport(transport) => format!("{action}失败：{transport}"),
    }
}

fn parse_multistatus(xml: &str) -> Vec<DavItem> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);
    let mut items: Vec<DavItem> = Vec::new();
    let mut current: Option<DavItem> = None;
    let mut tag = String::new();

    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => {
                match e.local_name().as_ref() {
                    "response" => current = Some(DavItem::default()),
                    "collection" => {
                        if let Some(item) = current.as_mut() {
                            item.is_dir = true;
                        }
                    }
                    "href" => tag = "href".into(),
                    "getlastmodified" => tag = "modified".into(),
                    "getetag" => tag = "etag".into(),
                    "getcontentlength" => tag = "length".into(),
                    _ => {}
                }
            }
            Ok(Event::Empty(e)) => {
                if e.local_name().as_ref() == "collection" {
                    if let Some(item) = current.as_mut() {
                        item.is_dir = true;
                    }
                }
            }
            Ok(Event::Text(e)) => {
                let text = e
                    .xml_content(quick_xml::XmlVersion::Implicit1_0)
                    .into_owned();
                if let Some(item) = current.as_mut() {
                    match tag.as_str() {
                        "href" => {
                            let plain = quick_xml::escape::unescape(&text)
                                .map(|c| c.into_owned())
                                .unwrap_or(text);
                            item.href.push_str(plain.trim());
                        }
                        "modified" => item.modified = text.trim().to_string(),
                        "etag" => item.etag = text.trim().to_string(),
                        "length" => item.length = text.trim().parse().unwrap_or(0),
                        _ => {}
                    }
                }
            }
            Ok(Event::End(e)) => match e.local_name().as_ref() {
                "href" | "getlastmodified" | "getetag" | "getcontentlength" => tag.clear(),
                "response" => {
                    if let Some(item) = current.take() {
                        if !item.href.is_empty() {
                            items.push(item);
                        }
                    }
                }
                _ => {}
            },
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
    }
    items
}

fn item_tag(item: &DavItem) -> String {
    if !item.etag.is_empty() {
        item.etag.clone()
    } else {
        format!("{}|{}", item.modified, item.length)
    }
}

fn href_relative(href: &str, root_path: &str) -> Option<String> {
    let decoded = percent_encoding::percent_decode_str(href)
        .decode_utf8_lossy()
        .into_owned();
    let path = if decoded.starts_with("http://") || decoded.starts_with("https://") {
        url::Url::parse(&decoded)
            .map(|u| u.path().to_string())
            .unwrap_or_else(|_| decoded.clone())
    } else {
        decoded
    };
    let normalized = path.trim_end_matches('/');
    let root = root_path.trim_end_matches('/');
    if normalized == root {
        return Some(String::new());
    }
    let prefix = format!("{root}/");
    if let Some(rest) = normalized.strip_prefix(&prefix) {
        return Some(rest.to_string());
    }
    // Some servers return paths without the base prefix; fall back carefully.
    None
}

fn propfind_collection(agent: &ureq::Agent, config: &SyncConfig, url: &str) -> Result<Vec<DavItem>, String> {
    let auth = auth_header(config);
    let target = format!("{}/", url.trim_end_matches('/'));
    match agent
        .request("PROPFIND", &target)
        .set("Authorization", &auth)
        .set("Depth", "1")
        .set("Content-Type", "application/xml; charset=utf-8")
        .send_string(
            r#"<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getlastmodified/><d:getetag/><d:getcontentlength/></d:prop></d:propfind>"#,
        ) {
        Ok(response) => {
            let xml = response
                .into_string()
                .map_err(|e| format!("读取远程目录失败：{e}"))?;
            Ok(parse_multistatus(&xml))
        }
        Err(ureq::Error::Status(404, _)) => Ok(Vec::new()),
        Err(err) => Err(map_request_error(err, "读取远程目录")),
    }
}

fn propfind_file_tag(agent: &ureq::Agent, config: &SyncConfig, url: &str) -> Option<String> {
    let auth = auth_header(config);
    let response = agent
        .request("PROPFIND", url)
        .set("Authorization", &auth)
        .set("Depth", "0")
        .set("Content-Type", "application/xml; charset=utf-8")
        .send_string(
            r#"<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getlastmodified/><d:getetag/><d:getcontentlength/></d:prop></d:propfind>"#,
        )
        .ok()?;
    let xml = response.into_string().ok()?;
    let item = parse_multistatus(&xml).into_iter().next()?;
    Some(item_tag(&item))
}

fn is_syncable_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if lower == STATE_FILE {
        return false;
    }
    Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| SYNC_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn list_remote(
    agent: &ureq::Agent,
    config: &SyncConfig,
    root_url: &str,
    root_path: &str,
) -> Result<BTreeMap<String, RemoteFile>, String> {
    let mut files = BTreeMap::new();
    let mut queue: VecDeque<String> = VecDeque::new();
    queue.push_back(String::new());
    let mut visited = 0usize;

    while let Some(dir_rel) = queue.pop_front() {
        visited += 1;
        if visited > 2000 {
            break;
        }
        let dir_url = join_remote(root_url, &dir_rel);
        let items = propfind_collection(agent, config, &dir_url)?;
        for item in items {
            let Some(rel) = href_relative(&item.href, root_path) else {
                continue;
            };
            if rel.is_empty() {
                continue;
            }
            if rel.split('/').any(|s| s == ".." || s == ".") {
                continue;
            }
            if item.is_dir {
                queue.push_back(rel);
            } else {
                let file_name = rel.rsplit('/').next().unwrap_or(&rel);
                if is_syncable_name(file_name) {
                    files.insert(
                        rel.clone(),
                        RemoteFile {
                            url: join_remote(root_url, &rel),
                            tag: item_tag(&item),
                        },
                    );
                }
            }
        }
    }
    Ok(files)
}

fn hash_bytes(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|b| format!("{b:02x}")).collect()
}

fn list_local(root: &Path) -> Result<BTreeMap<String, LocalFile>, String> {
    let mut files = BTreeMap::new();
    let mut stack: Vec<(PathBuf, String)> = vec![(root.to_path_buf(), String::new())];
    while let Some((dir, rel_prefix)) = stack.pop() {
        let entries = std::fs::read_dir(&dir).map_err(|e| format!("读取本地目录失败：{e}"))?;
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || IGNORED_DIRS.contains(&name.as_str()) {
                continue;
            }
            let path = entry.path();
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            let rel = if rel_prefix.is_empty() {
                name.clone()
            } else {
                format!("{rel_prefix}/{name}")
            };
            if file_type.is_dir() {
                stack.push((path, rel));
            } else if file_type.is_file() && is_syncable_name(&name) {
                let bytes = std::fs::read(&path).map_err(|e| format!("读取文件失败 {rel}：{e}"))?;
                files.insert(
                    rel,
                    LocalFile {
                        path,
                        hash: hash_bytes(&bytes),
                    },
                );
            }
        }
    }
    Ok(files)
}

fn mkcol(agent: &ureq::Agent, auth: &str, url: &str) -> Result<(), String> {
    match agent
        .request("MKCOL", url)
        .set("Authorization", auth)
        .call()
    {
        Ok(_) => Ok(()),
        Err(ureq::Error::Status(405, _)) => Ok(()),
        Err(ureq::Error::Status(401 | 403, _)) => Err("认证失败，请检查用户名和应用密码".into()),
        Err(ureq::Error::Status(409, _)) => Err("远程父目录不存在，请检查 WebDAV 地址与远程目录".into()),
        Err(ureq::Error::Status(code, _)) => Err(format!("创建远程目录失败（HTTP {code}）")),
        Err(ureq::Error::Transport(transport)) => Err(format!("创建远程目录失败：{transport}")),
    }
}

fn ensure_remote_root(agent: &ureq::Agent, config: &SyncConfig) -> Result<String, String> {
    let base = normalize_url(&config.remote_url)?;
    let remote_dir = normalize_remote_dir(&config.remote_dir)?;
    let auth = auth_header(config);
    let mut url = base.clone();
    for segment in remote_dir.split('/').filter(|s| !s.is_empty()) {
        url = format!("{}/{}", url.trim_end_matches('/'), encode_segment(segment));
        mkcol(agent, &auth, &url)?;
    }
    Ok(url)
}

fn ensure_remote_parent(
    agent: &ureq::Agent,
    config: &SyncConfig,
    root_url: &str,
    rel: &str,
) -> Result<(), String> {
    let Some((parent, _)) = rel.rsplit_once('/') else {
        return Ok(());
    };
    if parent.is_empty() {
        return Ok(());
    }
    let auth = auth_header(config);
    let mut current = String::new();
    for segment in parent.split('/') {
        if segment.is_empty() {
            continue;
        }
        if !current.is_empty() {
            current.push('/');
        }
        current.push_str(segment);
        let url = join_remote(root_url, &current);
        mkcol(agent, &auth, &url)?;
    }
    Ok(())
}

fn remote_get(agent: &ureq::Agent, config: &SyncConfig, url: &str) -> Result<Vec<u8>, String> {
    let auth = auth_header(config);
    let response = agent
        .get(url)
        .set("Authorization", &auth)
        .call()
        .map_err(|e| map_request_error(e, "下载远程文件"))?;
    let mut bytes = Vec::new();
    response
        .into_reader()
        .read_to_end(&mut bytes)
        .map_err(|e| format!("读取远程文件失败：{e}"))?;
    Ok(bytes)
}

fn remote_put(
    agent: &ureq::Agent,
    config: &SyncConfig,
    url: &str,
    bytes: &[u8],
) -> Result<(), String> {
    let auth = auth_header(config);
    let response = agent
        .request("PUT", url)
        .set("Authorization", &auth)
        .set("Content-Type", "application/octet-stream")
        .send_bytes(bytes)
        .map_err(|e| map_request_error(e, "上传文件"))?;
    let status = response.status();
    if status >= 200 && status < 300 {
        Ok(())
    } else {
        Err(format!("上传文件失败（HTTP {status}）"))
    }
}

fn remote_delete(agent: &ureq::Agent, config: &SyncConfig, url: &str) -> Result<(), String> {
    let auth = auth_header(config);
    match agent
        .request("DELETE", url)
        .set("Authorization", &auth)
        .call()
    {
        Ok(_) => Ok(()),
        Err(ureq::Error::Status(404, _)) => Ok(()),
        Err(err) => Err(map_request_error(err, "删除远程文件")),
    }
}

fn load_state_file(root: &Path, file_name: &str) -> SyncState {
    let path = root.join(file_name);
    std::fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn save_state_file(root: &Path, file_name: &str, state: &SyncState) -> Result<(), String> {
    let path = root.join(file_name);
    let content =
        serde_json::to_string_pretty(state).map_err(|e| format!("保存同步状态失败：{e}"))?;
    std::fs::write(path, content).map_err(|e| format!("保存同步状态失败：{e}"))
}

fn load_state(root: &Path) -> SyncState {
    load_state_file(root, STATE_FILE)
}

fn save_state(root: &Path, state: &SyncState) -> Result<(), String> {
    save_state_file(root, STATE_FILE, state)
}

fn conflict_path(local_root: &Path, rel: &str, timestamp: &str) -> PathBuf {
    let target = local_root.join(rel);
    let parent = target.parent().unwrap_or(local_root).to_path_buf();
    let file_name = target
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file.md");
    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let ext = Path::new(file_name)
        .extension()
        .and_then(|s| s.to_str())
        .map(|e| format!(".{e}"))
        .unwrap_or_default();
    let mut candidate = format!("{stem} (远程冲突 {timestamp}){ext}");
    let mut index = 2;
    while parent.join(&candidate).exists() {
        candidate = format!("{stem} (远程冲突 {timestamp}-{index}){ext}");
        index += 1;
    }
    parent.join(candidate)
}

struct Counters {
    uploaded: u32,
    downloaded: u32,
    deleted: u32,
    skipped: u32,
    conflicts: u32,
    conflict_files: Vec<String>,
    errors: Vec<String>,
}

fn run_sync(config: SyncConfig) -> Result<SyncSummary, String> {
    let local_root = PathBuf::from(config.local_dir.trim());
    if !local_root.is_dir() {
        return Err("本地同步目录不存在，请先在设置中选择".into());
    }
    if config.username.trim().is_empty() {
        return Err("请填写 WebDAV 用户名".into());
    }
    if config.password.is_empty() {
        return Err("请填写 WebDAV 密码或应用密码".into());
    }

    let agent = make_agent();
    let root_url = ensure_remote_root(&agent, &config)?;
    let root_path = url::Url::parse(&root_url)
        .map(|u| {
            percent_encoding::percent_decode_str(u.path())
                .decode_utf8_lossy()
                .trim_end_matches('/')
                .to_string()
        })
        .unwrap_or_else(|_| String::new());

    let local_files = list_local(&local_root)?;
    let remote_files = list_remote(&agent, &config, &root_url, &root_path)?;
    let target_key = format!(
        "webdav|{}|{}|{}",
        root_url.trim_end_matches('/').to_ascii_lowercase(),
        normalize_remote_dir(&config.remote_dir)?,
        config.username.trim().to_ascii_lowercase()
    );
    let mut state = load_state(&local_root);
    let mut state_dirty = ensure_state_target(&mut state, &target_key);
    let timestamp = chrono::Local::now().format("%Y%m%d-%H%M%S").to_string();
    let mut counters = Counters {
        uploaded: 0,
        downloaded: 0,
        deleted: 0,
        skipped: 0,
        conflicts: 0,
        conflict_files: Vec::new(),
        errors: Vec::new(),
    };

    let mut all_keys: BTreeSet<String> = BTreeSet::new();
    all_keys.extend(local_files.keys().cloned());
    all_keys.extend(remote_files.keys().cloned());
    all_keys.extend(state.entries.keys().cloned());

    for rel in all_keys {
        let local = local_files.get(&rel);
        let remote = remote_files.get(&rel);
        let prev = state.entries.get(&rel).cloned();

        let upload = |counters: &mut Counters, state: &mut SyncState, state_dirty: &mut bool| -> bool {
            let Some(local_file) = local else { return false; };
            let bytes = match std::fs::read(&local_file.path) {
                Ok(b) => b,
                Err(e) => {
                    counters.errors.push(format!("{rel}：读取本地文件失败（{e}）"));
                    return false;
                }
            };
            if let Err(e) = ensure_remote_parent(&agent, &config, &root_url, &rel) {
                counters.errors.push(format!("{rel}：{e}"));
                return false;
            }
            let url = join_remote(&root_url, &rel);
            if let Err(e) = remote_put(&agent, &config, &url, &bytes) {
                counters.errors.push(format!("{rel}：{e}"));
                return false;
            }
            let remote_tag = propfind_file_tag(&agent, &config, &url)
                .unwrap_or_else(|| format!("pending|{}", local_file.hash));
            state.entries.insert(
                rel.clone(),
                StateEntry {
                    local_hash: local_file.hash.clone(),
                    remote_tag,
                },
            );
            *state_dirty = true;
            counters.uploaded += 1;
            true
        };

        let download = |counters: &mut Counters, state: &mut SyncState, state_dirty: &mut bool| -> bool {
            let Some(remote_file) = remote else { return false; };
            let bytes = match remote_get(&agent, &config, &remote_file.url) {
                Ok(b) => b,
                Err(e) => {
                    counters.errors.push(format!("{rel}：{e}"));
                    return false;
                }
            };
            let target = local_root.join(&rel);
            if let Some(parent) = target.parent() {
                if let Err(e) = std::fs::create_dir_all(parent) {
                    counters.errors.push(format!("{rel}：创建本地目录失败（{e}）"));
                    return false;
                }
            }
            if let Err(e) = std::fs::write(&target, &bytes) {
                counters.errors.push(format!("{rel}：写入本地文件失败（{e}）"));
                return false;
            }
            state.entries.insert(
                rel.clone(),
                StateEntry {
                    local_hash: hash_bytes(&bytes),
                    remote_tag: remote_file.tag.clone(),
                },
            );
            *state_dirty = true;
            counters.downloaded += 1;
            true
        };

        match (local, remote, prev) {
            (Some(local_file), Some(remote_file), Some(prev_entry)) => {
                let local_changed = local_file.hash != prev_entry.local_hash;
                let remote_changed = remote_file.tag != prev_entry.remote_tag;
                if !local_changed && !remote_changed {
                    counters.skipped += 1;
                } else if local_changed && !remote_changed {
                    upload(&mut counters, &mut state, &mut state_dirty);
                } else if !local_changed && remote_changed {
                    download(&mut counters, &mut state, &mut state_dirty);
                } else {
                    // Both sides changed: check whether contents are identical first.
                    match remote_get(&agent, &config, &remote_file.url) {
                        Ok(remote_bytes) if hash_bytes(&remote_bytes) == local_file.hash => {
                            state.entries.insert(
                                rel.clone(),
                                StateEntry {
                                    local_hash: local_file.hash.clone(),
                                    remote_tag: remote_file.tag.clone(),
                                },
                            );
                            state_dirty = true;
                            counters.skipped += 1;
                        }
                        Ok(remote_bytes) => {
                            let copy_path = conflict_path(&local_root, &rel, &timestamp);
                            let copy_name = copy_path
                                .strip_prefix(&local_root)
                                .map(|p| p.to_string_lossy().replace('\\', "/"))
                                .unwrap_or_else(|_| rel.clone());
                            if let Err(e) = std::fs::write(&copy_path, &remote_bytes) {
                                counters.errors.push(format!("{rel}：保存冲突副本失败（{e}）"));
                                continue;
                            }
                            if let Err(e) =
                                ensure_remote_parent(&agent, &config, &root_url, &copy_name)
                            {
                                counters.errors.push(format!("{copy_name}：上传冲突副本失败（{e}）"));
                            } else if let Err(e) = remote_put(
                                &agent,
                                &config,
                                &join_remote(&root_url, &copy_name),
                                &remote_bytes,
                            ) {
                                counters.errors.push(format!("{copy_name}：上传冲突副本失败（{e}）"));
                            }
                            if upload(&mut counters, &mut state, &mut state_dirty) {
                                counters.conflicts += 1;
                                counters.conflict_files.push(copy_name);
                            }
                        }
                        Err(e) => counters.errors.push(format!("{rel}：{e}")),
                    }
                }
            }
            (Some(local_file), Some(remote_file), None) => {
                match remote_get(&agent, &config, &remote_file.url) {
                    Ok(remote_bytes) if hash_bytes(&remote_bytes) == local_file.hash => {
                        state.entries.insert(
                            rel.clone(),
                            StateEntry {
                                local_hash: local_file.hash.clone(),
                                remote_tag: remote_file.tag.clone(),
                            },
                        );
                        state_dirty = true;
                        counters.skipped += 1;
                    }
                    Ok(remote_bytes) => {
                        let copy_path = conflict_path(&local_root, &rel, &timestamp);
                        let copy_name = copy_path
                            .strip_prefix(&local_root)
                            .map(|p| p.to_string_lossy().replace('\\', "/"))
                            .unwrap_or_else(|_| rel.clone());
                        if let Err(e) = std::fs::write(&copy_path, &remote_bytes) {
                            counters.errors.push(format!("{rel}：保存冲突副本失败（{e}）"));
                            continue;
                        }
                        if let Err(e) =
                            ensure_remote_parent(&agent, &config, &root_url, &copy_name)
                        {
                            counters.errors.push(format!("{copy_name}：上传冲突副本失败（{e}）"));
                        } else if let Err(e) = remote_put(
                            &agent,
                            &config,
                            &join_remote(&root_url, &copy_name),
                            &remote_bytes,
                        ) {
                            counters.errors.push(format!("{copy_name}：上传冲突副本失败（{e}）"));
                        }
                        if upload(&mut counters, &mut state, &mut state_dirty) {
                            counters.conflicts += 1;
                            counters.conflict_files.push(copy_name);
                        }
                    }
                    Err(e) => counters.errors.push(format!("{rel}：{e}")),
                }
            }
            (Some(local_file), None, Some(prev_entry)) => {
                let local_changed = local_file.hash != prev_entry.local_hash;
                if !local_changed && config.propagate_deletes {
                    match std::fs::remove_file(&local_file.path) {
                        Ok(_) => {
                            state.entries.remove(&rel);
                            state_dirty = true;
                            counters.deleted += 1;
                        }
                        Err(e) => counters.errors.push(format!("{rel}：删除本地文件失败（{e}）")),
                    }
                } else {
                    upload(&mut counters, &mut state, &mut state_dirty);
                }
            }
            (Some(_), None, None) => {
                upload(&mut counters, &mut state, &mut state_dirty);
            }
            (None, Some(remote_file), Some(prev_entry)) => {
                let remote_changed = remote_file.tag != prev_entry.remote_tag;
                if !remote_changed && config.propagate_deletes {
                    match remote_delete(&agent, &config, &remote_file.url) {
                        Ok(_) => {
                            state.entries.remove(&rel);
                            state_dirty = true;
                            counters.deleted += 1;
                        }
                        Err(e) => counters.errors.push(format!("{rel}：{e}")),
                    }
                } else {
                    download(&mut counters, &mut state, &mut state_dirty);
                }
            }
            (None, Some(_), None) => {
                download(&mut counters, &mut state, &mut state_dirty);
            }
            (None, None, Some(_)) => {
                state.entries.remove(&rel);
                state_dirty = true;
            }
            (None, None, None) => {}
        }
    }

    if state_dirty {
        save_state(&local_root, &state)?;
    }

    let mut message = format!(
        "同步完成：上传 {}，下载 {}，跳过 {}",
        counters.uploaded, counters.downloaded, counters.skipped
    );
    if counters.deleted > 0 {
        message.push_str(&format!("，删除 {}", counters.deleted));
    }
    if counters.conflicts > 0 {
        message.push_str(&format!("，冲突 {}", counters.conflicts));
    }
    if !counters.errors.is_empty() {
        message.push_str(&format!("，失败 {}", counters.errors.len()));
    }

    Ok(SyncSummary {
        uploaded: counters.uploaded,
        downloaded: counters.downloaded,
        deleted: counters.deleted,
        skipped: counters.skipped,
        conflicts: counters.conflicts,
        conflict_files: counters.conflict_files,
        errors: counters.errors,
        message,
        synced_at: chrono::Local::now()
            .format("%Y-%m-%d %H:%M:%S")
            .to_string(),
    })
}

fn cloud_provider_label(provider: &str) -> String {
    match provider.trim().to_ascii_lowercase().as_str() {
        "quark" => "夸克网盘".to_string(),
        "baidu" => "百度网盘".to_string(),
        _ => "网盘".to_string(),
    }
}

fn cloud_state_file(provider: &str) -> String {
    let key: String = provider
        .trim()
        .to_ascii_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    let key = if key.is_empty() { "cloud".to_string() } else { key };
    format!(".opentypora-{key}-sync-state.json")
}

/// Two-way synchronize between a local folder and a folder that is synced by the
/// official Quark Netdisk / Baidu Netdisk desktop client.
fn run_cloud_folder_sync(config: LocalCloudSyncConfig) -> Result<SyncSummary, String> {
    let local_root = PathBuf::from(config.local_dir.trim());
    if config.local_dir.trim().is_empty() || !local_root.is_dir() {
        return Err("本地同步目录不存在，请先在设置中选择".into());
    }
    let provider_key = config.provider.trim().to_ascii_lowercase();
    let provider = cloud_provider_label(&provider_key);
    let cloud_dir = config.cloud_dir.trim();
    if cloud_dir.is_empty() {
        return Err(format!("请选择{provider}的本地同步目录"));
    }
    let cloud_root = PathBuf::from(cloud_dir);
    if !cloud_root.is_dir() {
        return Err(format!("{provider}本地同步目录不存在：{cloud_dir}"));
    }
    let remote_dir_name = normalize_remote_dir(&config.remote_dir)?;
    let remote_root = cloud_root.join(&remote_dir_name);
    std::fs::create_dir_all(&remote_root)
        .map_err(|e| format!("创建{provider}同步子目录失败：{e}"))?;

    let local_canon = std::fs::canonicalize(&local_root).unwrap_or_else(|_| local_root.clone());
    let remote_canon = std::fs::canonicalize(&remote_root).unwrap_or_else(|_| remote_root.clone());
    if local_canon == remote_canon
        || remote_canon.starts_with(&local_canon)
        || local_canon.starts_with(&remote_canon)
    {
        return Err("本地同步目录与网盘同步目录不能相同或相互包含，请选择不同的文件夹".into());
    }

    let local_files = list_local(&local_root)?;
    let remote_files = list_local(&remote_root)?;
    let state_file = cloud_state_file(&provider_key);
    let target_key = format!(
        "{}|{}|{}",
        provider_key,
        remote_canon.to_string_lossy().replace('\\', "/"),
        remote_dir_name
    );
    let mut state = load_state_file(&local_root, &state_file);
    let mut state_dirty = ensure_state_target(&mut state, &target_key);
    let timestamp = chrono::Local::now().format("%Y%m%d-%H%M%S").to_string();
    let mut counters = Counters {
        uploaded: 0,
        downloaded: 0,
        deleted: 0,
        skipped: 0,
        conflicts: 0,
        conflict_files: Vec::new(),
        errors: Vec::new(),
    };

    let mut all_keys: BTreeSet<String> = BTreeSet::new();
    all_keys.extend(local_files.keys().cloned());
    all_keys.extend(remote_files.keys().cloned());
    all_keys.extend(state.entries.keys().cloned());

    for rel in all_keys {
        let local = local_files.get(&rel);
        let remote = remote_files.get(&rel);
        let prev = state.entries.get(&rel).cloned();

        let upload = |counters: &mut Counters, state: &mut SyncState, state_dirty: &mut bool| -> bool {
            let Some(local_file) = local else { return false; };
            let bytes = match std::fs::read(&local_file.path) {
                Ok(b) => b,
                Err(e) => {
                    counters.errors.push(format!("{rel}：读取本地文件失败（{e}）"));
                    return false;
                }
            };
            let target = remote_root.join(&rel);
            if let Some(parent) = target.parent() {
                if let Err(e) = std::fs::create_dir_all(parent) {
                    counters.errors.push(format!("{rel}：创建网盘目录失败（{e}）"));
                    return false;
                }
            }
            if let Err(e) = std::fs::write(&target, &bytes) {
                counters.errors.push(format!("{rel}：写入网盘同步目录失败（{e}）"));
                return false;
            }
            state.entries.insert(
                rel.clone(),
                StateEntry {
                    local_hash: local_file.hash.clone(),
                    remote_tag: local_file.hash.clone(),
                },
            );
            *state_dirty = true;
            counters.uploaded += 1;
            true
        };

        let download = |counters: &mut Counters, state: &mut SyncState, state_dirty: &mut bool| -> bool {
            let Some(remote_file) = remote else { return false; };
            let bytes = match std::fs::read(&remote_file.path) {
                Ok(b) => b,
                Err(e) => {
                    counters.errors.push(format!("{rel}：读取网盘同步文件失败（{e}）"));
                    return false;
                }
            };
            let target = local_root.join(&rel);
            if let Some(parent) = target.parent() {
                if let Err(e) = std::fs::create_dir_all(parent) {
                    counters.errors.push(format!("{rel}：创建本地目录失败（{e}）"));
                    return false;
                }
            }
            if let Err(e) = std::fs::write(&target, &bytes) {
                counters.errors.push(format!("{rel}：写入本地文件失败（{e}）"));
                return false;
            }
            state.entries.insert(
                rel.clone(),
                StateEntry {
                    local_hash: hash_bytes(&bytes),
                    remote_tag: remote_file.hash.clone(),
                },
            );
            *state_dirty = true;
            counters.downloaded += 1;
            true
        };

        match (local, remote, prev) {
            (Some(local_file), Some(remote_file), Some(prev_entry)) => {
                let local_changed = local_file.hash != prev_entry.local_hash;
                let remote_changed = remote_file.hash != prev_entry.remote_tag;
                if !local_changed && !remote_changed {
                    counters.skipped += 1;
                } else if local_changed && !remote_changed {
                    upload(&mut counters, &mut state, &mut state_dirty);
                } else if !local_changed && remote_changed {
                    download(&mut counters, &mut state, &mut state_dirty);
                } else if local_file.hash == remote_file.hash {
                    state.entries.insert(
                        rel.clone(),
                        StateEntry {
                            local_hash: local_file.hash.clone(),
                            remote_tag: remote_file.hash.clone(),
                        },
                    );
                    state_dirty = true;
                    counters.skipped += 1;
                } else {
                    match std::fs::read(&remote_file.path) {
                        Ok(remote_bytes) => {
                            let copy_path = conflict_path(&local_root, &rel, &timestamp);
                            let copy_name = copy_path
                                .strip_prefix(&local_root)
                                .map(|p| p.to_string_lossy().replace('\\', "/"))
                                .unwrap_or_else(|_| rel.clone());
                            if let Err(e) = std::fs::write(&copy_path, &remote_bytes) {
                                counters.errors.push(format!("{rel}：保存冲突副本失败（{e}）"));
                                continue;
                            }
                            let remote_copy = remote_root.join(&copy_name);
                            if let Some(parent) = remote_copy.parent() {
                                let _ = std::fs::create_dir_all(parent);
                            }
                            if let Err(e) = std::fs::write(&remote_copy, &remote_bytes) {
                                counters
                                    .errors
                                    .push(format!("{copy_name}：同步冲突副本到网盘失败（{e}）"));
                            }
                            if upload(&mut counters, &mut state, &mut state_dirty) {
                                counters.conflicts += 1;
                                counters.conflict_files.push(copy_name);
                            }
                        }
                        Err(e) => counters
                            .errors
                            .push(format!("{rel}：读取网盘同步文件失败（{e}）")),
                    }
                }
            }
            (Some(local_file), Some(remote_file), None) => {
                if local_file.hash == remote_file.hash {
                    state.entries.insert(
                        rel.clone(),
                        StateEntry {
                            local_hash: local_file.hash.clone(),
                            remote_tag: remote_file.hash.clone(),
                        },
                    );
                    state_dirty = true;
                    counters.skipped += 1;
                } else {
                    match std::fs::read(&remote_file.path) {
                        Ok(remote_bytes) => {
                            let copy_path = conflict_path(&local_root, &rel, &timestamp);
                            let copy_name = copy_path
                                .strip_prefix(&local_root)
                                .map(|p| p.to_string_lossy().replace('\\', "/"))
                                .unwrap_or_else(|_| rel.clone());
                            if let Err(e) = std::fs::write(&copy_path, &remote_bytes) {
                                counters.errors.push(format!("{rel}：保存冲突副本失败（{e}）"));
                                continue;
                            }
                            let remote_copy = remote_root.join(&copy_name);
                            if let Some(parent) = remote_copy.parent() {
                                let _ = std::fs::create_dir_all(parent);
                            }
                            if let Err(e) = std::fs::write(&remote_copy, &remote_bytes) {
                                counters
                                    .errors
                                    .push(format!("{copy_name}：同步冲突副本到网盘失败（{e}）"));
                            }
                            if upload(&mut counters, &mut state, &mut state_dirty) {
                                counters.conflicts += 1;
                                counters.conflict_files.push(copy_name);
                            }
                        }
                        Err(e) => counters
                            .errors
                            .push(format!("{rel}：读取网盘同步文件失败（{e}）")),
                    }
                }
            }
            (Some(local_file), None, Some(prev_entry)) => {
                let local_changed = local_file.hash != prev_entry.local_hash;
                if !local_changed && config.propagate_deletes {
                    match std::fs::remove_file(&local_file.path) {
                        Ok(_) => {
                            state.entries.remove(&rel);
                            state_dirty = true;
                            counters.deleted += 1;
                        }
                        Err(e) => counters
                            .errors
                            .push(format!("{rel}：删除本地文件失败（{e}）")),
                    }
                } else {
                    upload(&mut counters, &mut state, &mut state_dirty);
                }
            }
            (Some(_), None, None) => {
                upload(&mut counters, &mut state, &mut state_dirty);
            }
            (None, Some(remote_file), Some(prev_entry)) => {
                let remote_changed = remote_file.hash != prev_entry.remote_tag;
                if !remote_changed && config.propagate_deletes {
                    match std::fs::remove_file(&remote_file.path) {
                        Ok(_) => {
                            state.entries.remove(&rel);
                            state_dirty = true;
                            counters.deleted += 1;
                        }
                        Err(e) => counters
                            .errors
                            .push(format!("{rel}：删除网盘同步文件失败（{e}）")),
                    }
                } else {
                    download(&mut counters, &mut state, &mut state_dirty);
                }
            }
            (None, Some(_), None) => {
                download(&mut counters, &mut state, &mut state_dirty);
            }
            (None, None, Some(_)) => {
                state.entries.remove(&rel);
                state_dirty = true;
            }
            (None, None, None) => {}
        }
    }

    if state_dirty {
        save_state_file(&local_root, &state_file, &state)?;
    }

    let mut message = format!(
        "{}同步完成：上传 {}，下载 {}，跳过 {}",
        provider, counters.uploaded, counters.downloaded, counters.skipped
    );
    if counters.deleted > 0 {
        message.push_str(&format!("，删除 {}", counters.deleted));
    }
    if counters.conflicts > 0 {
        message.push_str(&format!("，冲突 {}", counters.conflicts));
    }
    if !counters.errors.is_empty() {
        message.push_str(&format!("，失败 {}", counters.errors.len()));
    }

    Ok(SyncSummary {
        uploaded: counters.uploaded,
        downloaded: counters.downloaded,
        deleted: counters.deleted,
        skipped: counters.skipped,
        conflicts: counters.conflicts,
        conflict_files: counters.conflict_files,
        errors: counters.errors,
        message,
        synced_at: chrono::Local::now()
            .format("%Y-%m-%d %H:%M:%S")
            .to_string(),
    })
}

/// Test the local sync directory used by Quark / Baidu Netdisk desktop clients.
#[tauri::command]
pub async fn cloud_folder_test(
    cloud_dir: String,
    remote_dir: String,
    provider: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let label = cloud_provider_label(&provider);
        let trimmed = cloud_dir.trim();
        if trimmed.is_empty() {
            return Err(format!("请选择{label}的本地同步目录"));
        }
        let root = PathBuf::from(trimmed);
        if !root.is_dir() {
            return Err(format!("{label}本地同步目录不存在：{trimmed}"));
        }
        let remote_dir_name = normalize_remote_dir(&remote_dir)?;
        let target = root.join(remote_dir_name);
        std::fs::create_dir_all(&target)
            .map_err(|e| format!("创建{label}同步子目录失败：{e}"))?;
        let probe = target.join(".opentypora-write-test");
        std::fs::write(&probe, b"ok")
            .map_err(|e| format!("{label}本地同步目录无法写入：{e}"))?;
        let _ = std::fs::remove_file(&probe);
        Ok(format!("{label}本地同步目录可访问：{}", target.display()))
    })
    .await
    .map_err(|e| format!("连接测试失败：{e}"))?
}

/// Two-way synchronize a local folder with a folder synced by Quark / Baidu Netdisk.
#[tauri::command]
pub async fn cloud_folder_sync(config: LocalCloudSyncConfig) -> Result<SyncSummary, String> {
    tauri::async_runtime::spawn_blocking(move || run_cloud_folder_sync(config))
        .await
        .map_err(|e| format!("同步失败：{e}"))?
}

/// Test WebDAV connectivity and credentials without modifying anything.
#[tauri::command]
pub async fn webdav_test(url: String, username: String, password: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let base = normalize_url(&url)?;
        let agent = make_agent();
        let raw = format!("{}:{}", username, password);
        let auth = format!(
            "Basic {}",
            base64::engine::general_purpose::STANDARD.encode(raw.as_bytes())
        );
        match agent
            .request("PROPFIND", &format!("{}/", base.trim_end_matches('/')))
            .set("Authorization", &auth)
            .set("Depth", "0")
            .send_string(
                r#"<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>"#,
            ) {
            Ok(_) => Ok("连接成功，认证通过".to_string()),
            Err(ureq::Error::Status(401 | 403, _)) => {
                Err("认证失败，请检查用户名和应用密码".to_string())
            }
            Err(ureq::Error::Status(404, _)) => {
                Ok("服务器可访问（远程目录将在首次同步时创建）".to_string())
            }
            Err(ureq::Error::Status(405, _)) => {
                Ok("服务器可访问，但未确认支持 WebDAV PROPFIND".to_string())
            }
            Err(ureq::Error::Status(code, _)) => Err(format!("连接失败（HTTP {code}）")),
            Err(ureq::Error::Transport(transport)) => Err(format!("连接失败：{transport}")),
        }
    })
    .await
    .map_err(|e| format!("连接测试失败：{e}"))?
}

/// Two-way synchronize a local folder with a WebDAV remote folder.
#[tauri::command]
pub async fn webdav_sync(config: SyncConfig) -> Result<SyncSummary, String> {
    tauri::async_runtime::spawn_blocking(move || run_sync(config))
        .await
        .map_err(|e| format!("同步失败：{e}"))?
}
#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root(name: &str) -> PathBuf {
        let stamp = chrono::Local::now().timestamp_nanos_opt().unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "opentypora-sync-test-{name}-{}-{stamp}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn test_config(
        local: &Path,
        cloud: &Path,
        provider: &str,
        propagate_deletes: bool,
    ) -> LocalCloudSyncConfig {
        LocalCloudSyncConfig {
            local_dir: local.to_string_lossy().to_string(),
            cloud_dir: cloud.to_string_lossy().to_string(),
            provider: provider.to_string(),
            remote_dir: "openTypora".to_string(),
            propagate_deletes,
        }
    }

    #[test]
    fn cloud_folder_sync_uploads_downloads_and_handles_conflicts() {
        let base = temp_root("cloud");
        let local = base.join("local");
        let cloud = base.join("cloud");
        std::fs::create_dir_all(&local).unwrap();
        std::fs::create_dir_all(&cloud).unwrap();

        std::fs::create_dir_all(local.join("notes")).unwrap();
        std::fs::write(local.join("notes").join("a.md"), "hello").unwrap();
        std::fs::write(local.join("plan.xmind"), "xmind-bytes").unwrap();

        let cfg = test_config(&local, &cloud, "quark", false);
        let first = run_cloud_folder_sync(cfg.clone()).unwrap();
        assert_eq!(first.uploaded, 2, "{}", first.message);
        assert_eq!(first.errors.len(), 0);
        let remote_root = cloud.join("openTypora");
        assert_eq!(std::fs::read_to_string(remote_root.join("notes/a.md")).unwrap(), "hello");
        assert!(remote_root.join("plan.xmind").is_file());

        std::fs::write(remote_root.join("remote.md"), "from cloud").unwrap();
        let second = run_cloud_folder_sync(cfg.clone()).unwrap();
        assert_eq!(second.downloaded, 1, "{}", second.message);
        assert_eq!(second.skipped, 2, "{}", second.message);
        assert_eq!(std::fs::read_to_string(local.join("remote.md")).unwrap(), "from cloud");

        std::fs::write(local.join("remote.md"), "local edit").unwrap();
        std::fs::write(remote_root.join("notes/a.md"), "remote edit").unwrap();
        let third = run_cloud_folder_sync(cfg.clone()).unwrap();
        assert_eq!(third.uploaded, 1, "{}", third.message);
        assert_eq!(third.downloaded, 1, "{}", third.message);
        assert_eq!(std::fs::read_to_string(remote_root.join("remote.md")).unwrap(), "local edit");
        assert_eq!(std::fs::read_to_string(local.join("notes/a.md")).unwrap(), "remote edit");

        std::fs::write(local.join("remote.md"), "local conflict side").unwrap();
        std::fs::write(remote_root.join("remote.md"), "remote conflict side").unwrap();
        let fourth = run_cloud_folder_sync(cfg.clone()).unwrap();
        assert_eq!(fourth.conflicts, 1, "{}", fourth.message);
        assert_eq!(fourth.conflict_files.len(), 1);
        let conflict_path = local.join(&fourth.conflict_files[0]);
        assert_eq!(std::fs::read_to_string(&conflict_path).unwrap(), "remote conflict side");
        assert_eq!(
            std::fs::read_to_string(remote_root.join(&fourth.conflict_files[0])).unwrap(),
            "remote conflict side"
        );
        assert_eq!(
            std::fs::read_to_string(remote_root.join("remote.md")).unwrap(),
            "local conflict side"
        );

        std::fs::remove_file(local.join("plan.xmind")).unwrap();
        let fifth = run_cloud_folder_sync(test_config(&local, &cloud, "quark", true)).unwrap();
        assert_eq!(fifth.deleted, 1, "{}", fifth.message);
        assert!(!remote_root.join("plan.xmind").exists());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn cloud_folder_sync_resets_state_when_remote_target_changes() {
        let base = temp_root("target-switch");
        let local = base.join("local");
        let cloud = base.join("cloud");
        std::fs::create_dir_all(&local).unwrap();
        std::fs::create_dir_all(&cloud).unwrap();
        std::fs::write(local.join("keep.md"), "keep me").unwrap();

        let cfg = test_config(&local, &cloud, "baidu", true);
        let first = run_cloud_folder_sync(cfg.clone()).unwrap();
        assert_eq!(first.uploaded, 1, "{}", first.message);
        let old_remote = cloud.join("openTypora/keep.md");
        assert_eq!(std::fs::read_to_string(&old_remote).unwrap(), "keep me");

        let mut switched = cfg.clone();
        switched.remote_dir = "openTypora-new".to_string();
        let second = run_cloud_folder_sync(switched).unwrap();
        assert_eq!(second.deleted, 0, "{}", second.message);
        assert_eq!(second.uploaded, 1, "{}", second.message);
        assert!(local.join("keep.md").is_file());
        assert_eq!(
            std::fs::read_to_string(cloud.join("openTypora-new/keep.md")).unwrap(),
            "keep me"
        );

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn cloud_folder_sync_rejects_nested_directories() {
        let base = temp_root("nested");
        let local = base.join("local");
        let cloud = base.join("local");
        std::fs::create_dir_all(&local).unwrap();
        let result = run_cloud_folder_sync(test_config(&local, &cloud, "baidu", false));
        assert!(result.is_err());
        let _ = std::fs::remove_dir_all(&base);
    }
}