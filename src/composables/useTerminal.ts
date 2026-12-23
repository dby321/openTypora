import { nextTick, ref, watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { Terminal, type ITheme } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import type { AiProfile } from './useSettings'
import { buildProfileEnv, toAiConfigInput } from './useAi'
import { openExternalUrl } from './useBrowser'
import { isDark } from './useTheme'
import { showToast } from './useToast'
import { workspaceRoot } from './useWorkspace'
import { base64ToBytes, bytesToBase64, normalizeShellChoice } from '../utils/terminalHelpers'

export interface TerminalSessionInfo {
  id: string
  title: string
  shellLabel: string
  cwd: string
  profileId?: string
  profileName?: string
  exited: boolean
  exitCode: number | null
}

export interface CreateTerminalOptions {
  shell?: string
  profile?: AiProfile | null
  launch?: 'claude' | 'codex'
  cwd?: string
}

interface XtermHandle {
  term: Terminal
  fit: FitAddon
  opened: boolean
  element: HTMLElement | null
  observer: ResizeObserver | null
  rafId: number | null
}

const CWD_STORAGE_KEY = 'opentypora-terminal-cwd'
const HEIGHT_STORAGE_KEY = 'opentypora-terminal-height'
const BACKTICK = String.fromCharCode(96)

function readInitialHeight(): number {
  const raw = Number(localStorage.getItem(HEIGHT_STORAGE_KEY) || '')
  return Number.isFinite(raw) && raw >= 140 && raw <= 720 ? raw : 280
}

export const terminalOpen = ref(false)
export const terminalHeight = ref(readInitialHeight())
export const terminalMaximized = ref(false)
export const sessions = ref<TerminalSessionInfo[]>([])
export const activeSessionId = ref<string | null>(null)
export const defaultNewProfileId = ref('')

const handles = new Map<string, XtermHandle>()
let listenersPromise: Promise<void> | null = null
const unlistenFns: UnlistenFn[] = []
let isWindowsClient = false

if (typeof navigator !== 'undefined') {
  isWindowsClient = navigator.userAgent.includes('Windows')
}

export function defaultShellForPlatform(): string {
  return isWindowsClient ? 'powershell' : 'default'
}

export function shellOptionsForPlatform(): Array<{ value: string; label: string }> {
  return isWindowsClient
    ? [
        { value: 'powershell', label: 'PowerShell' },
        { value: 'pwsh', label: 'pwsh' },
        { value: 'cmd', label: 'CMD' },
      ]
    : [
        { value: 'default', label: '默认 Shell' },
        { value: 'bash', label: 'Bash' },
        { value: 'zsh', label: 'Zsh' },
      ]
}

function xtermTheme(dark: boolean): ITheme {
  return dark
    ? {
        background: '#0c0c11',
        foreground: '#e8e8ee',
        cursor: '#818cf8',
        cursorAccent: '#0c0c11',
        selectionBackground: 'rgba(129, 140, 248, 0.28)',
        black: '#0c0c11',
        red: '#f87171',
        green: '#4ade80',
        yellow: '#facc15',
        blue: '#818cf8',
        magenta: '#c084fc',
        cyan: '#22d3ee',
        white: '#e8e8ee',
        brightBlack: '#52525b',
        brightRed: '#fca5a5',
        brightGreen: '#86efac',
        brightYellow: '#fde047',
        brightBlue: '#a5b4fc',
        brightMagenta: '#d8b4fe',
        brightCyan: '#67e8f9',
        brightWhite: '#fafafa',
      }
    : {
        background: '#ffffff',
        foreground: '#17171c',
        cursor: '#4f46e5',
        cursorAccent: '#ffffff',
        selectionBackground: 'rgba(79, 70, 229, 0.16)',
        black: '#27272a',
        red: '#dc2626',
        green: '#16a34a',
        yellow: '#ca8a04',
        blue: '#4f46e5',
        magenta: '#9333ea',
        cyan: '#0891b2',
        white: '#f4f4f5',
        brightBlack: '#71717a',
        brightRed: '#ef4444',
        brightGreen: '#22c55e',
        brightYellow: '#eab308',
        brightBlue: '#6366f1',
        brightMagenta: '#a855f7',
        brightCyan: '#06b6d4',
        brightWhite: '#18181b',
      }
}

function ensureListeners(): Promise<void> {
  if (listenersPromise) return listenersPromise
  listenersPromise = (async () => {
    if (!isTauri()) return
    const unData = await listen<{ id: string; dataBase64: string }>('terminal:data', (ev) => {
      const handle = handles.get(ev.payload.id)
      if (handle) handle.term.write(base64ToBytes(ev.payload.dataBase64))
    })
    const unExit = await listen<{ id: string; exitCode: number | null }>('terminal:exit', (ev) => {
      const s = sessions.value.find((item) => item.id === ev.payload.id)
      if (s) {
        s.exited = true
        s.exitCode = ev.payload.exitCode
      }
      const handle = handles.get(ev.payload.id)
      if (handle) {
        handle.term.write('\r\n\x1b[90m[进程已退出，退出码 ' + (ev.payload.exitCode ?? '-') + ']\x1b[0m\r\n')
      }
    })
    unlistenFns.push(unData, unExit)
  })()
  return listenersPromise
}

function buildXterm(id: string): XtermHandle {
  const term = new Terminal({
    fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
    fontSize: 13,
    lineHeight: 1.25,
    cursorBlink: true,
    scrollback: 6000,
    convertEol: false,
    allowTransparency: false,
    theme: xtermTheme(isDark.value),
  })
  const fit = new FitAddon()
  term.loadAddon(fit)
  term.loadAddon(
    new WebLinksAddon((_event, uri) => {
      void openExternalUrl(uri)
    }),
  )
  term.onData((data) => {
    void writeToSession(id, data)
  })
  term.attachCustomKeyEventHandler((event) => {
    if (event.type !== 'keydown') return true
    if ((event.ctrlKey || event.metaKey) && (event.key === BACKTICK || event.code === 'Backquote')) {
      toggleTerminal()
      return false
    }
    if (event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'c') {
      event.preventDefault()
      event.stopPropagation()
      if (term.hasSelection()) {
        void navigator.clipboard?.writeText(term.getSelection())
        term.clearSelection()
      } else {
        void interruptSession(id)
      }
      return false
    }
    if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'c') {
      if (term.hasSelection()) {
        const sel = term.getSelection()
        void navigator.clipboard?.writeText(sel)
        term.clearSelection()
      }
      return false
    }
    if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'v') {
      void navigator.clipboard?.readText().then((text) => {
        if (text) void writeToSession(id, text)
      })
      return false
    }
    return true
  })

  return { term, fit, opened: false, element: null, observer: null, rafId: null }
}

function fitAndResizeSession(id: string) {
  const handle = handles.get(id)
  if (!handle || !handle.opened || !handle.element) return
  if (handle.element.clientWidth <= 0 || handle.element.clientHeight <= 0) return
  try {
    handle.fit.fit()
  } catch {
    return
  }
  const { cols, rows } = handle.term
  if (cols > 1 && rows > 1) {
    void invoke('terminal_resize', { id, cols, rows }).catch(() => {})
  }
}

function scheduleFit(id: string) {
  if (!id) return
  const handle = handles.get(id)
  if (!handle) return
  if (handle.rafId !== null) cancelAnimationFrame(handle.rafId)
  handle.rafId = requestAnimationFrame(() => {
    handle.rafId = null
    fitAndResizeSession(id)
  })
}

export function attachTerminalElement(id: string, el: HTMLElement | null) {
  const handle = handles.get(id)
  if (!handle) return
  if (handle.element === el && handle.opened) return
  if (handle.observer) {
    handle.observer.disconnect()
    handle.observer = null
  }
  handle.element = el
  if (!el) return
  if (!handle.opened) {
    handle.term.open(el)
    handle.opened = true
    scheduleFit(id)
  }
  if (typeof ResizeObserver !== 'undefined') {
    handle.observer = new ResizeObserver(() => scheduleFit(id))
    handle.observer.observe(el)
  }
}

function resolveDefaultCwd(): string {
  if (workspaceRoot.value && workspaceRoot.value.trim()) return workspaceRoot.value
  return localStorage.getItem(CWD_STORAGE_KEY) || ''
}

export async function createTerminalSession(options: CreateTerminalOptions = {}): Promise<string | null> {
  if (!isTauri()) {
    showToast('集成 PTY 终端仅在桌面应用中可用', 'info')
    return null
  }
  await ensureListeners()

  const id = 'term-' + crypto.randomUUID()
  const shell = normalizeShellChoice(options.shell || defaultShellForPlatform())
  const profile = options.profile ?? null
  const env: Record<string, string> = profile ? buildProfileEnv(profile) : {}
  const cleanupDirs: string[] = []

  if (profile && profile.type === 'codex') {
    try {
      const homeDir = await invoke<string>('prepare_codex_session_home', { input: toAiConfigInput(profile) })
      env.CODEX_HOME = homeDir
      cleanupDirs.push(homeDir)
    } catch (err) {
      showToast('准备 Codex 会话环境失败：' + String(err), 'error', 4200)
      return null
    }
  }

  const preferredCwd = (options.cwd ?? resolveDefaultCwd()).trim()
  const shellLabel = shell === 'powershell' ? 'powershell' : shell === 'default' ? (isWindowsClient ? 'powershell' : 'shell') : shell
  const cols = 100
  const rows = 28

  // Only the final attempt registers cleanupDirs with the backend: backend cleans them on failure,
  // and a failed first cwd attempt is immediately retried with cwd=null.
  const createArgs = (useCwd: string | null, registerCleanup: boolean) => ({
    id,
    cols,
    rows,
    cwd: useCwd || null,
    shell,
    env: Object.keys(env).length > 0 ? env : null,
    cleanupDirs: registerCleanup && cleanupDirs.length > 0 ? cleanupDirs : null,
  })

  const handle = buildXterm(id)
  handles.set(id, handle)

  try {
    try {
      if (preferredCwd) {
        await invoke('terminal_create', createArgs(preferredCwd, false))
      } else {
        await invoke('terminal_create', createArgs(null, true))
      }
    } catch (firstErr) {
      if (preferredCwd) {
        await invoke('terminal_create', createArgs(null, true))
      } else {
        throw firstErr
      }
    }
  } catch (err) {
    handle.term.dispose()
    handles.delete(id)
    showToast('启动终端失败：' + String(err), 'error', 4200)
    return null
  }

  const profileName = profile?.name
  const label = options.launch === 'claude'
    ? 'Claude · ' + (profileName || '默认')
    : options.launch === 'codex'
      ? 'Codex · ' + (profileName || '默认')
      : profileName
        ? shellLabel + ' · ' + profileName
        : shellLabel
  const info: TerminalSessionInfo = {
    id,
    title: label,
    shellLabel,
    cwd: preferredCwd,
    profileId: profile?.id,
    profileName,
    exited: false,
    exitCode: null,
  }
  sessions.value.push(info)
  activeSessionId.value = id
  terminalOpen.value = true

  if (preferredCwd) localStorage.setItem(CWD_STORAGE_KEY, preferredCwd)
  await nextTick()
  scheduleFit(id)
  focusTerminalSession(id)

  if (options.launch) {
    window.setTimeout(() => {
      void sendCommandToSession(id, options.launch!)
    }, 450)
  }
  return id
}

export async function openTerminal(): Promise<void> {
  terminalOpen.value = true
  if (isTauri() && sessions.value.length === 0) {
    await createTerminalSession()
  } else {
    await nextTick()
    scheduleFit(activeSessionId.value || '')
    focusTerminalSession(activeSessionId.value || '')
  }
}

export function closeTerminal(): void {
  terminalOpen.value = false
}

export function toggleTerminal(): void {
  if (terminalOpen.value) closeTerminal()
  else void openTerminal()
}

export function setActiveTerminalSession(id: string): void {
  if (!sessions.value.some((s) => s.id === id)) return
  activeSessionId.value = id
  void nextTick(() => {
    scheduleFit(id)
    focusTerminalSession(id)
  })
}

export function focusTerminalSession(id: string | null): void {
  if (!id) return
  const handle = handles.get(id)
  if (handle && handle.opened) handle.term.focus()
}

export async function interruptSession(id: string): Promise<void> {
  if (!isTauri()) return
  await invoke('terminal_interrupt', { id }).catch(() => {})
}

export async function writeToSession(id: string, text: string): Promise<void> {
  if (!isTauri() || !text) return
  const s = sessions.value.find((item) => item.id === id)
  if (s && s.exited) return
  try {
    await invoke('terminal_write', { id, dataBase64: bytesToBase64(new TextEncoder().encode(text)) })
  } catch {
    // Session may have exited between key events.
  }
}

export async function sendCommandToSession(id: string, command: string): Promise<void> {
  await writeToSession(id, command.replace(/[\r\n]+$/, '') + '\r')
}

const killingIds = new Set<string>()

export async function killTerminalSession(id: string): Promise<void> {
  if (killingIds.has(id)) return
  const index = sessions.value.findIndex((s) => s.id === id)
  if (index < 0) return
  killingIds.add(id)
  // Update local state synchronously by id so double-clicks or concurrent kills cannot remove the wrong tab.
  disposeHandle(id)
  sessions.value.splice(index, 1)
  if (activeSessionId.value === id) {
    const next = sessions.value[Math.min(index, sessions.value.length - 1)]
    activeSessionId.value = next?.id ?? null
  }
  if (sessions.value.length === 0) terminalOpen.value = false
  try {
    if (isTauri()) await invoke('terminal_kill', { id })
  } catch {
    // Session may have already exited.
  } finally {
    killingIds.delete(id)
  }
}

function disposeHandle(id: string) {
  const handle = handles.get(id)
  if (!handle) return
  handle.observer?.disconnect()
  if (handle.rafId !== null) cancelAnimationFrame(handle.rafId)
  handle.term.dispose()
  handles.delete(id)
}

export function clearActiveTerminal(): void {
  if (!activeSessionId.value) return
  handles.get(activeSessionId.value)?.term.clear()
}

export function setTerminalHeight(height: number): void {
  terminalHeight.value = Math.min(720, Math.max(140, Math.round(height)))
}

export function persistTerminalHeight(): void {
  localStorage.setItem(HEIGHT_STORAGE_KEY, String(terminalHeight.value))
}

export function toggleTerminalMaximized(): void {
  terminalMaximized.value = !terminalMaximized.value
  void nextTick(() => {
    if (activeSessionId.value) scheduleFit(activeSessionId.value)
  })
}

export async function openTerminalWithProfile(
  profile: AiProfile | null,
  launch?: 'claude' | 'codex',
  cwd?: string,
): Promise<string | null> {
  return createTerminalSession({
    profile,
    launch,
    cwd,
    shell: defaultShellForPlatform(),
  })
}

watch(isDark, (dark) => {
  for (const handle of handles.values()) {
    handle.term.options.theme = xtermTheme(dark)
  }
})

watch(terminalHeight, () => {
  if (activeSessionId.value) scheduleFit(activeSessionId.value)
})

export function disposeTerminalFrontend(): void {
  for (const id of Array.from(handles.keys())) disposeHandle(id)
  for (const un of unlistenFns.splice(0)) un()
  listenersPromise = null
}
