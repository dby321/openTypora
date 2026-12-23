<script setup lang="ts">
import { computed, ref } from 'vue'
import { isTauri } from '@tauri-apps/api/core'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import type { ComponentPublicInstance } from 'vue'
import { settings } from '../composables/useSettings'
import { mindmapOpen } from '../composables/useMindmap'
import {
  terminalOpen,
  terminalHeight,
  terminalMaximized,
  sessions,
  activeSessionId,
  createTerminalSession,
  closeTerminal,
  setActiveTerminalSession,
  killTerminalSession,
  clearActiveTerminal,
  setTerminalHeight,
  persistTerminalHeight,
  toggleTerminalMaximized,
  attachTerminalElement,
  shellOptionsForPlatform,
  defaultShellForPlatform,
  openTerminalWithProfile,
  focusTerminalSession,
} from '../composables/useTerminal'
import AppIcon from './AppIcon.vue'

const isDesktop = isTauri()
const shellChoices = shellOptionsForPlatform()
const selectedShell = ref(defaultShellForPlatform())
const selectedProfileId = ref('')
const customCwd = ref(localStorage.getItem('opentypora-terminal-cwd') || '')

const activeProfileForLaunch = computed(() => {
  return (
    settings.ai.profiles.find((p) => p.id === selectedProfileId.value) ||
    settings.ai.profiles.find((p) => p.id === settings.ai.activeId) ||
    null
  )
})

function selectedNewProfile() {
  return settings.ai.profiles.find((p) => p.id === selectedProfileId.value) || null
}

async function onCreateNew() {
  await createTerminalSession({
    shell: selectedShell.value,
    profile: selectedNewProfile(),
    cwd: customCwd.value || undefined,
  })
}

async function onRunCli(kind: 'claude' | 'codex') {
  await openTerminalWithProfile(activeProfileForLaunch.value, kind, customCwd.value || undefined)
}

async function chooseCwd() {
  if (!isDesktop) return
  const chosen = await openDialog({ directory: true, multiple: false, title: '选择终端工作目录' })
  if (typeof chosen === 'string' && chosen) {
    customCwd.value = chosen
    localStorage.setItem('opentypora-terminal-cwd', chosen)
  }
}

function onCwdInputChange() {
  localStorage.setItem('opentypora-terminal-cwd', customCwd.value.trim())
}

function bindSessionHost(id: string, el: Element | ComponentPublicInstance | null) {
  attachTerminalElement(id, el instanceof HTMLElement ? el : null)
}

let resizing = false
let resizeStartY = 0
let resizeStartHeight = 0

function onResizeDown(event: PointerEvent) {
  resizing = true
  resizeStartY = event.clientY
  resizeStartHeight = terminalHeight.value
  try {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  } catch {
    // Ignore pointer capture failures
  }
}

function onResizeMove(event: PointerEvent) {
  if (!resizing) return
  setTerminalHeight(resizeStartHeight + (resizeStartY - event.clientY))
}

function onResizeUp() {
  if (!resizing) return
  resizing = false
  persistTerminalHeight()
}
</script>

<template>
  <section
    v-show="terminalOpen && !mindmapOpen"
    class="terminal-dock"
    :style="{ height: terminalMaximized ? '66vh' : terminalHeight + 'px' }"
    aria-label="集成终端"
    data-print="hide"
  >
    <div
      class="term-resize-bar"
      title="拖拽调整终端面板高度"
      @pointerdown="onResizeDown"
      @pointermove="onResizeMove"
      @pointerup="onResizeUp"
      @pointercancel="onResizeUp"
    ></div>

    <header class="term-head">
      <div class="term-tabs" role="tablist" aria-label="终端会话">
        <span class="term-brand-tag" title="集成终端">
          <AppIcon name="terminal" :size="14" />
          <span>终端</span>
        </span>
        <div
          v-for="s in sessions"
          :key="s.id"
          role="tab"
          tabindex="0"
          class="term-tab"
          :class="{ 'term-tab-active': s.id === activeSessionId, 'term-tab-exited': s.exited }"
          :aria-selected="s.id === activeSessionId"
          :title="s.cwd ? '工作目录：' + s.cwd : s.title"
          @click="setActiveTerminalSession(s.id)"
          @keydown.enter="setActiveTerminalSession(s.id)"
        >
          <span class="term-tab-dot"></span>
          <span class="term-tab-label">{{ s.title }}</span>
          <button
            v-if="s.id === activeSessionId"
            type="button"
            class="term-tab-close"
            title="终止此终端会话"
            @click.stop="killTerminalSession(s.id)"
          >×</button>
        </div>
      </div>

      <div class="term-actions">
        <select v-model="selectedShell" class="term-select term-select-shell" title="新终端 Shell 类型">
          <option v-for="opt in shellChoices" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
        <select v-model="selectedProfileId" class="term-select term-select-profile" title="新建终端时注入的 AI 环境配置（不影响已打开的会话）">
          <option value="">无 AI 环境注入</option>
          <option v-for="p in settings.ai.profiles" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
        <button type="button" class="btn-base term-btn-new" title="按所选 Shell 与配置新建终端会话" @click="onCreateNew">
          <AppIcon name="plus" :size="12" />
          <span>新建</span>
        </button>
        <button type="button" class="btn-base term-btn-cli" title="新建独立会话并用所选 AI 配置启动 Claude Code" @click="onRunCli('claude')">Claude</button>
        <button type="button" class="btn-base term-btn-cli" title="新建独立会话并用所选 AI 配置启动 Codex CLI" @click="onRunCli('codex')">Codex</button>
        <button type="button" class="icon-btn icon-btn-sm" title="选择新终端默认工作目录" @click="chooseCwd">
          <AppIcon name="folder-open" :size="14" />
        </button>
        <button type="button" class="icon-btn icon-btn-sm" title="清空当前终端缓冲区" @click="clearActiveTerminal">清</button>
        <button
          type="button"
          class="icon-btn icon-btn-sm"
          :title="terminalMaximized ? '恢复终端高度' : '最大化终端面板'"
          @click="toggleTerminalMaximized"
        >
          {{ terminalMaximized ? '↙' : '↕' }}
        </button>
        <button
          type="button"
          class="icon-btn icon-btn-sm"
          title="隐藏终端面板（Ctrl+反引号 可重新打开）"
          @click="closeTerminal"
        >
          <AppIcon name="chevron-down" :size="14" />
        </button>
      </div>
    </header>

    <div v-if="!isDesktop" class="term-empty-state">集成 PTY 终端仅在桌面应用中可用（支持 PowerShell / bash、交互式 CLI 与 ANSI 全屏程序）。</div>
    <div v-else class="term-stage">
      <div
        v-for="s in sessions"
        v-show="s.id === activeSessionId"
        :key="s.id"
        :ref="(el) => bindSessionHost(s.id, el)"
        class="term-host"
        :data-session-id="s.id"
      ></div>
      <div v-if="sessions.length === 0" class="term-empty-state">
        <p>暂无终端会话，点击下方按钮启动交互式 Shell。</p>
        <button type="button" class="btn-base btn-primary" @click="onCreateNew">启动终端</button>
      </div>
    </div>

    <footer v-if="customCwd || selectedNewProfile()" class="term-status-strip">
      <span v-if="customCwd" class="truncate">默认目录：{{ customCwd }}</span>
      <span v-if="selectedNewProfile()" class="truncate">新会话注入：{{ selectedNewProfile()?.name }}</span>
      <span class="term-hint">Ctrl+反引号 显隐 · Ctrl+Shift+C/V 复制粘贴 · 拖拽顶部边框调高</span>
      <input v-if="customCwd" v-model="customCwd" class="term-cwd-edit" title="修改后仅影响之后新建的会话" @change="onCwdInputChange" />
    </footer>
  </section>
</template>

<style>
@import '@xterm/xterm/css/xterm.css';
</style>

<style scoped>
.terminal-dock {
  position: relative;
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  width: 100%;
  min-height: 140px;
  border-top: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  z-index: 20;
}
.term-resize-bar {
  height: 5px;
  flex-shrink: 0;
  cursor: ns-resize;
  background: transparent;
  transition: background-color 0.15s;
}
.term-resize-bar:hover {
  background: var(--primary-soft);
}
.term-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 34px;
  padding: 0 8px 0 10px;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
  flex-shrink: 0;
}
.term-tabs {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}
.term-brand-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-right: 6px;
  color: var(--muted);
  font-size: 11.5px;
  font-weight: 600;
  flex-shrink: 0;
}
.term-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--muted);
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
}
.term-tab:hover {
  background: var(--background);
  color: var(--foreground);
}
.term-tab-active {
  background: var(--background);
  border-color: var(--border);
  color: var(--foreground);
}
.term-tab-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #22c55e;
}
.term-tab-exited .term-tab-dot {
  background: var(--muted);
}
.term-tab-exited .term-tab-label {
  text-decoration: line-through;
}
.term-tab-close {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
}
.term-tab-close:hover {
  color: var(--foreground);
}
.term-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.term-select {
  height: 26px;
  max-width: 150px;
  padding: 0 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--background);
  color: var(--foreground);
  font-size: 11px;
  outline: none;
}
.term-select:focus {
  border-color: var(--primary);
}
.term-btn-new,
.term-btn-cli {
  height: 26px;
  padding: 0 8px;
  font-size: 11px;
}
.term-btn-new {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.term-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  background: var(--background);
}
.term-host {
  position: absolute;
  inset: 0;
  padding: 4px 10px 6px;
}
.term-empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
  color: var(--muted);
  font-size: 12px;
}
.term-status-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 22px;
  padding: 0 12px;
  border-top: 1px solid var(--border);
  background: var(--panel);
  color: var(--muted);
  font-size: 10.5px;
}
.term-hint {
  margin-left: auto;
  flex-shrink: 0;
}
.term-cwd-edit {
  display: none;
}
@media (max-width: 960px) {
  .term-select-profile,
  .term-btn-cli,
  .term-status-strip {
    display: none;
  }
  .term-select-shell {
    max-width: 96px;
  }
}
</style>