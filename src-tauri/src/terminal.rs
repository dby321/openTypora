use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

type SharedWriter = Arc<Mutex<Option<Box<dyn Write + Send>>>>;
type SharedMaster = Arc<Mutex<Option<Box<dyn MasterPty + Send>>>>;

struct PtySession {
    window_label: String,
    writer: SharedWriter,
    master: SharedMaster,
    killer: Arc<Mutex<Box<dyn ChildKiller + Send + Sync>>>,
    cleanup_dirs: Vec<PathBuf>,
}

pub struct TerminalManager {
    sessions: Mutex<HashMap<String, PtySession>>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct TerminalDataEvent {
    id: String,
    data_base64: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct TerminalExitEvent {
    id: String,
    exit_code: Option<u32>,
}

impl Default for TerminalManager {
    fn default() -> Self {
        crate::ai::cleanup_stale_session_dirs(&std::env::temp_dir());
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }
}

fn is_valid_env_key(key: &str) -> bool {
    let mut chars = key.chars();
    match chars.next() {
        Some(c) if c.is_ascii_alphabetic() || c == '_' => {}
        _ => return false,
    }
    chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

fn build_shell_command(shell: Option<&str>) -> Result<CommandBuilder, String> {
    let choice = shell.unwrap_or("default").trim().to_ascii_lowercase();
    if cfg!(windows) {
        match choice.as_str() {
            "default" | "" | "powershell" | "powershell.exe" => {
                let mut cmd = CommandBuilder::new("powershell.exe");
                cmd.arg("-NoLogo");
                Ok(cmd)
            }
            "pwsh" => {
                let mut cmd = CommandBuilder::new("pwsh.exe");
                cmd.arg("-NoLogo");
                Ok(cmd)
            }
            "cmd" | "cmd.exe" => {
                let exe = std::env::var("COMSPEC").unwrap_or_else(|_| "cmd.exe".into());
                Ok(CommandBuilder::new(exe))
            }
            other => Err(format!("不支持的终端 shell：{other}")),
        }
    } else {
        let default_shell = std::env::var("SHELL").unwrap_or_else(|_| {
            if cfg!(target_os = "macos") { "/bin/zsh".into() } else { "/bin/bash".into() }
        });
        let program = match choice.as_str() {
            "default" | "" => default_shell,
            "bash" => "/bin/bash".into(),
            "zsh" => "/bin/zsh".into(),
            other => return Err(format!("不支持的终端 shell：{other}")),
        };
        let mut cmd = CommandBuilder::new(&program);
        cmd.arg("-l");
        Ok(cmd)
    }
}

fn close_writer(writer: &SharedWriter) {
    if let Ok(mut guard) = writer.lock() {
        *guard = None;
    }
}

fn close_master(master: &SharedMaster) {
    if let Ok(mut guard) = master.lock() {
        *guard = None;
    }
}

/// Kill child first so blocked PTY writes unblock, then non-blockingly drop handles.
fn terminate_session(session: &PtySession) {
    if let Ok(mut killer) = session.killer.lock() {
        let _ = killer.kill();
    }
    if let Ok(mut guard) = session.writer.try_lock() {
        *guard = None;
    }
    if let Ok(mut guard) = session.master.try_lock() {
        *guard = None;
    }
}

fn cleanup_dirs(dirs: &[PathBuf]) {
    for dir in dirs {
        crate::ai::cleanup_session_dir(dir);
    }
}

impl TerminalManager {
    #[cfg(test)]
    pub fn has_session(&self, id: &str) -> bool {
        self.sessions.lock().map(|m| m.contains_key(id)).unwrap_or(false)
    }

    pub fn create_with_callbacks<F, G>(
        &self,
        id: String,
        cols: u16,
        rows: u16,
        cwd: Option<String>,
        shell: Option<String>,
        env: Option<HashMap<String, String>>,
        cleanup_dirs_input: Vec<PathBuf>,
        window_label: String,
        on_data: F,
        on_exit: G,
    ) -> Result<(), String>
    where
        F: Fn(String, String) + Send + 'static,
        G: Fn(String, Option<u32>) + Send + 'static,
    {
        if id.trim().is_empty() {
            return Err("终端会话 id 不能为空".into());
        }
        for dir in &cleanup_dirs_input {
            if !crate::ai::is_safe_session_temp_dir(dir) {
                return Err(format!("拒绝登记不受信任的会话清理目录：{}", dir.display()));
            }
        }
        {
            let map = self.sessions.lock().map_err(|e| format!("会话锁异常：{e}"))?;
            if map.contains_key(&id) {
                return Err(format!("终端会话已存在：{id}"));
            }
        }

        let mut cmd = build_shell_command(shell.as_deref()).map_err(|e| {
            cleanup_dirs(&cleanup_dirs_input);
            e
        })?;
        if let Some(dir) = cwd.filter(|s| !s.trim().is_empty()) {
            let p = Path::new(&dir);
            if !p.is_dir() {
                cleanup_dirs(&cleanup_dirs_input);
                return Err(format!("工作目录不存在：{dir}"));
            }
            cmd.cwd(p);
        } else if let Ok(home) = crate::ai::home_dir() {
            cmd.cwd(home);
        }
        if let Some(envs) = env {
            for (k, v) in envs {
                if is_valid_env_key(&k) {
                    cmd.env(k, v);
                }
            }
        }
        if !cfg!(windows) {
            cmd.env("TERM", "xterm-256color");
            cmd.env("COLORTERM", "truecolor");
        }

        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: rows.clamp(2, 200),
                cols: cols.clamp(2, 400),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| {
                cleanup_dirs(&cleanup_dirs_input);
                format!("创建伪终端失败：{e}")
            })?;

        let portable_pty::PtyPair { slave, master } = pair;
        let mut reader = master.try_clone_reader().map_err(|e| {
            cleanup_dirs(&cleanup_dirs_input);
            format!("克隆 PTY 读取流失败：{e}")
        })?;
        let writer = master.take_writer().map_err(|e| {
            cleanup_dirs(&cleanup_dirs_input);
            format!("获取 PTY 写入流失败：{e}")
        })?;
        let child = slave.spawn_command(cmd).map_err(|e| {
            cleanup_dirs(&cleanup_dirs_input);
            format!("启动 shell 进程失败：{e}")
        })?;
        drop(slave);

        let killer = child.clone_killer();
        let child_arc: Arc<Mutex<Box<dyn portable_pty::Child + Send + Sync>>> =
            Arc::new(Mutex::new(child));
        let writer_shared: SharedWriter = Arc::new(Mutex::new(Some(writer)));
        let master_shared: SharedMaster = Arc::new(Mutex::new(Some(master)));

        {
            let mut map = self.sessions.lock().map_err(|e| format!("会话锁异常：{e}"))?;
            map.insert(
                id.clone(),
                PtySession {
                    window_label: window_label.clone(),
                    writer: writer_shared.clone(),
                    master: master_shared.clone(),
                    killer: Arc::new(Mutex::new(killer)),
                    cleanup_dirs: cleanup_dirs_input.clone(),
                },
            );
        }

        let reader_id = id.clone();
        let writer_for_reader = writer_shared.clone();
        std::thread::Builder::new()
            .name(format!("opentypora-pty-r-{reader_id}"))
            .spawn(move || {
                let mut buf = [0u8; 8192];
                loop {
                    match reader.read(&mut buf) {
                        Ok(0) | Err(_) => break,
                        Ok(n) => {
                            on_data(reader_id.clone(), STANDARD.encode(&buf[..n]));
                        }
                    }
                }
                close_writer(&writer_for_reader);
            })
            .map_err(|e| {
                let _ = self.kill_session(&id);
                format!("启动 PTY 读取线程失败：{e}")
            })?;

        let exit_id = id.clone();
        let exit_writer = writer_shared.clone();
        let exit_master = master_shared.clone();
        let exit_cleanup_dirs = cleanup_dirs_input.clone();
        std::thread::Builder::new()
            .name(format!("opentypora-pty-e-{exit_id}"))
            .spawn(move || {
                let mut exit_code: Option<u32> = None;
                loop {
                    let mut guard = match child_arc.lock() {
                        Ok(g) => g,
                        Err(_) => break,
                    };
                    let probe = guard.try_wait();
                    drop(guard);
                    match probe {
                        Ok(Some(st)) => {
                            exit_code = Some(st.exit_code());
                            break;
                        }
                        Ok(None) => {
                            std::thread::sleep(Duration::from_millis(100));
                        }
                        Err(_) => break,
                    }
                }
                close_writer(&exit_writer);
                close_master(&exit_master);
                cleanup_dirs(&exit_cleanup_dirs);
                on_exit(exit_id, exit_code);
            })
            .map_err(|e| {
                let _ = self.kill_session(&id);
                format!("启动 PTY 退出侦测线程失败：{e}")
            })?;

        Ok(())
    }

    #[cfg(test)]
    pub fn write_bytes(&self, id: &str, bytes: &[u8]) -> Result<(), String> {
        let writer = {
            let map = self.sessions.lock().map_err(|e| format!("会话锁异常：{e}"))?;
            map.get(id).map(|s| s.writer.clone())
        }
        .ok_or_else(|| "终端会话不存在或已退出".to_string())?;
        let mut guard = writer.lock().map_err(|e| format!("写入锁异常：{e}"))?;
        let w = guard.as_mut().ok_or_else(|| "终端会话已退出".to_string())?;
        w.write_all(bytes).map_err(|e| format!("写入终端失败：{e}"))?;
        w.flush().map_err(|e| format!("刷新终端输入失败：{e}"))
    }

    pub fn resize_session(&self, id: &str, cols: u16, rows: u16) -> Result<(), String> {
        let master = {
            let map = self.sessions.lock().map_err(|e| format!("会话锁异常：{e}"))?;
            map.get(id).map(|s| s.master.clone())
        }
        .ok_or_else(|| "终端会话不存在或已退出".to_string())?;
        let guard = master.lock().map_err(|e| format!("尺寸锁异常：{e}"))?;
        let m = guard.as_ref().ok_or_else(|| "终端会话已退出".to_string())?;
        m.resize(PtySize {
            rows: rows.clamp(2, 200),
            cols: cols.clamp(2, 400),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("调整终端尺寸失败：{e}"))
    }

    pub fn remove_and_cleanup(&self, id: &str) {
        let removed = self.sessions.lock().ok().and_then(|mut m| m.remove(id));
        if let Some(session) = removed {
            close_writer(&session.writer);
            close_master(&session.master);
            cleanup_dirs(&session.cleanup_dirs);
        }
    }

    pub fn kill_session(&self, id: &str) -> Result<(), String> {
        let removed = self.sessions.lock().ok().and_then(|mut m| m.remove(id));
        if let Some(session) = removed {
            terminate_session(&session);
            cleanup_dirs(&session.cleanup_dirs);
        }
        Ok(())
    }

    pub fn kill_window_sessions(&self, window_label: &str) {
        let owned: Vec<PtySession> = {
            if let Ok(mut map) = self.sessions.lock() {
                let keys: Vec<String> = map
                    .iter()
                    .filter(|(_, s)| s.window_label == window_label)
                    .map(|(k, _)| k.clone())
                    .collect();
                keys.iter().filter_map(|k| map.remove(k)).collect()
            } else {
                Vec::new()
            }
        };
        for session in owned {
            terminate_session(&session);
            cleanup_dirs(&session.cleanup_dirs);
        }
    }

    pub fn kill_all(&self) {
        let all: Vec<PtySession> = {
            if let Ok(mut map) = self.sessions.lock() {
                map.drain().map(|(_, s)| s).collect()
            } else {
                Vec::new()
            }
        };
        for session in all {
            terminate_session(&session);
            cleanup_dirs(&session.cleanup_dirs);
        }
    }
}

#[tauri::command]
pub async fn terminal_create(
    window: WebviewWindow,
    app: AppHandle,
    state: State<'_, TerminalManager>,
    id: String,
    cols: u16,
    rows: u16,
    cwd: Option<String>,
    shell: Option<String>,
    env: Option<HashMap<String, String>>,
    cleanup_dirs: Option<Vec<String>>,
) -> Result<(), String> {
    let dirs: Vec<PathBuf> = cleanup_dirs
        .unwrap_or_default()
        .into_iter()
        .map(PathBuf::from)
        .collect();
    let label_for_data = window.label().to_string();
    let label_for_exit = label_for_data.clone();
    let app_for_data = app.clone();
    let app_for_exit = app.clone();
    state.create_with_callbacks(
        id,
        cols,
        rows,
        cwd,
        shell,
        env,
        dirs,
        window.label().to_string(),
        move |sid, data_base64| {
            let _ = app_for_data.emit_to(
                label_for_data.as_str(),
                "terminal:data",
                TerminalDataEvent { id: sid, data_base64 },
            );
        },
        move |sid, code| {
            let _ = app_for_exit.emit_to(
                label_for_exit.as_str(),
                "terminal:exit",
                TerminalExitEvent { id: sid.clone(), exit_code: code },
            );
            app_for_exit
                .state::<TerminalManager>()
                .remove_and_cleanup(&sid);
        },
    )
}

#[tauri::command]
pub async fn terminal_write(
    state: State<'_, TerminalManager>,
    id: String,
    data_base64: String,
) -> Result<(), String> {
    let bytes = STANDARD
        .decode(data_base64)
        .map_err(|e| format!("终端输入解码失败：{e}"))?;
    let writer = {
        let map = state.sessions.lock().map_err(|e| format!("会话锁异常：{e}"))?;
        map.get(&id).map(|s| s.writer.clone())
    }
    .ok_or_else(|| "终端会话不存在或已退出".to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = writer.lock().map_err(|e| format!("写入锁异常：{e}"))?;
        let w = guard.as_mut().ok_or_else(|| "终端会话已退出".to_string())?;
        w.write_all(&bytes).map_err(|e| format!("写入终端失败：{e}"))?;
        w.flush().map_err(|e| format!("刷新终端失败：{e}"))
    })
    .await
    .map_err(|e| format!("终端写入任务失败：{e}"))?
}

#[tauri::command]
pub fn terminal_resize(
    state: State<'_, TerminalManager>,
    id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    state.resize_session(&id, cols, rows)
}

fn interrupt_sequence() -> &'static [u8] {
    if cfg!(windows) {
        // ConPTY is opened with PSEUDOCONSOLE_WIN32_INPUT_MODE by portable-pty 0.9;
        // send a Win32-input-mode CSI key record for Ctrl+C (Vk=67, Sc=46, Uc=3, Kd=1, Cs=LEFT_CTRL_PRESSED=8).
        b"\x1b[67;46;3;1;8;1_\x1b[67;46;3;0;8;1_"
    } else {
        b"\x03"
    }
}

#[tauri::command]
pub async fn terminal_interrupt(
    state: State<'_, TerminalManager>,
    id: String,
) -> Result<(), String> {
    let writer = {
        let map = state.sessions.lock().map_err(|e| format!("会话锁异常：{e}"))?;
        map.get(&id).map(|s| s.writer.clone())
    }
    .ok_or_else(|| "终端会话不存在或已退出".to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = writer.lock().map_err(|e| format!("写入锁异常：{e}"))?;
        let w = guard.as_mut().ok_or_else(|| "终端会话已退出".to_string())?;
        w.write_all(interrupt_sequence()).map_err(|e| format!("发送中断信号失败：{e}"))?;
        w.flush().map_err(|e| format!("刷新终端输入失败：{e}"))
    })
    .await
    .map_err(|e| format!("中断任务失败：{e}"))?
}

#[tauri::command]
pub fn terminal_kill(
    state: State<'_, TerminalManager>,
    id: String,
) -> Result<(), String> {
    state.kill_session(&id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_codex_dir(tag: &str) -> PathBuf {
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("opentypora-codex-{tag}-{}-{stamp}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn untrusted_cleanup_dir_is_rejected_before_spawning() {
        let manager = TerminalManager::default();
        let bad = std::env::temp_dir().join("definitely-not-ours");
        let res = manager.create_with_callbacks(
            "reject-test".into(),
            80,
            24,
            None,
            None,
            None,
            vec![bad],
            "test".into(),
            |_, _| {},
            |_, _| {},
        );
        assert!(res.is_err());
        assert!(!manager.has_session("reject-test"));
    }

    #[test]
    fn real_pty_executes_shell_with_env_resize_and_exit_cleanup() {
        let manager = Arc::new(TerminalManager::default());
        let manager_for_cpr = manager.clone();
        let temp_dir = make_temp_codex_dir("pty-test");
        let chunks: Arc<Mutex<Vec<u8>>> = Arc::new(Mutex::new(Vec::new()));
        let chunks_cb = chunks.clone();
        let (tx, rx) = mpsc::channel();

        let cmd_text = if cfg!(windows) {
            "echo marker-abc&echo %OPENTYPORA_TEST_TOKEN%&exit 7\r".to_string()
        } else {
            "printf '%s\\n' marker-abc \"$OPENTYPORA_TEST_TOKEN\"; exit 7\r".to_string()
        };

        manager.create_with_callbacks(
            "pty-unit-1".into(),
            80,
            24,
            None,
            Some(if cfg!(windows) { "cmd" } else { "bash" }.into()),
            Some(HashMap::from([("OPENTYPORA_TEST_TOKEN".into(), "token-value-xyz".into())])),
            vec![temp_dir.clone()],
            "test".into(),
            move |_id, b64| {
                if let Ok(bytes) = STANDARD.decode(b64) {
                    // Minimal terminal cursor-position-report reply for ConPTY DSR queries.
                    if bytes.windows(4).any(|w| w == b"\x1b[6n") {
                        let _ = manager_for_cpr.write_bytes("pty-unit-1", b"\x1b[1;1R");
                    }
                    if let Ok(mut buf) = chunks_cb.lock() {
                        buf.extend_from_slice(&bytes);
                    }
                }
            },
            move |_id, code| {
                let _ = tx.send(code);
            },
        )
        .unwrap();

        assert!(manager.has_session("pty-unit-1"));
        manager.resize_session("pty-unit-1", 120, 40).unwrap();
        manager.write_bytes("pty-unit-1", cmd_text.as_bytes()).unwrap();

        let received = match rx.recv_timeout(Duration::from_secs(8)) {
            Ok(v) => v,
            Err(e) => {
                let raw = chunks.lock().map(|b| b.clone()).unwrap_or_default();
                let text = String::from_utf8_lossy(&raw);
                let escaped: String = text.chars().flat_map(|c| c.escape_debug()).take(1500).collect();
                panic!("PTY exit timeout ({e}); captured bytes={} output=\n{escaped}", raw.len());
            }
        };
        assert_eq!(received, Some(7), "expected explicit exit code 7 from shell");
        manager.remove_and_cleanup("pty-unit-1");

        let raw = chunks.lock().unwrap().clone();
        let text = String::from_utf8_lossy(&raw);
        assert!(text.contains("marker-abc"), "pty output missing marker");
        assert!(text.contains("token-value-xyz"), "pty env var missing");
        assert!(!temp_dir.exists(), "cleanup dir should be removed after session cleanup");
        assert!(!manager.has_session("pty-unit-1"));
    }

    #[test]
    fn conpty_interrupt_sequence_stops_running_long_command() {
        if !cfg!(windows) {
            return; // Tested on Unix via ordinary \x03 semantics or skipped on non-Windows CI fast path
        }
        let manager = Arc::new(TerminalManager::default());
        let manager_cpr = manager.clone();
        let chunks: Arc<Mutex<Vec<u8>>> = Arc::new(Mutex::new(Vec::new()));
        let chunks_cb = chunks.clone();

        manager.create_with_callbacks(
            "pty-int-test".into(),
            120,
            30,
            None,
            Some("cmd".into()),
            None,
            Vec::new(),
            "test".into(),
            move |_id, b64| {
                if let Ok(bytes) = STANDARD.decode(b64) {
                    if bytes.windows(4).any(|w| w == b"\x1b[6n") {
                        let _ = manager_cpr.write_bytes("pty-int-test", b"\x1b[1;1R");
                    }
                    if let Ok(mut buf) = chunks_cb.lock() {
                        buf.extend_from_slice(&bytes);
                    }
                }
            },
            |_, _| {},
        )
        .unwrap();

        // Give cmd a moment to start and emit initial prompt
        std::thread::sleep(Duration::from_millis(600));
        manager.write_bytes("pty-int-test", b"ping -n 60 127.0.0.1\r").unwrap();
        std::thread::sleep(Duration::from_millis(1500));
        // Write the exact bytes interrupt_sequence() would emit, via manager writer
        manager.write_bytes("pty-int-test", interrupt_sequence()).unwrap();
        std::thread::sleep(Duration::from_millis(800));
        manager.write_bytes("pty-int-test", b"echo AFTER_CTRL_C_MARKER\r").unwrap();

        let start = std::time::Instant::now();
        let mut found = false;
        while start.elapsed() < Duration::from_secs(8) {
            std::thread::sleep(Duration::from_millis(200));
            let raw = chunks.lock().map(|b| b.clone()).unwrap_or_default();
            let text = String::from_utf8_lossy(&raw);
            if text.matches("AFTER_CTRL_C_MARKER").count() >= 2 {
                found = true;
                break;
            }
        }
        let raw = chunks.lock().map(|b| b.clone()).unwrap_or_default();
        let tail_text: String = String::from_utf8_lossy(&raw).chars().flat_map(|c| c.escape_debug()).collect::<String>().chars().rev().take(900).collect::<String>().chars().rev().collect();
        manager.kill_session("pty-int-test").ok();
        assert!(found, "Ctrl+C sequence did not interrupt ping and restore shell prompt. tail output:\n{tail_text}");
    }

    #[test]
    fn kill_all_clears_sessions_and_temp_dirs() {
        let manager = TerminalManager::default();
        let temp_dir = make_temp_codex_dir("killall-test");
        manager.create_with_callbacks(
            "pty-killall-1".into(),
            80,
            24,
            None,
            None,
            None,
            vec![temp_dir.clone()],
            "test".into(),
            |_, _| {},
            |_, _| {},
        )
        .unwrap();
        assert!(manager.has_session("pty-killall-1"));
        manager.kill_all();
        assert!(!manager.has_session("pty-killall-1"));
        assert!(!temp_dir.exists());
    }

    #[test]
    fn window_destroy_cleanup_kills_only_matching_window_sessions() {
        let manager = TerminalManager::default();
        for (id, label) in [("w1-a", "window-1"), ("w1-b", "window-1"), ("w2-a", "window-2")] {
            manager
                .create_with_callbacks(
                    id.into(),
                    80,
                    24,
                    None,
                    Some(if cfg!(windows) { "cmd" } else { "bash" }.into()),
                    None,
                    Vec::new(),
                    label.into(),
                    |_, _| {},
                    |_, _| {},
                )
                .unwrap();
        }
        manager.kill_window_sessions("window-1");
        assert!(!manager.has_session("w1-a"));
        assert!(!manager.has_session("w1-b"));
        assert!(manager.has_session("w2-a"));
        manager.kill_all();
        assert!(!manager.has_session("w2-a"));
    }
}