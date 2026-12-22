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
    <div class="modal-panel max-w-lg">
      <div class="flex items-center justify-between border-b border-border px-5 py-3">
        <h2 class="text-sm font-semibold">检查更新</h2>
        <button
          type="button"
          class="rounded px-1.5 text-muted transition-colors hover:bg-panel hover:text-foreground"
          @click="closeUpdateDialog"
        >
          ×
        </button>
      </div>

      <div class="flex flex-col gap-3 p-5">
        <p v-if="updateChecking" class="text-sm text-muted">正在检查最新版本…</p>

        <template v-else-if="updateError">
          <div class="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
            {{ updateError }}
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
          <div class="flex items-center gap-3 text-sm">
            <span class="text-muted">当前版本</span>
            <span class="font-medium">v{{ APP_VERSION }}</span>
            <span class="text-muted">→</span>
            <span class="text-muted">最新版本</span>
            <span class="font-medium">v{{ updateInfo.latest }}</span>
          </div>

          <template v-if="updateInfo.hasUpdate">
            <div class="flex items-center gap-2">
              <span
                class="rounded bg-primary/15 px-2 py-0.5 text-[11px] font-medium"
                style="color: var(--primary)"
              >
                发现新版本
              </span>
              <span v-if="updateInfo.publishedAt" class="text-[11px] text-muted">
                发布于 {{ updateInfo.publishedAt.slice(0, 10) }}
              </span>
            </div>
            <div
              v-if="updateInfo.notes"
              class="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-panel p-3 text-xs leading-relaxed"
            >
              {{ updateInfo.notes }}
            </div>
            <div v-if="updateInfo.assets.length > 0" class="flex flex-col gap-1.5">
              <span class="text-xs text-muted">下载安装包</span>
              <button
                v-for="asset in updateInfo.assets"
                :key="asset.name"
                type="button"
                class="flex items-center justify-between rounded-md border border-border px-3 py-1.5 text-left text-xs transition-colors hover:bg-panel"
                @click="openExternalUrl(asset.url)"
              >
                <span class="truncate">{{ asset.name }}</span>
                <span class="shrink-0 pl-3 text-[11px] text-muted">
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
                前往下载页
              </button>
            </div>
          </template>

          <template v-else>
            <p class="text-sm text-muted">当前已是最新版本。</p>
            <div class="flex justify-end">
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