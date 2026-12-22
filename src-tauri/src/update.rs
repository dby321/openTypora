use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::time::Duration;

const LATEST_RELEASE_API: &str = "https://api.github.com/repos/dby321/openTypora/releases/latest";

#[derive(Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    body: Option<String>,
    html_url: String,
    #[serde(default)]
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAsset {
    pub name: String,
    pub url: String,
    pub size: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current: String,
    pub latest: String,
    pub has_update: bool,
    pub name: String,
    pub notes: String,
    pub url: String,
    pub published_at: String,
    pub assets: Vec<UpdateAsset>,
}

fn parse_version_parts(raw: &str) -> Vec<u64> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let core = trimmed.split(['-', '+']).next().unwrap_or("");
    core.split('.')
        .map(|part| {
            part.chars()
                .take_while(|c| c.is_ascii_digit())
                .collect::<String>()
                .parse::<u64>()
                .unwrap_or(0)
        })
        .collect()
}

fn compare_versions(a: &str, b: &str) -> Ordering {
    let pa = parse_version_parts(a);
    let pb = parse_version_parts(b);
    let len = pa.len().max(pb.len());
    for i in 0..len {
        let x = *pa.get(i).unwrap_or(&0);
        let y = *pb.get(i).unwrap_or(&0);
        match x.cmp(&y) {
            Ordering::Equal => continue,
            ord => return ord,
        }
    }
    Ordering::Equal
}

fn fetch_latest(current_version: &str) -> Result<UpdateInfo, String> {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(20))
        .user_agent("openTypora-UpdateChecker")
        .build();
    let response = agent
        .get(LATEST_RELEASE_API)
        .set("Accept", "application/vnd.github+json")
        .call()
        .map_err(|err| match err {
            ureq::Error::Status(404, _) => "项目暂时还没有已发布的版本".to_string(),
            ureq::Error::Status(403, _) => "GitHub API 请求过于频繁，请稍后再试".to_string(),
            ureq::Error::Status(code, _) => format!("检查更新失败（HTTP {code}）"),
            ureq::Error::Transport(transport) => format!("网络请求失败：{transport}"),
        })?;

    let release: GhRelease = response
        .into_json()
        .map_err(|e| format!("解析更新信息失败：{e}"))?;
    let latest = release.tag_name.trim_start_matches(['v', 'V']).to_string();
    let has_update = compare_versions(&latest, current_version) == Ordering::Greater;

    Ok(UpdateInfo {
        current: current_version.to_string(),
        latest,
        has_update,
        name: release.name.unwrap_or_else(|| release.tag_name.clone()),
        notes: release.body.unwrap_or_default(),
        url: release.html_url,
        published_at: release.published_at.unwrap_or_default(),
        assets: release
            .assets
            .into_iter()
            .map(|a| UpdateAsset {
                name: a.name,
                url: a.browser_download_url,
                size: a.size,
            })
            .collect(),
    })
}

/// Query the latest GitHub release and compare it with the running version.
#[tauri::command]
pub async fn check_update(current_version: String) -> Result<UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(move || fetch_latest(&current_version))
        .await
        .map_err(|e| format!("检查更新失败：{e}"))?
}
