import { reactive, ref, watch } from 'vue'
import { THEMES, type ThemeId } from '../themes'
import { isValidEnvKey } from '../utils/aiEnv'

export type ThemeMode = 'light' | 'dark' | 'system'
export type EditorWidth = 'narrow' | 'medium' | 'wide' | 'full'
export type SettingsTab = 'appearance' | 'editor' | 'pdf' | 'sync' | 'ai' | 'about'
export type PdfPageSize = 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal'
export type PdfOrientation = 'portrait' | 'landscape'
export type PdfMarginPreset = 'none' | 'narrow' | 'normal' | 'wide' | 'custom'

export interface PdfSettings {
  pageSize: PdfPageSize
  orientation: PdfOrientation
  marginPreset: PdfMarginPreset
  marginTop: number
  marginRight: number
  marginBottom: number
  marginLeft: number
  printBackground: boolean
}

export type SyncProvider = 'webdav' | 'quark' | 'baidu'

export interface SyncSettings {
  enabled: boolean
  provider: SyncProvider
  remoteUrl: string
  username: string
  password: string
  cloudDir: string
  remoteDir: string
  localDir: string
  autoSync: boolean
  syncInterval: number
  propagateDeletes: boolean
}

export type AiProviderType = 'claude' | 'codex' | 'openai'

export interface AiProfile {
  id: string
  name: string
  type: AiProviderType
  baseUrl: string
  apiKey: string
  model: string
  wireApi?: 'responses' | 'chat'
  extraEnv?: Record<string, string>
}

export interface AiSettings {
  profiles: AiProfile[]
  activeId: string
}

export interface PluginSettings {
  enabled: Record<string, boolean>
  order: string[]
}

export interface Settings {
  themeId: ThemeId
  themeMode: ThemeMode
  fontSize: number
  editorWidth: EditorWidth
  focusMode: boolean
  typewriterMode: boolean
  autoSave: boolean
  autoSaveInterval: number
  spellcheck: boolean
  smartPunctuation: boolean
  autoPair: boolean
  emojiShortcodes: boolean
  sourceLineNumbers: boolean
  sourceWrap: boolean
  readOnly: boolean
  restoreSession: boolean
  autoCheckUpdate: boolean
  customCss: string
  pdf: PdfSettings
  sync: SyncSettings
  ai: AiSettings
  plugins: PluginSettings
}

const STORAGE_KEY = 'opentypora-settings'

const DEFAULT_SYNC: SyncSettings = {
  enabled: false,
  provider: 'webdav',
  remoteUrl: '',
  username: '',
  password: '',
  cloudDir: '',
  remoteDir: 'openTypora',
  localDir: '',
  autoSync: false,
  syncInterval: 15,
  propagateDeletes: false,
}

function asSyncProvider(value: unknown): SyncProvider {
  return value === 'quark' || value === 'baidu' ? value : 'webdav'
}

const DEFAULT_PDF: PdfSettings = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginPreset: 'normal',
  marginTop: 20,
  marginRight: 20,
  marginBottom: 20,
  marginLeft: 20,
  printBackground: true,
}

const DEFAULT_AI: AiSettings = { profiles: [], activeId: '' }
const DEFAULT_PLUGINS: PluginSettings = { enabled: {}, order: [] }

function asAiProviderType(value: unknown): AiProviderType {
  return value === 'codex' || value === 'openai' ? value : 'claude'
}

function normalizeAiProfiles(value: unknown): AiProfile[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, index) => {
      const extra: Record<string, string> = {}
      if (item.extraEnv && typeof item.extraEnv === 'object') {
        for (const [k, v] of Object.entries(item.extraEnv as Record<string, unknown>)) {
          if (isValidEnvKey(k) && typeof v === 'string') extra[k] = v
        }
      }
      return {
        id: typeof item.id === 'string' && item.id ? item.id : 'ai-' + Date.now() + '-' + index,
        name: typeof item.name === 'string' ? item.name : 'AI 服务',
        type: asAiProviderType(item.type),
        baseUrl: typeof item.baseUrl === 'string' ? item.baseUrl : '',
        apiKey: typeof item.apiKey === 'string' ? item.apiKey : '',
        model: typeof item.model === 'string' ? item.model : '',
        wireApi: item.wireApi === 'responses' || item.wireApi === 'chat' ? item.wireApi : undefined,
        extraEnv: Object.keys(extra).length > 0 ? extra : undefined,
      }
    })
}

function normalizePluginSettings(value: unknown, orderValue?: unknown): PluginSettings {
  const enabled: Record<string, boolean> = {}
  if (value && typeof value === 'object') {
    for (const [key, flag] of Object.entries(value as Record<string, unknown>)) {
      if (flag === true) enabled[key] = true
    }
  }
  const order: string[] = []
  if (Array.isArray(orderValue)) {
    for (const item of orderValue) {
      if (typeof item === 'string' && !order.includes(item)) order.push(item)
    }
  }
  return { enabled, order }
}

export const DEFAULT_SETTINGS: Settings = {
  themeId: 'default',
  themeMode: 'system',
  fontSize: 16,
  editorWidth: 'medium',
  focusMode: false,
  typewriterMode: false,
  autoSave: true,
  autoSaveInterval: 30,
  spellcheck: false,
  smartPunctuation: true,
  autoPair: true,
  emojiShortcodes: true,
  sourceLineNumbers: true,
  sourceWrap: false,
  readOnly: false,
  restoreSession: true,
  autoCheckUpdate: true,
  customCss: '',
  pdf: { ...DEFAULT_PDF },
  sync: { ...DEFAULT_SYNC },
  ai: { ...DEFAULT_AI, profiles: [] },
  plugins: { ...DEFAULT_PLUGINS, enabled: {}, order: [] },
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function asThemeId(value: unknown): ThemeId {
  return typeof value === 'string' && THEMES.some((theme) => theme.id === value)
    ? (value as ThemeId)
    : 'default'
}

function asThemeMode(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
}

function asWidth(value: unknown): EditorWidth {
  return value === 'narrow' || value === 'medium' || value === 'wide' || value === 'full'
    ? value
    : 'medium'
}

function asPdfPageSize(value: unknown): PdfPageSize {
  return value === 'A3' || value === 'A5' || value === 'Letter' || value === 'Legal' ? value : 'A4'
}

function asPdfOrientation(value: unknown): PdfOrientation {
  return value === 'landscape' ? 'landscape' : 'portrait'
}

function asMarginPreset(value: unknown): PdfMarginPreset {
  return value === 'none' ||
    value === 'narrow' ||
    value === 'normal' ||
    value === 'wide' ||
    value === 'custom'
    ? value
    : 'normal'
}

function loadSettings(): Settings {
  const defaults: Settings = {
    ...DEFAULT_SETTINGS,
    pdf: { ...DEFAULT_PDF },
    sync: { ...DEFAULT_SYNC },
    ai: { ...DEFAULT_AI, profiles: [] },
    plugins: { ...DEFAULT_PLUGINS, enabled: {}, order: [] },
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return defaults
    const data = parsed as Record<string, unknown>
    const pdfData =
      data.pdf && typeof data.pdf === 'object' ? (data.pdf as Record<string, unknown>) : {}
    const syncData =
      data.sync && typeof data.sync === 'object' ? (data.sync as Record<string, unknown>) : {}
    const aiData =
      data.ai && typeof data.ai === 'object' ? (data.ai as Record<string, unknown>) : {}
    const aiProfiles = normalizeAiProfiles(aiData.profiles)
    const storedActiveAi =
      typeof aiData.activeId === 'string' ? aiData.activeId : ''
    const activeAiId = aiProfiles.some((p) => p.id === storedActiveAi)
      ? storedActiveAi
      : aiProfiles[0]?.id ?? ''
    const pluginData =
      data.plugins && typeof data.plugins === 'object'
        ? (data.plugins as Record<string, unknown>)
        : {}
    return {
      themeId: asThemeId(data.themeId),
      themeMode: asThemeMode(data.themeMode),
      fontSize: clampNumber(data.fontSize, defaults.fontSize, 12, 26),
      editorWidth: asWidth(data.editorWidth),
      focusMode: asBoolean(data.focusMode, defaults.focusMode),
      typewriterMode: asBoolean(data.typewriterMode, defaults.typewriterMode),
      autoSave: asBoolean(data.autoSave, defaults.autoSave),
      autoSaveInterval: clampNumber(data.autoSaveInterval, defaults.autoSaveInterval, 5, 600),
      spellcheck: asBoolean(data.spellcheck, defaults.spellcheck),
      smartPunctuation: asBoolean(data.smartPunctuation, defaults.smartPunctuation),
      autoPair: asBoolean(data.autoPair, defaults.autoPair),
      emojiShortcodes: asBoolean(data.emojiShortcodes, defaults.emojiShortcodes),
      sourceLineNumbers: asBoolean(data.sourceLineNumbers, defaults.sourceLineNumbers),
      sourceWrap: asBoolean(data.sourceWrap, defaults.sourceWrap),
      readOnly: asBoolean(data.readOnly, defaults.readOnly),
      restoreSession: asBoolean(data.restoreSession, defaults.restoreSession),
      autoCheckUpdate: asBoolean(data.autoCheckUpdate, defaults.autoCheckUpdate),
      customCss: typeof data.customCss === 'string' ? data.customCss : '',
      pdf: {
        pageSize: asPdfPageSize(pdfData.pageSize),
        orientation: asPdfOrientation(pdfData.orientation),
        marginPreset: asMarginPreset(pdfData.marginPreset),
        marginTop: clampNumber(pdfData.marginTop, DEFAULT_PDF.marginTop, 0, 100),
        marginRight: clampNumber(pdfData.marginRight, DEFAULT_PDF.marginRight, 0, 100),
        marginBottom: clampNumber(pdfData.marginBottom, DEFAULT_PDF.marginBottom, 0, 100),
        marginLeft: clampNumber(pdfData.marginLeft, DEFAULT_PDF.marginLeft, 0, 100),
        printBackground: asBoolean(pdfData.printBackground, DEFAULT_PDF.printBackground),
      },
      sync: {
        enabled: asBoolean(syncData.enabled, false),
        provider: asSyncProvider(syncData.provider),
        remoteUrl: typeof syncData.remoteUrl === 'string' ? syncData.remoteUrl : '',
        username: typeof syncData.username === 'string' ? syncData.username : '',
        password: typeof syncData.password === 'string' ? syncData.password : '',
        cloudDir: typeof syncData.cloudDir === 'string' ? syncData.cloudDir : '',
        remoteDir:
          typeof syncData.remoteDir === 'string' && syncData.remoteDir.trim() !== ''
            ? syncData.remoteDir
            : 'openTypora',
        localDir: typeof syncData.localDir === 'string' ? syncData.localDir : '',
        autoSync: asBoolean(syncData.autoSync, false),
        syncInterval: clampNumber(syncData.syncInterval, 15, 1, 1440),
        propagateDeletes: asBoolean(syncData.propagateDeletes, false),
      },
      ai: {
        profiles: aiProfiles,
        activeId: activeAiId,
      },
      plugins: normalizePluginSettings(pluginData.enabled, pluginData.order),
    }
  } catch {
    return defaults
  }
}

export const settings = reactive<Settings>(loadSettings())

watch(
  settings,
  () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // 本地存储不可用时忽略持久化失败
    }
  },
  { deep: true },
)

export const settingsOpen = ref(false)
export const settingsTab = ref<SettingsTab>('appearance')

export function openSettings(tab?: SettingsTab) {
  if (tab) settingsTab.value = tab
  settingsOpen.value = true
}

export function closeSettings() {
  settingsOpen.value = false
}