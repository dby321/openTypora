<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { settings, type AiProfile } from '../composables/useSettings'
import {
  AI_PROVIDER_LABELS,
  AI_PRESETS,
  buildProfileEnv,
  createProfileFromPreset,
  defaultWireApi,
  isValidEnvKey,
  powershellEnv,
  bashEnv,
  toAiConfigInput,
  type AiPreset,
} from '../composables/useAi'
import { openTerminalWithProfile } from '../composables/useTerminal'
import { showToast } from '../composables/useToast'
import AppIcon from './AppIcon.vue'

interface CliConfigSummary {
  exists: boolean
  model: string
  baseUrl: string
  provider: string
  wireApi: string
  maskedKey: string
  hasApiKey: boolean
  parseError: string | null
}

interface AiCliStatus {
  claude: CliConfigSummary
  codex: CliConfigSummary
}

interface CliToolInfo {
  name: string
  command: string
  installed: boolean
  version: string
}

interface AiTestResult {
  ok: boolean
  status: number | null
  latencyMs: number
  message: string
}

const isDesktop = isTauri()
const selectedId = ref(settings.ai.activeId || settings.ai.profiles[0]?.id || '')
const showKey = ref(false)
const showPlainEnv = ref(false)
const snippetShell = ref<'ps' | 'bash'>('ps')
const presetMenuOpen = ref(false)
const pendingDeleteId = ref<string | null>(null)
const applyMessage = ref('')
const applying = ref(false)
const confirmWriteOpen = ref(false)
const removeApiKeyConfirm = ref(false)
const testing = ref(false)
const testResult = ref<AiTestResult | null>(null)
const cliStatus = ref<AiCliStatus | null>(null)
const cliTools = ref<CliToolInfo[]>([])
const statusLoading = ref(false)

interface ExtraRow {
  key: string
  value: string
}
const extraRows = ref<ExtraRow[]>([])

watch(
  () => settings.ai.profiles.map((p) => p.id).join(','),
  () => {
    const list = settings.ai.profiles
    if (list.length === 0) {
      selectedId.value = ''
      settings.ai.activeId = ''
      return
    }
    if (!list.some((p) => p.id === selectedId.value)) {
      selectedId.value = list.some((p) => p.id === settings.ai.activeId) ? settings.ai.activeId : list[0].id
    }
    if (!settings.ai.activeId || !list.some((p) => p.id === settings.ai.activeId)) {
      settings.ai.activeId = selectedId.value
    }
  },
  { immediate: true },
)

const selected = computed(() => settings.ai.profiles.find((item) => item.id === selectedId.value) ?? null)
const isActive = computed(() => Boolean(selected.value && settings.ai.activeId === selected.value.id))

watch(
  selectedId,
  () => {
    testResult.value = null
    applyMessage.value = ''
    confirmWriteOpen.value = false
    pendingDeleteId.value = null
    const ex = selected.value?.extraEnv
    const rows: ExtraRow[] = ex ? Object.entries(ex).map(([key, value]) => ({ key, value })) : []
    extraRows.value = rows.length > 0 ? rows : [{ key: '', value: '' }]
  },
  { immediate: true },
)

const env = computed(() => buildProfileEnv(selected.value))
const displayEnv = computed(() => {
  if (showPlainEnv.value) return env.value
  const masked: Record<string, string> = { ...env.value }
  for (const key of Object.keys(masked)) {
    if (key.includes('KEY') || key.includes('TOKEN')) {
      const v = masked[key]
      masked[key] = v.length > 10 ? v.slice(0, 4) + '****' + v.slice(-4) : '********'
    }
  }
  return masked
})
const snippet = computed(() => (snippetShell.value === 'ps' ? powershellEnv(displayEnv.value) : bashEnv(displayEnv.value)))
const realSnippet = computed(() => (snippetShell.value === 'ps' ? powershellEnv(env.value) : bashEnv(env.value)))

const wireApiValue = computed({
  get: () => (selected.value ? defaultWireApi(selected.value) : 'chat'),
  set: (val: 'responses' | 'chat') => {
    if (selected.value) selected.value.wireApi = val
  },
})

const globalHasAnthropicApiKey = computed(() => Boolean(cliStatus.value?.claude.hasApiKey))
const warnAuthConflict = computed(
  () =>
    selected.value?.type === 'claude' &&
    Boolean(selected.value?.apiKey.trim()) &&
    globalHasAnthropicApiKey.value &&
    !removeApiKeyConfirm.value,
)

function toolInfo(name: string): CliToolInfo | undefined {
  return cliTools.value.find((t) => t.name === name)
}

async function refreshStatus() {
  if (!isDesktop) return
  statusLoading.value = true
  try {
    const [status, tools] = await Promise.all([
      invoke<AiCliStatus>('read_ai_cli_status'),
      invoke<CliToolInfo[]>('detect_ai_clis'),
    ])
    cliStatus.value = status
    cliTools.value = tools
  } catch (err) {
    applyMessage.value = '读取 CLI 状态失败：' + String(err)
  } finally {
    statusLoading.value = false
  }
}

onMounted(() => {
  void refreshStatus()
})

function addFromPreset(preset?: AiPreset) {
  const p = createProfileFromPreset(preset, settings.ai.profiles.length + 1)
  settings.ai.profiles.push(p)
  selectedId.value = p.id
  if (!settings.ai.activeId) settings.ai.activeId = p.id
  presetMenuOpen.value = false
  applyMessage.value = ''
  testResult.value = null
}

function duplicateSelected() {
  if (!selected.value) return
  const copy: AiProfile = JSON.parse(JSON.stringify(selected.value))
  copy.id = crypto.randomUUID()
  copy.name = (copy.name || 'AI 配置') + ' 副本'
  settings.ai.profiles.push(copy)
  selectedId.value = copy.id
}

function onDeleteClick(profile: AiProfile) {
  if (pendingDeleteId.value !== profile.id) {
    pendingDeleteId.value = profile.id
    window.setTimeout(() => {
      if (pendingDeleteId.value === profile.id) pendingDeleteId.value = null
    }, 3000)
    return
  }
  settings.ai.profiles = settings.ai.profiles.filter((item) => item.id !== profile.id)
  pendingDeleteId.value = null
}

function setActive() {
  if (!selected.value) return
  settings.ai.activeId = selected.value.id
  showToast('已设为默认 AI 配置：' + selected.value.name, 'success')
}

function syncExtraRows() {
  if (!selected.value) return
  const clean: Record<string, string> = {}
  for (const row of extraRows.value) {
    if (isValidEnvKey(row.key.trim()) && row.value.trim()) clean[row.key.trim()] = row.value.trim()
  }
  selected.value.extraEnv = Object.keys(clean).length > 0 ? clean : undefined
}

function addExtraRow() {
  extraRows.value.push({ key: '', value: '' })
}

function removeExtraRow(index: number) {
  extraRows.value.splice(index, 1)
  if (extraRows.value.length === 0) extraRows.value.push({ key: '', value: '' })
  syncExtraRows()
}

function useInTerminal(launch?: 'claude' | 'codex') {
  if (!selected.value) return
  settings.ai.activeId = selected.value.id
  void openTerminalWithProfile(selected.value, launch)
}

async function runTest() {
  if (!selected.value || testing.value) return
  if (!isDesktop) {
    showToast('连接测试仅在桌面端可用', 'info')
    return
  }
  testing.value = true
  testResult.value = null
  try {
    testResult.value = await invoke<AiTestResult>('test_ai_connection', {
      input: toAiConfigInput(selected.value),
    })
  } catch (err) {
    testResult.value = { ok: false, status: null, latencyMs: 0, message: String(err) }
  } finally {
    testing.value = false
  }
}

function openWriteConfirm() {
  if (!selected.value) return
  removeApiKeyConfirm.value = false
  confirmWriteOpen.value = true
}

async function confirmWrite() {
  if (!selected.value || applying.value) return
  applying.value = true
  applyMessage.value = ''
  try {
    const message = await invoke<string>('apply_ai_config', {
      input: toAiConfigInput(selected.value, removeApiKeyConfirm.value),
    })
    applyMessage.value = message
    confirmWriteOpen.value = false
    showToast(message, 'success', 4200)
    await refreshStatus()
  } catch (err) {
    applyMessage.value = '应用失败：' + String(err)
  } finally {
    applying.value = false
  }
}

async function copyText(text: string, message: string) {
  if (!text) {
    showToast('当前没有可复制的环境变量（请先填写 Base URL、Key 或模型）', 'info')
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    showToast(message, 'success')
  } catch {
    showToast('复制失败', 'error')
  }
}
</script>

<template>
  <section class="ai-panel flex flex-col gap-3.5">
    <div class="ai-intro rounded-lg border border-border bg-panel px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
      工作流说明：<strong class="text-foreground">会话注入</strong>只作用于新建的集成终端会话（Claude 用环境变量，Codex 用临时隔离 CODEX_HOME），不会修改你的全局 CLI 文件；<strong class="text-foreground">写入 CLI 全局配置</strong>会先强制备份并合并保留原有设置，原文件损坏时拒绝覆盖。
    </div>

    <div class="cli-status-bar rounded-lg border border-border bg-panel p-3">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span class="text-xs font-semibold text-foreground">本机 CLI 与全局配置状态</span>
        <button type="button" class="btn-base h-7 px-2.5 text-[11px]" :disabled="statusLoading || !isDesktop" @click="refreshStatus">
          {{ statusLoading ? '检测中…' : '重新检测' }}
        </button>
      </div>
      <div class="cli-status-grid">
        <div class="cli-status-item">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold">Claude Code</span>
            <span class="cli-ver-pill" :class="toolInfo('claude')?.installed ? 'is-ok' : ''">
              {{ toolInfo('claude')?.installed ? toolInfo('claude')?.version : isDesktop ? '未检测到 claude 命令' : '桌面端检测' }}
            </span>
          </div>
          <p v-if="cliStatus?.claude.parseError" class="cli-err-text">全局配置读取异常：{{ cliStatus.claude.parseError }}</p>
          <p v-else-if="cliStatus?.claude.exists" class="cli-meta-line">
            model={{ cliStatus.claude.model || '-' }} · key={{ cliStatus.claude.maskedKey || '未设置' }}
          </p>
          <p v-else class="cli-meta-line">未写入全局 settings.json（使用环境默认）</p>
        </div>
        <div class="cli-status-item">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold">Codex CLI</span>
            <span class="cli-ver-pill" :class="toolInfo('codex')?.installed ? 'is-ok' : ''">
              {{ toolInfo('codex')?.installed ? toolInfo('codex')?.version : isDesktop ? '未检测到 codex 命令' : '桌面端检测' }}
            </span>
          </div>
          <p v-if="cliStatus?.codex.parseError" class="cli-err-text">全局配置读取异常：{{ cliStatus.codex.parseError }}</p>
          <p v-else-if="cliStatus?.codex.exists" class="cli-meta-line">
            provider={{ cliStatus.codex.provider || '-' }} · model={{ cliStatus.codex.model || '-' }} · {{ cliStatus.codex.wireApi || '-' }}
          </p>
          <p v-else class="cli-meta-line">未写入全局 config.toml</p>
        </div>
      </div>
    </div>

    <div class="ai-layout">
      <div class="ai-sidebar flex flex-col gap-2 rounded-lg border border-border bg-panel p-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-foreground">配置列表</span>
          <div class="flex items-center gap-1">
            <button type="button" class="btn-base h-7 px-2 text-[11px]" @click="duplicateSelected" :disabled="!selected" title="复制当前配置为新配置">复制</button>
            <button type="button" class="btn-base h-7 px-2 text-[11px]" @click="presetMenuOpen = !presetMenuOpen">
              <AppIcon name="plus" :size="12" />
            </button>
          </div>
        </div>
        <div v-if="presetMenuOpen" class="preset-picker rounded-md border border-border bg-background p-1.5 flex flex-col gap-1">
          <button type="button" class="preset-btn" @click="addFromPreset()">空白自定义配置…</button>
          <button v-for="preset in AI_PRESETS" :key="preset.label" type="button" class="preset-btn" @click="addFromPreset(preset)">
            {{ preset.label }}
          </button>
        </div>
        <div v-if="settings.ai.profiles.length === 0" class="ai-empty text-xs text-muted py-6 text-center">
          暂无配置，点右上角 + 从服务商预设创建。
        </div>
        <div v-else class="ai-list flex flex-col gap-1">
          <div
            v-for="profile in settings.ai.profiles"
            :key="profile.id"
            class="ai-item flex items-center rounded-md border"
            :class="{ 'ai-item-selected': selectedId === profile.id }"
          >
            <button type="button" class="ai-item-main min-w-0 flex-1 text-left px-2 py-2" @click="selectedId = profile.id">
              <span class="block truncate text-xs font-medium text-foreground">{{ profile.name || '未命名配置' }}</span>
              <span class="block truncate text-[10.5px] text-muted mt-0.5">
                {{ AI_PROVIDER_LABELS[profile.type] }}<template v-if="profile.model"> · {{ profile.model }}</template>
              </span>
            </button>
            <span v-if="settings.ai.activeId === profile.id" class="ai-dot mr-1" title="默认配置"></span>
            <button
              type="button"
              class="ai-del-btn mr-1 px-1.5 text-xs"
              :class="{ 'text-red-500 font-semibold': pendingDeleteId === profile.id }"
              :title="pendingDeleteId === profile.id ? '再点一次确认删除' : '删除此配置'"
              @click="onDeleteClick(profile)"
            >{{ pendingDeleteId === profile.id ? '确认?' : '×' }}</button>
          </div>
        </div>
      </div>

      <div v-if="selected" class="ai-editor flex flex-col gap-3 rounded-lg border border-border bg-background p-3.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold">配置详情</span>
          <span v-if="isActive" class="ai-current-badge">默认配置</span>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label class="field-label" for="ai-name-new">名称</label>
            <input id="ai-name-new" v-model="selected.name" class="input-base mt-1 text-xs" placeholder="例如：Kimi 中转" />
          </div>
          <div>
            <label class="field-label" for="ai-type-new">CLI / 接口类型</label>
            <select id="ai-type-new" v-model="selected.type" class="input-base mt-1 text-xs">
              <option value="claude">Claude Code（ANTHROPIC_*）</option>
              <option value="codex">Codex CLI（OpenAI / CODEX_HOME）</option>
              <option value="openai">通用 OpenAI 兼容</option>
            </select>
          </div>
        </div>

        <div>
          <label class="field-label" for="ai-url-new">Base URL</label>
          <input
            id="ai-url-new"
            v-model.trim="selected.baseUrl"
            class="input-base mt-1 font-mono text-xs"
            spellcheck="false"
            :placeholder="selected.type === 'claude' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1 或中转站地址'"
          />
          <p class="mt-1 text-[10.5px] text-muted">测试连接会自动补全 /models 路径；若返回 404 请检查是否多写或少写了 /v1。</p>
        </div>

        <div>
          <label class="field-label" for="ai-key-new">API Key</label>
          <div class="mt-1 flex gap-2">
            <input
              id="ai-key-new"
              v-model.trim="selected.apiKey"
              :type="showKey ? 'text' : 'password'"
              class="input-base flex-1 font-mono text-xs"
              spellcheck="false"
              autocomplete="off"
              placeholder="sk-...（仅保存在本机）"
            />
            <button type="button" class="btn-base shrink-0 text-xs" @click="showKey = !showKey">{{ showKey ? '隐藏' : '显示' }}</button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3" :class="selected.type !== 'claude' ? 'sm:grid-cols-2' : ''">
          <div>
            <label class="field-label" for="ai-model-new">模型（可选）</label>
            <input
              id="ai-model-new"
              v-model.trim="selected.model"
              class="input-base mt-1 font-mono text-xs"
              spellcheck="false"
              :placeholder="selected.type === 'claude' ? 'claude-sonnet-4-5' : 'gpt-5 / deepseek-chat'"
            />
          </div>
          <div v-if="selected.type !== 'claude'">
            <label class="field-label" for="ai-wire-new">Codex wire_api（协议）</label>
            <select id="ai-wire-new" v-model="wireApiValue" class="input-base mt-1 font-mono text-xs">
              <option value="chat">chat（Chat Completions，第三方中转兼容好）</option>
              <option value="responses">responses（OpenAI Responses API）</option>
            </select>
          </div>
        </div>

        <div class="ai-extra-box rounded-md border border-border bg-panel p-2.5">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-[11.5px] font-medium">额外环境变量（如 ANTHROPIC_SMALL_FAST_MODEL、代理等）</span>
            <button type="button" class="btn-base h-6 px-2 text-[11px]" @click="addExtraRow">+ 添加</button>
          </div>
          <div v-for="(row, idx) in extraRows" :key="idx" class="ai-extra-row flex items-center gap-2 mb-1.5 last:mb-0">
            <input v-model="row.key" class="input-base h-7 flex-1 font-mono text-[11px]" :class="{ 'border-red-500': row.key && !isValidEnvKey(row.key) }" placeholder="VARIABLE_NAME" @input="syncExtraRows" />
            <input v-model="row.value" class="input-base h-7 flex-[1.4] font-mono text-[11px]" placeholder="value" @input="syncExtraRows" />
            <button type="button" class="icon-btn icon-btn-sm" title="移除此变量" @click="removeExtraRow(idx)">×</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" class="btn-base btn-primary" @click="useInTerminal()">
            <AppIcon name="terminal" :size="13" />
            <span>在终端使用此配置</span>
          </button>
          <button v-if="selected.type === 'claude'" type="button" class="btn-base" @click="useInTerminal('claude')">启动 claude</button>
          <button v-if="selected.type === 'codex'" type="button" class="btn-base" @click="useInTerminal('codex')">启动 codex</button>
          <button type="button" class="btn-base" :disabled="testing" @click="runTest">{{ testing ? '测试中…' : '测试连接' }}</button>
          <button type="button" class="btn-base" :disabled="applying" @click="openWriteConfirm">写入 CLI 全局配置…</button>
          <button v-if="!isActive" type="button" class="btn-base text-muted" @click="setActive">设为默认</button>
        </div>

        <p v-if="testResult" class="ai-msg-box" :class="testResult.ok ? 'is-success' : 'is-error'">
          {{ testResult.message }}<template v-if="testResult.latencyMs">（{{ testResult.latencyMs }} ms）</template>
        </p>
        <p v-if="applyMessage" class="ai-msg-box">{{ applyMessage }}</p>

        <div v-if="confirmWriteOpen" class="ai-confirm-box rounded-md border border-primary bg-panel p-3 flex flex-col gap-2">
          <p class="text-xs font-semibold">确认写入全局配置？</p>
          <p class="text-[11px] leading-relaxed text-muted">
            原文件存在时会先备份为 <code>.opentypora.bak</code> 再原子替换；Codex 会保留其他 TOML 段落与注释，Claude 会清除上次由本应用写入的受管键。若原文件已损坏将中止写入且不改动文件。
          </p>
          <label v-if="selected.type === 'claude' && globalHasAnthropicApiKey" class="flex items-center gap-2 text-[11px] cursor-pointer">
            <input type="checkbox" v-model="removeApiKeyConfirm" />
            <span>同时移除已有的 ANTHROPIC_API_KEY（避免与 AUTH_TOKEN 并存冲突，默认保留）</span>
          </label>
          <p v-if="warnAuthConflict" class="text-[11px] text-amber-500">提示：检测到全局已有 ANTHROPIC_API_KEY，可能与 AUTH_TOKEN 同时生效导致鉴权异常。</p>
          <div class="flex items-center justify-end gap-2 pt-1">
            <button type="button" class="btn-base text-xs" @click="confirmWriteOpen = false">取消</button>
            <button type="button" class="btn-base btn-primary text-xs" :disabled="applying" @click="confirmWrite">{{ applying ? '写入中…' : '备份并写入' }}</button>
          </div>
        </div>

        <div class="ai-env-box rounded-md border border-border bg-panel p-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div class="inline-flex items-center gap-1">
              <button type="button" class="env-tab" :class="{ 'env-tab-active': snippetShell === 'ps' }" @click="snippetShell = 'ps'">PowerShell</button>
              <button type="button" class="env-tab" :class="{ 'env-tab-active': snippetShell === 'bash' }" @click="snippetShell = 'bash'">Bash</button>
            </div>
            <div class="flex items-center gap-2">
              <label class="flex items-center gap-1 text-[11px] text-muted cursor-pointer">
                <input type="checkbox" v-model="showPlainEnv" />显示密钥
              </label>
              <button type="button" class="btn-base h-7 px-2 text-[11px]" @click="copyText(realSnippet, '已复制真实环境变量命令（含明文密钥，请妥善保管）')">复制环境变量命令</button>
            </div>
          </div>
          <pre v-if="snippet" class="ai-env-code">{{ snippet }}</pre>
          <p v-else class="text-[11px] text-muted m-0">填写 Base URL、API Key 或模型后生成预览；复制按钮复制的是当前真实值。</p>
        </div>
      </div>
      <div v-else class="ai-editor ai-empty rounded-lg border border-border text-xs text-muted p-8 text-center">
        点击左侧 + 选择预设或新建配置开始使用。
      </div>
    </div>
  </section>
</template>

<style scoped>
.ai-panel :deep(.input-base) {
  font-size: 12px;
}
.cli-status-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.cli-status-item {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 10px;
  background: var(--background);
  color: var(--foreground);
}
.cli-ver-pill {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--panel);
  color: var(--muted);
  font-size: 10px;
  font-family: "JetBrains Mono", Consolas, monospace;
}
.cli-ver-pill.is-ok {
  background: rgba(34, 197, 94, 0.14);
  color: #16a34a;
}
.cli-meta-line {
  margin: 6px 0 0;
  font-size: 10.5px;
  color: var(--muted);
  font-family: "JetBrains Mono", Consolas, monospace;
  word-break: break-all;
}
.cli-err-text {
  margin: 6px 0 0;
  font-size: 10.5px;
  color: #ef4444;
}
.ai-layout {
  display: grid;
  grid-template-columns: 210px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.ai-item {
  border-color: transparent;
  background: transparent;
}
.ai-item:hover {
  background: var(--background);
}
.ai-item-selected {
  background: var(--background);
  border-color: var(--primary);
}
.ai-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  flex-shrink: 0;
}
.ai-del-btn {
  border: none;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  padding: 2px 4px;
}
.preset-btn {
  text-align: left;
  font-size: 11px;
  padding: 6px 7px;
  border-radius: 5px;
  border: none;
  background: transparent;
  color: var(--foreground);
  cursor: pointer;
}
.preset-btn:hover {
  background: var(--panel);
  color: var(--primary);
}
.ai-current-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(34, 197, 94, 0.14);
  color: #15803d;
  font-size: 10.5px;
}
.ai-msg-box {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--panel);
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--muted);
  word-break: break-word;
}
.ai-msg-box.is-success {
  border-color: rgba(34, 197, 94, 0.4);
  color: #16a34a;
}
.ai-msg-box.is-error {
  border-color: rgba(239, 68, 68, 0.4);
  color: #ef4444;
}
.env-tab {
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}
.env-tab-active {
  background: var(--background);
  border-color: var(--border);
  color: var(--primary);
  font-weight: 600;
}
.ai-env-code {
  margin: 0;
  max-height: 110px;
  overflow: auto;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10.5px;
  line-height: 1.6;
  color: var(--foreground);
  white-space: pre-wrap;
  word-break: break-all;
}
@media (max-width: 860px) {
  .ai-layout {
    grid-template-columns: 1fr;
  }
  .cli-status-grid {
    grid-template-columns: 1fr;
  }
}
</style>
