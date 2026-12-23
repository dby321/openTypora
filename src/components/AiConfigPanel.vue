<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { settings, type AiProfile, type AiProviderType } from '../composables/useSettings'
import {
  AI_PROVIDER_LABELS,
  bashEnv,
  buildProfileEnv,
  powershellEnv,
} from '../composables/useAi'
import { openTerminal } from '../composables/useTerminal'
import { showToast } from '../composables/useToast'
import AppIcon from './AppIcon.vue'

const profiles = computed(() => settings.ai.profiles)
const selectedId = ref(settings.ai.activeId || profiles.value[0]?.id || '')
const applyMessage = ref('')
const applying = ref(false)
const showKey = ref(false)

watch(
  profiles,
  (list) => {
    if (list.length === 0) {
      selectedId.value = ''
      settings.ai.activeId = ''
      return
    }
    if (!list.some((item) => item.id === selectedId.value)) {
      selectedId.value = settings.ai.activeId && list.some((item) => item.id === settings.ai.activeId)
        ? settings.ai.activeId
        : list[0].id
    }
    if (!settings.ai.activeId || !list.some((item) => item.id === settings.ai.activeId)) {
      settings.ai.activeId = selectedId.value
    }
  },
  { deep: true, immediate: true },
)

const selected = computed(
  () => settings.ai.profiles.find((item) => item.id === selectedId.value) ?? null,
)
const isActive = computed(() => selected.value && settings.ai.activeId === selected.value.id)
const env = computed(() => buildProfileEnv(selected.value))
const psSnippet = computed(() => powershellEnv(env.value))
const bashSnippet = computed(() => bashEnv(env.value))

function addProfile() {
  const id = crypto.randomUUID()
  const profile: AiProfile = {
    id,
    name: `AI 服务 ${settings.ai.profiles.length + 1}`,
    type: 'claude',
    baseUrl: '',
    apiKey: '',
    model: '',
  }
  settings.ai.profiles.push(profile)
  selectedId.value = id
  if (!settings.ai.activeId) settings.ai.activeId = id
  applyMessage.value = ''
}

function removeProfile(profile: AiProfile) {
  settings.ai.profiles = settings.ai.profiles.filter((item) => item.id !== profile.id)
  applyMessage.value = ''
}

function setActive() {
  const profile = selected.value
  if (!profile) return
  settings.ai.activeId = profile.id
  showToast(`已切换当前 AI 配置：${profile.name}`, 'success')
}

async function applyToCli() {
  const profile = selected.value
  if (!profile) return
  if (!isTauri()) {
    showToast('写入 CLI 配置仅在桌面端可用', 'error')
    return
  }
  applying.value = true
  applyMessage.value = ''
  try {
    const message = await invoke<string>('apply_ai_config', {
      input: {
        profileType: profile.type,
        name: profile.name,
        baseUrl: profile.baseUrl,
        apiKey: profile.apiKey,
        model: profile.model,
      },
    })
    applyMessage.value = message
    showToast(message, 'success', 4200)
  } catch (err) {
    const message = typeof err === 'string' ? err : String(err)
    applyMessage.value = `应用失败：${message}`
    showToast(applyMessage.value, 'error', 4200)
  } finally {
    applying.value = false
  }
}

async function copySnippet(text: string) {
  if (!text) {
    showToast('请先填写 Base URL、API Key 或模型', 'info')
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    showToast('已复制环境变量命令', 'success')
  } catch {
    showToast('复制失败', 'error')
  }
}
</script>

<template>
  <section class="flex flex-col gap-4">
    <p class="rounded-md border border-border bg-panel px-3 py-2 text-[11px] leading-relaxed text-muted">
      参考 CC Switch 的工作流管理多个 AI 服务配置：支持 Claude Code、Codex CLI 与 OpenAI 兼容接口。配置保存在本机设置中，可一键写入对应 CLI 配置文件，或在终端中自动注入环境变量运行命令。API Key 仅保存在本机，请勿分享设置文件。
    </p>

    <div class="ai-layout">
      <div class="ai-sidebar">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-foreground">我的配置</span>
          <button type="button" class="btn-base h-7 px-2 text-[11px]" @click="addProfile">
            <AppIcon name="plus" :size="12" />
            <span>新建</span>
          </button>
        </div>
        <div v-if="profiles.length === 0" class="ai-empty">
          还没有 AI 配置，点击「新建」添加 Claude Code 或 Codex 服务。
        </div>
        <div v-else class="ai-list">
          <div
            v-for="profile in profiles"
            :key="profile.id"
            class="ai-item"
            :class="{ 'ai-item-selected': selectedId === profile.id }"
          >
            <button type="button" class="ai-item-main" @click="selectedId = profile.id; applyMessage = ''">
              <span class="ai-item-icon"><AppIcon name="key" :size="14" /></span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-xs font-medium text-foreground">{{ profile.name || '未命名配置' }}</span>
                <span class="block truncate text-[10.5px] text-muted">
                  {{ AI_PROVIDER_LABELS[profile.type] }}<template v-if="profile.model"> · {{ profile.model }}</template>
                </span>
              </span>
              <span v-if="settings.ai.activeId === profile.id" class="ai-active-dot" title="当前配置"></span>
            </button>
            <button type="button" class="icon-btn icon-btn-sm" title="删除配置" @click="removeProfile(profile)">
              <AppIcon name="trash" :size="13" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="selected" class="ai-editor">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-foreground">配置详情</span>
          <span v-if="isActive" class="ai-current-badge">当前生效</span>
        </div>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label class="field-label" for="ai-profile-name">配置名称</label>
            <input id="ai-profile-name" v-model="selected.name" class="input-base mt-1" placeholder="例如：Claude 中转" />
          </div>
          <div>
            <label class="field-label" for="ai-profile-type">CLI 类型</label>
            <select id="ai-profile-type" v-model="selected.type" class="input-base mt-1">
              <option value="claude">Claude Code（ANTHROPIC_*）</option>
              <option value="codex">Codex CLI（OPENAI_*）</option>
              <option value="openai">OpenAI 兼容（通用）</option>
            </select>
          </div>
        </div>
        <div>
          <label class="field-label" for="ai-profile-base-url">Base URL</label>
          <input
            id="ai-profile-base-url"
            v-model.trim="selected.baseUrl"
            class="input-base mt-1 font-mono text-xs"
            spellcheck="false"
            :placeholder="selected.type === 'claude' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1'"
          />
        </div>
        <div>
          <label class="field-label" for="ai-profile-api-key">API Key</label>
          <div class="mt-1 flex gap-2">
            <input
              id="ai-profile-api-key"
              v-model.trim="selected.apiKey"
              :type="showKey ? 'text' : 'password'"
              class="input-base flex-1 font-mono text-xs"
              spellcheck="false"
              autocomplete="off"
              placeholder="sk-..."
            />
            <button type="button" class="btn-base shrink-0" @click="showKey = !showKey">
              {{ showKey ? '隐藏' : '显示' }}
            </button>
          </div>
        </div>
        <div>
          <label class="field-label" for="ai-profile-model">模型（可选）</label>
          <input
            id="ai-profile-model"
            v-model.trim="selected.model"
            class="input-base mt-1 font-mono text-xs"
            spellcheck="false"
            :placeholder="selected.type === 'claude' ? 'claude-sonnet-4-5' : 'gpt-5'"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button v-if="!isActive" type="button" class="btn-base" @click="setActive">设为当前配置</button>
          <button type="button" class="btn-base btn-primary" :disabled="applying" @click="applyToCli">
            <AppIcon name="save" :size="13" />
            <span>{{ applying ? '写入中…' : '写入 CLI 配置' }}</span>
          </button>
          <button type="button" class="btn-base" @click="openTerminal">
            <AppIcon name="terminal" :size="13" />
            <span>打开终端</span>
          </button>
        </div>
        <p v-if="applyMessage" class="ai-apply-message">{{ applyMessage }}</p>

        <div class="ai-env-box">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11.5px] font-semibold text-foreground">终端注入的环境变量</span>
            <div class="flex items-center gap-1.5">
              <button type="button" class="btn-base h-7 px-2 text-[11px]" @click="copySnippet(psSnippet)">
                复制 PowerShell
              </button>
              <button type="button" class="btn-base h-7 px-2 text-[11px]" @click="copySnippet(bashSnippet)">
                复制 Bash
              </button>
            </div>
          </div>
          <pre v-if="Object.keys(env).length > 0" class="ai-env-code">{{ psSnippet }}</pre>
          <p v-else class="text-[11px] text-muted">填写 Base URL、API Key 或模型后，这里会生成对应的环境变量。</p>
        </div>
        <p class="text-[10.5px] leading-relaxed text-muted">
          提示：写入 Claude Code 会更新 <code>~/.claude/settings.json</code> 的 env 字段；写入 Codex 会更新 <code>~/.codex/auth.json</code> 与 <code>~/.codex/config.toml</code>（原文件会备份为 .opentypora.bak）。
        </p>
      </div>
      <div v-else class="ai-editor ai-empty">
        点击左上角「新建」开始添加 AI 服务配置。
      </div>
    </div>
  </section>
</template>

<style scoped>
.ai-layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 14px; align-items: start; }
.ai-sidebar { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--border); border-radius: 12px; background: var(--panel); min-height: 220px; }
.ai-list { display: flex; flex-direction: column; gap: 4px; max-height: 380px; overflow-y: auto; }
.ai-item { display: flex; align-items: center; gap: 2px; border-radius: 8px; border: 1px solid transparent; transition: background-color .15s, border-color .15s; }
.ai-item:hover { background: var(--background); }
.ai-item-selected { background: var(--background); border-color: var(--primary); }
.ai-item-main { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; padding: 7px 6px 7px 8px; text-align: left; }
.ai-item-icon { display: inline-flex; width: 26px; height: 26px; flex-shrink: 0; align-items: center; justify-content: center; border-radius: 7px; background: var(--primary-soft); color: var(--primary); }
.ai-active-dot { width: 7px; height: 7px; flex-shrink: 0; border-radius: 999px; background: #22c55e; }
.ai-editor { display: flex; flex-direction: column; gap: 11px; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--background); min-height: 220px; }
.ai-empty { display: flex; align-items: center; justify-content: center; text-align: center; font-size: 12px; color: var(--muted); padding: 16px; }
.ai-current-badge { padding: 2px 7px; border-radius: 999px; background: rgba(34, 197, 94, .14); color: #15803d; font-size: 10.5px; font-weight: 600; }
:global(.dark) .ai-current-badge { color: #4ade80; }
.ai-apply-message { padding: 7px 9px; border-radius: 8px; border: 1px solid var(--border); background: var(--panel); font-size: 11px; line-height: 1.5; color: var(--muted); word-break: break-all; }
.ai-env-box { display: flex; flex-direction: column; gap: 7px; padding: 10px; border: 1px solid var(--border); border-radius: 9px; background: var(--panel); }
.ai-env-code { margin: 0; max-height: 100px; overflow: auto; font-family: "JetBrains Mono", Consolas, monospace; font-size: 10.5px; line-height: 1.55; color: var(--foreground); white-space: pre-wrap; word-break: break-all; }
.ai-editor code { padding: 1px 4px; border-radius: 4px; border: 1px solid var(--border); background: var(--panel); font-family: "JetBrains Mono", Consolas, monospace; font-size: 10px; }
@media (max-width: 720px) {
  .ai-layout { grid-template-columns: 1fr; }
}
</style>
