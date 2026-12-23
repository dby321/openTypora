<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { settings } from '../composables/useSettings'
import { closeTerminal, terminalOpen } from '../composables/useTerminal'
import { buildProfileEnv } from '../composables/useAi'
import { showToast } from '../composables/useToast'
import AppIcon from './AppIcon.vue'

interface TerminalLine {
  id: string
  kind: 'command' | 'stdout' | 'stderr' | 'system'
  text: string
}

interface CliResult {
  stdout: string
  stderr: string
  exitCode: number | null
  durationMs: number
}

const CWD_KEY = 'opentypora-terminal-cwd'
const lines = ref<TerminalLine[]>([])
const input = ref('')
const cwd = ref(localStorage.getItem(CWD_KEY) ?? '')
const busy = ref(false)
const history = ref<string[]>([])
const historyIndex = ref(-1)
const outputRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
let lineSeq = 0

const activeProfile = computed(
  () => settings.ai.profiles.find((profile) => profile.id === settings.ai.activeId) ?? null,
)
const injectedEnv = computed(() => buildProfileEnv(activeProfile.value))
const envKeys = computed(() => Object.keys(injectedEnv.value))
const cwdLabel = computed(() => cwd.value || '默认工作目录')

const quickCommands = ['claude --version', 'codex --version', 'node -v', 'npm -v', 'git status']

watch(terminalOpen, (open) => {
  if (open) nextTick(() => inputRef.value?.focus())
})

function appendLine(kind: TerminalLine['kind'], text: string) {
  for (const row of text.replace(/\r\n/g, '\n').split('\n')) {
    if (row === '' && text.endsWith('\n')) continue
    lines.value.push({ id: 'line-' + ++lineSeq, kind, text: row })
  }
  nextTick(() => {
    const el = outputRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

function appendOutput(kind: TerminalLine['kind'], text: string) {
  if (!text) return
  const rows = text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
  for (const row of rows) {
    lines.value.push({ id: 'line-' + ++lineSeq, kind, text: row })
  }
  nextTick(() => {
    const el = outputRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

async function chooseCwd() {
  if (!isTauri()) {
    showToast('目录选择仅在桌面端可用', 'error')
    return
  }
  try {
    const chosen = await open({ directory: true, multiple: false, title: '选择终端工作目录' })
    if (typeof chosen === 'string') {
      cwd.value = chosen
      localStorage.setItem(CWD_KEY, chosen)
      appendLine('system', `工作目录：${chosen}`)
    }
  } catch (err) {
    showToast(`选择目录失败：${String(err)}`, 'error')
  }
}

function clearTerminal() {
  lines.value = []
}

async function copyOutput() {
  const text = lines.value.map((line) => line.text).join('\n')
  try {
    await navigator.clipboard.writeText(text)
    showToast('已复制终端输出', 'success')
  } catch {
    showToast('复制失败', 'error')
  }
}

async function handleCd(command: string): Promise<boolean> {
  const match = /^cd(?:\s+\/d)?(?:\s+(.*))?$/i.exec(command.trim())
  if (!match) return false
  const target = (match[1] ?? '').trim()
  if (!target) {
    appendLine('stdout', cwdLabel.value)
    return true
  }
  try {
    const resolved = await invoke<string>('resolve_cli_dir', {
      current: cwd.value,
      target,
    })
    cwd.value = resolved
    localStorage.setItem(CWD_KEY, resolved)
    appendLine('system', `工作目录已切换到：${resolved}`)
  } catch (err) {
    appendLine('stderr', typeof err === 'string' ? err : String(err))
  }
  return true
}

async function runCommand(raw?: string) {
  if (busy.value) return
  const command = (raw ?? input.value).trim()
  if (!command) return
  if (!isTauri()) {
    showToast('终端功能仅在桌面端可用', 'error')
    return
  }
  input.value = ''
  historyIndex.value = -1
  history.value = [command, ...history.value.filter((item) => item !== command)].slice(0, 60)
  appendLine('command', `${cwd.value ? cwd.value + '>' : '>'}${command}`)
  if (await handleCd(command)) {
    nextTick(() => inputRef.value?.focus())
    return
  }
  busy.value = true
  try {
    const result = await invoke<CliResult>('run_cli_command', {
      command,
      cwd: cwd.value || null,
      env: injectedEnv.value,
    })
    appendOutput('stdout', result.stdout)
    appendOutput('stderr', result.stderr)
    appendLine(
      'system',
      `进程结束 · 退出码 ${result.exitCode ?? '-'} · ${result.durationMs} ms`,
    )
  } catch (err) {
    appendLine('stderr', typeof err === 'string' ? err : String(err))
  } finally {
    busy.value = false
    nextTick(() => inputRef.value?.focus())
  }
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowUp') {
    if (history.value.length === 0) return
    event.preventDefault()
    historyIndex.value = Math.min(history.value.length - 1, historyIndex.value + 1)
    input.value = history.value[historyIndex.value] ?? ''
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    historyIndex.value = Math.max(-1, historyIndex.value - 1)
    input.value = historyIndex.value >= 0 ? history.value[historyIndex.value] ?? '' : ''
  } else if (event.key === 'l' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    clearTerminal()
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && terminalOpen.value && !busy.value) {
    event.preventDefault()
    closeTerminal()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  appendLine('system', 'openTypora 终端已就绪。输入命令后按 Enter 执行，Ctrl+L 可清屏。')
})
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="terminalOpen" class="terminal-overlay" @click.self="closeTerminal">
      <div class="terminal-panel" role="dialog" aria-modal="true">
        <header class="terminal-head">
          <div class="flex min-w-0 items-center gap-2.5">
            <span class="terminal-head-icon"><AppIcon name="terminal" :size="17" /></span>
            <div class="min-w-0">
              <h2 class="text-sm font-semibold text-foreground">终端</h2>
              <p class="truncate text-[11px] text-muted">
                当前目录：{{ cwdLabel }}
                <template v-if="activeProfile">
                  · 已注入 {{ activeProfile.name }} 环境变量（{{ envKeys.join(', ') }}）
                </template>
              </p>
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" class="btn-base hidden sm:inline-flex" @click="chooseCwd">
              <AppIcon name="folder-open" :size="13" />
              <span>选择目录</span>
            </button>
            <button type="button" class="icon-btn" title="复制输出" @click="copyOutput">
              <AppIcon name="copy" :size="15" />
            </button>
            <button type="button" class="icon-btn" title="清屏 (Ctrl+L)" @click="clearTerminal">
              <AppIcon name="trash" :size="15" />
            </button>
            <button type="button" class="icon-btn" title="关闭 (Esc)" @click="closeTerminal">
              <AppIcon name="x" :size="16" />
            </button>
          </div>
        </header>
        <div class="terminal-quick">
          <span class="text-[11px] text-muted">快捷命令</span>
          <button
            v-for="cmd in quickCommands"
            :key="cmd"
            type="button"
            class="terminal-chip"
            @click="input = cmd; nextTick(() => inputRef?.focus())"
          >
            {{ cmd }}
          </button>
        </div>
        <div ref="outputRef" class="terminal-output" @click="inputRef?.focus()">
          <div
            v-for="line in lines"
            :key="line.id"
            class="terminal-line"
            :class="'terminal-line-' + line.kind"
          >{{ line.text }}</div>
          <div v-if="busy" class="terminal-line terminal-line-system">正在执行命令…</div>
        </div>
        <div class="terminal-input-row">
          <span class="terminal-prompt">{{ cwd ? cwd.split(/[\\/]/).pop() : '~' }}&gt;</span>
          <input
            ref="inputRef"
            v-model="input"
            type="text"
            class="terminal-input"
            placeholder="输入命令后按 Enter 执行，例如 claude --version"
            spellcheck="false"
            :disabled="busy"
            @keydown.enter.prevent="runCommand()"
            @keydown="onInputKeydown"
          />
          <button type="button" class="btn-base btn-primary shrink-0" :disabled="busy || !input.trim()" @click="runCommand()">
            {{ busy ? '运行中…' : '运行' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.terminal-overlay { position: fixed; inset: 0; z-index: 74; display: flex; align-items: flex-start; justify-content: center; padding: 4vh 12px 12px; background: rgba(0, 0, 0, 0.42); backdrop-filter: blur(6px); overflow-y: auto; }
.terminal-panel { display: flex; flex-direction: column; width: 100%; max-width: 900px; max-height: 88vh; overflow: hidden; border: 1px solid var(--border); border-radius: 16px; background: var(--background); color: var(--foreground); box-shadow: 0 28px 80px var(--shadow-color), 0 2px 8px var(--shadow-color); }
.terminal-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--border); }
.terminal-head-icon { display: inline-flex; width: 32px; height: 32px; flex-shrink: 0; align-items: center; justify-content: center; border-radius: 9px; background: var(--primary-soft); color: var(--primary); }
.terminal-quick { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 8px 16px; border-bottom: 1px solid var(--border); background: var(--panel); }
.terminal-chip { height: 24px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--border); background: var(--background); color: var(--muted); font-family: "JetBrains Mono", Consolas, monospace; font-size: 10.5px; transition: color .15s, border-color .15s; }
.terminal-chip:hover { color: var(--primary); border-color: var(--primary); }
.terminal-output { flex: 1; min-height: 280px; max-height: 52vh; overflow-y: auto; padding: 12px 16px; background: var(--panel); font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace; font-size: 12px; line-height: 1.6; cursor: text; }
.terminal-line { white-space: pre-wrap; word-break: break-word; }
.terminal-line-command { color: var(--primary); font-weight: 600; }
.terminal-line-stdout { color: var(--foreground); }
.terminal-line-stderr { color: #dc2626; }
.terminal-line-system { color: var(--muted); font-style: italic; }
:global(.dark) .terminal-line-stderr { color: #f87171; }
.terminal-input-row { display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--border); background: var(--background); }
.terminal-prompt { flex-shrink: 0; font-family: "JetBrains Mono", Consolas, monospace; font-size: 12px; font-weight: 600; color: var(--primary); }
.terminal-input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; color: var(--foreground); font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace; font-size: 12.5px; }
.terminal-input::placeholder { color: var(--muted); opacity: .75; }
</style>
