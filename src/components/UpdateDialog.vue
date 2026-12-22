<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import {
  checkForUpdate,
  closeUpdateDialog,
  updateChecking,
  updateDialogOpen,
  updateError,
  updateInfo,
} from '../composables/useUpdate'
import { openExternalUrl } from '../composables/useBrowser'
import { APP_VERSION } from '../constants'
import AppIcon from './AppIcon.vue'

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB'
  return bytes + ' B'
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && updateDialogOpen.value) closeUpdateDialog()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div v-if="updateDialogOpen" data-print="hide" class="modal-overlay" @click.self="closeUpdateDialog">
    <div class="modal-panel max-w-[520px]">
      <div class="flex items-center justify-between border-b border-border px-5 py-3.5">
        <div class="flex items-center gap-2.5">
          <span
            class="flex size-8 items-center justify-center rounded-lg"
            style="background: var(--primary-soft); color: var(--primary)"
          >
            <AppIcon name="sparkles" :size="16" />
          </span>
          <h2 class="text-sm font-semibold">检查更新</h2>
        </div>
        <button
          type="button"
          class="flex size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-foreground"
          title="关闭 (Esc)"
          @click="closeUpdateDialog"
        >
          <AppIcon name="x" :size="15" />
        </button>
      </div>

      <div class="flex flex-col gap-4 p-5">
        <div v-if="updateChecking" class="flex flex-col items-center gap-2.5 py-6 text-center">
          <AppIcon name="refresh" :size="22" class="animate-spin text-primary" />
          <p class="text-sm text-muted">正在检查最新版本…</p>
        </div>

        <template v-else-if="updateError">
          <div class="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs leading-relaxed text-red-600 dark:text-red-400">
            <AppIcon name="alert" :size="16" class="mt-px" />
            <span>{{ updateError }}</span>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-base" @click="closeUpdateDialog">关闭</button>
            <button
              type="button"
              class="btn-base btn-primary"
              @click="checkForUpdate({ showDialog: true })"
            >
              重试
            </button>
          </div>
        </template>

        <template v-else-if="updateInfo">
          <div class="flex items-center gap-2 rounded-xl border border-border bg-panel p-3">
            <div class="flex-1 rounded-lg border border-border bg-background px-3 py-2">
              <div class="text-[10px] font-medium uppercase tracking-wider text-muted">当前版本</div>
              <div class="mt-0.5 text-sm font-semibold">v{{ APP_VERSION }}</div>
            </div>
            <AppIcon name="chevron-right" :size="16" class="text-muted" />
            <div class="flex-1 rounded-lg border px-3 py-2" :style="updateInfo.hasUpdate ? { borderColor: 'var(--primary)', background: 'var(--primary-softer)' } : {}">
              <div class="text-[10px] font-medium uppercase tracking-wider text-muted">最新版本</div>
              <div class="mt-0.5 text-sm font-semibold" :style="updateInfo.hasUpdate ? { color: 'var(--primary)' } : {}">
                v{{ updateInfo.latest }}
              </div>
            </div>
          </div>

          <template v-if="updateInfo.hasUpdate">
            <div class="flex items-center gap-2">
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style="background: var(--primary-soft); color: var(--primary)"
              >
                发现新版本
              </span>
              <span v-if="updateInfo.publishedAt" class="text-[11px] text-muted">
                发布于 {{ updateInfo.publishedAt.slice(0, 10) }}
              </span>
            </div>
            <div
              v-if="updateInfo.notes"
              class="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-panel p-3.5 text-xs leading-relaxed"
            >
              {{ updateInfo.notes }}
            </div>
            <div v-if="updateInfo.assets.length > 0" class="flex flex-col gap-1.5">
              <span class="text-[11px] font-medium text-muted">下载安装包</span>
              <button
                v-for="asset in updateInfo.assets"
                :key="asset.name"
                type="button"
                class="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-left text-xs transition-colors hover:border-primary/50 hover:bg-panel"
                @click="openExternalUrl(asset.url)"
              >
                <span class="flex min-w-0 items-center gap-2">
                  <AppIcon name="download" :size="14" class="text-muted" />
                  <span class="truncate">{{ asset.name }}</span>
                </span>
                <span class="shrink-0 rounded-md bg-panel px-1.5 py-0.5 text-[10.5px] text-muted">
                  {{ formatSize(asset.size) }}
                </span>
              </button>
            </div>
            <div class="mt-1 flex justify-end gap-2">
              <button type="button" class="btn-base" @click="closeUpdateDialog">稍后提醒</button>
              <button
                type="button"
                class="btn-base btn-primary"
                @click="openExternalUrl(updateInfo.url)"
              >
                <AppIcon name="external-link" :size="14" />
                <span>前往下载页</span>
              </button>
            </div>
          </template>

          <template v-else>
            <div class="flex flex-col items-center gap-2.5 py-4 text-center">
              <span
                class="flex size-11 items-center justify-center rounded-full"
                style="background: rgba(34, 197, 94, 0.14); color: #16a34a"
              >
                <AppIcon name="check-circle" :size="22" />
              </span>
              <p class="text-sm font-medium">当前已是最新版本</p>
              <p class="text-xs text-muted">感谢使用 openTypora</p>
            </div>
            <div class="flex justify-center">
              <button type="button" class="btn-base btn-primary" @click="closeUpdateDialog">
                好的
              </button>
            </div>
          </template>
        </template>
      </div>
    </div>
  </div>
</template>
