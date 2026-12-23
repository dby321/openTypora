<script setup lang="ts">
import { computed, onMounted, ref, onUnmounted } from 'vue'
import { open } from '@tauri-apps/plugin-dialog'
import { isTauri } from '@tauri-apps/api/core'
import {
  closeSettings,
  settings,
  settingsOpen,
  settingsTab,
  type PdfMarginPreset,
  type PdfPageSize,
  type SettingsTab,
  type ThemeMode,
} from '../composables/useSettings'
import { exportPdf } from '../composables/useExport'
import { isDark } from '../composables/useTheme'
import { THEMES, type ThemeDefinition } from '../themes'
import {
  runSync,
  syncError,
  syncSummary,
  syncing,
  testConnection,
  testError,
  testOk,
  testing,
} from '../composables/useSync'
import {
  checkForUpdate,
  openUpdateDialog,
  updateChecking,
  updateError,
  updateInfo,
} from '../composables/useUpdate'
import { openExternalUrl } from '../composables/useBrowser'
import { showToast } from '../composables/useToast'
import { APP_VERSION, GITHUB_URL, PROJECT_URL } from '../constants'
import AppIcon from './AppIcon.vue'
import ToggleSwitch from './ToggleSwitch.vue'
import AiConfigPanel from './AiConfigPanel.vue'

const ISSUES_URL = GITHUB_URL + '/issues'

const tabs: { id: SettingsTab; label: string; icon: string }[] = [
  { id: 'appearance', label: '外观与主题', icon: 'palette' },
  { id: 'editor', label: '编辑器', icon: 'type' },
  { id: 'pdf', label: '导出 PDF', icon: 'layout' },
  { id: 'sync', label: '云同步', icon: 'cloud' },
  { id: 'ai', label: 'AI 与终端', icon: 'key' },
  { id: 'about', label: '更新与关于', icon: 'sparkles' },
]

const pdfPageSizes: { value: PdfPageSize; label: string }[] = [
  { value: 'A4', label: '210 × 297 mm' },
  { value: 'A3', label: '297 × 420 mm' },
  { value: 'A5', label: '148 × 210 mm' },
  { value: 'Letter', label: '8.5 × 11 in' },
  { value: 'Legal', label: '8.5 × 14 in' },
]

const PAGE_DIMENSIONS: Record<PdfPageSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A5: { width: 148, height: 210 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
}

type MarginKey = 'marginTop' | 'marginRight' | 'marginBottom' | 'marginLeft'

const marginFields: { key: MarginKey; label: string }[] = [
  { key: 'marginTop', label: '上边距' },
  { key: 'marginRight', label: '右边距' },
  { key: 'marginBottom', label: '下边距' },
  { key: 'marginLeft', label: '左边距' },
]

const marginPresets: { id: PdfMarginPreset; label: string }[] = [
  { id: 'none', label: '无' },
  { id: 'narrow', label: '窄' },
  { id: 'normal', label: '适中' },
  { id: 'wide', label: '宽' },
  { id: 'custom', label: '自定义' },
]

const MARGIN_PRESET_VALUES: Record<Exclude<PdfMarginPreset, 'custom'>, number> = {
  none: 0,
  narrow: 10,
  normal: 20,
  wide: 30,
}

const themeQuery = ref('')
const filteredThemes = computed(() => {
  const q = themeQuery.value.trim().toLowerCase()
  if (!q) return THEMES
  return THEMES.filter(
    (theme) =>
      theme.name.toLowerCase().includes(q) ||
      theme.description.toLowerCase().includes(q) ||
      theme.id.toLowerCase().includes(q),
  )
})

const previewDimensions = computed(() => {
  const spec = PAGE_DIMENSIONS[settings.pdf.pageSize]
  return settings.pdf.orientation === 'landscape'
    ? { width: spec.height, height: spec.width }
    : { width: spec.width, height: spec.height }
})

const pdfPagePreviewStyle = computed(() => ({
  aspectRatio: previewDimensions.value.width + ' / ' + previewDimensions.value.height,
}))

const pdfContentPreviewStyle = computed(() => {
  const { width, height } = previewDimensions.value
  const pct = (value: number, total: number) => Math.min(45, (value / total) * 100) + '%'
  return {
    top: pct(settings.pdf.marginTop, height),
    right: pct(settings.pdf.marginRight, width),
    bottom: pct(settings.pdf.marginBottom, height),
    left: pct(settings.pdf.marginLeft, width),
  }
})

function applyMarginPreset(preset: PdfMarginPreset) {
  settings.pdf.marginPreset = preset
  if (preset === 'custom') return
  const value = MARGIN_PRESET_VALUES[preset]
  settings.pdf.marginTop = value
  settings.pdf.marginRight = value
  settings.pdf.marginBottom = value
  settings.pdf.marginLeft = value
}

function updateMargin(key: MarginKey, event: Event) {
  const raw = Number((event.target as HTMLInputElement).value)
  const value = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0
  settings.pdf[key] = value
  settings.pdf.marginPreset = 'custom'
}

function printFromSettings() {
  closeSettings()
  void exportPdf()
}

const modes: { id: ThemeMode; label: string }[] = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
]

const shortcuts = [
  { label: '打开文件', keys: 'Ctrl+O' },
  { label: '新建文档', keys: 'Ctrl+N' },
  { label: '保存', keys: 'Ctrl+S' },
  { label: '另存为', keys: 'Ctrl+Shift+S' },
  { label: '关闭标签页', keys: 'Ctrl+W' },
  { label: '源码模式', keys: 'Ctrl+/' },
  { label: '查找', keys: 'Ctrl+F' },
  { label: '查找替换', keys: 'Ctrl+H' },
  { label: '快速打开', keys: 'Ctrl+P' },
  { label: '命令面板', keys: 'Ctrl+Shift+P' },
  { label: '跳转到行（源码模式）', keys: 'Ctrl+G' },
  { label: '添加批注（选中文字）', keys: 'Ctrl+Alt+M' },
  { label: '进入全屏', keys: 'F11' },
  { label: '放大 / 缩小 / 重置缩放', keys: 'Ctrl+= / Ctrl+- / Ctrl+0' },
  { label: '打开设置', keys: 'Ctrl+,' },
]

function paletteFor(theme: ThemeDefinition) {
  const dark = settings.themeMode === 'dark' || (settings.themeMode === 'system' && isDark.value)
  return theme[dark ? 'dark' : 'light']
}

async function chooseSyncFolder() {
  if (!isTauri()) {
    showToast('目录选择仅在桌面端可用', 'error')
    return
  }
  const chosen = await open({ directory: true, multiple: false, title: '选择本地同步目录' })
  if (typeof chosen === 'string') settings.sync.localDir = chosen
}

async function chooseCloudFolder() {
  if (!isTauri()) {
    showToast('目录选择仅在桌面端可用', 'error')
    return
  }
  const label = settings.sync.provider === 'quark' ? '夸克网盘' : '百度网盘'
  const chosen = await open({
    directory: true,
    multiple: false,
    title: `选择${label}本地同步目录`,
  })
  if (typeof chosen === 'string') settings.sync.cloudDir = chosen
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && settingsOpen.value) closeSettings()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div v-if="settingsOpen" data-print="hide" class="modal-overlay" @click.self="closeSettings">
    <div class="modal-panel max-w-4xl">
      <div class="flex items-center justify-between border-b border-border px-5 py-3.5">
        <div class="flex items-center gap-2.5">
          <span
            class="flex size-8 items-center justify-center rounded-lg"
            style="background: var(--primary-soft); color: var(--primary)"
          >
            <AppIcon name="settings" :size="16" />
          </span>
          <h2 class="text-sm font-semibold">设置</h2>
        </div>
        <button
          type="button"
          class="flex size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-foreground"
          title="关闭 (Esc)"
          @click="closeSettings"
        >
          <AppIcon name="x" :size="15" />
        </button>
      </div>
      <div class="flex flex-col md:min-h-[480px] md:flex-row">
        <nav class="flex w-full shrink-0 gap-1 overflow-x-auto border-b border-border bg-panel/40 p-2 md:w-52 md:flex-col md:overflow-visible md:border-b-0 md:border-r md:p-3">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="nav-item flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors md:w-full"
            :class="
              settingsTab === tab.id
                ? 'nav-item-active'
                : 'text-muted hover:bg-panel hover:text-foreground'
            "
            @click="settingsTab = tab.id"
          >
            <AppIcon :name="tab.icon" :size="15" />
            <span>{{ tab.label }}</span>
          </button>
          <div class="mt-auto hidden items-center gap-1.5 px-2.5 pt-4 text-[11px] text-muted md:flex">
            <span class="size-1.5 rounded-full" style="background: var(--primary)"></span>
            openTypora · v{{ APP_VERSION }}
          </div>
        </nav>

        <div class="settings-content min-w-0 flex-1 overflow-y-auto p-4 sm:p-5 md:p-6">
          <!-- 外观与主题 -->
          <section v-if="settingsTab === 'appearance'" class="flex flex-col gap-5">
            <div>
              <span class="field-label">明暗模式</span>
              <div class="segmented mt-1.5">
                <button
                  v-for="mode in modes"
                  :key="mode.id"
                  type="button"
                  class="seg-btn"
                  :class="{ 'seg-btn-active': settings.themeMode === mode.id }"
                  @click="settings.themeMode = mode.id"
                >
                  {{ mode.label }}
                </button>
              </div>
            </div>

            <div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="field-label">主题配色（共 {{ THEMES.length }} 套）</span>
                <input
                  v-model="themeQuery"
                  class="input-base max-w-[190px] py-1 text-xs"
                  placeholder="搜索主题名称…"
                  spellcheck="false"
                />
              </div>
              <div class="mt-2 grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                <button
                  v-for="theme in filteredThemes"
                  :key="theme.id"
                  type="button"
                  class="theme-card"
                  :class="{ 'theme-card-active': settings.themeId === theme.id }"
                  @click="settings.themeId = theme.id"
                >
                  <div
                    class="relative flex h-16 items-center gap-2 overflow-hidden rounded-lg border p-2.5"
                    :style="{
                      background: paletteFor(theme).background,
                      borderColor: paletteFor(theme).border,
                    }"
                  >
                    <div
                      class="flex h-full w-4 flex-col gap-1 rounded-sm p-1"
                      :style="{ background: paletteFor(theme).panel }"
                    >
                      <div class="h-1 w-full rounded-sm" :style="{ background: paletteFor(theme).primary, opacity: 0.85 }"></div>
                      <div class="h-1 w-full rounded-sm" :style="{ background: paletteFor(theme).muted, opacity: 0.4 }"></div>
                    </div>
                    <div class="flex flex-1 flex-col gap-1.5">
                      <div
                        class="h-2 w-12 rounded-sm"
                        :style="{ background: paletteFor(theme).primary }"
                      ></div>
                      <div
                        class="h-1.5 w-16 rounded-sm"
                        :style="{ background: paletteFor(theme).foreground, opacity: 0.8 }"
                      ></div>
                      <div
                        class="h-1 w-11 rounded-sm"
                        :style="{ background: paletteFor(theme).muted, opacity: 0.55 }"
                      ></div>
                    </div>
                    <span
                      v-if="settings.themeId === theme.id"
                      class="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full text-white shadow-sm"
                      style="background: var(--primary)"
                    >
                      <AppIcon name="check-circle" :size="12" />
                    </span>
                  </div>
                  <div class="mt-1.5 text-left">
                    <div class="text-xs font-medium">
                      {{ theme.name }}
                      <span
                        v-if="settings.themeId === theme.id"
                        class="ml-1 text-[10px]"
                        style="color: var(--primary)"
                      >
                        使用中
                      </span>
                    </div>
                    <div class="text-[11px] leading-snug text-muted">{{ theme.description }}</div>
                  </div>
                </button>
              </div>
              <div v-if="filteredThemes.length === 0" class="mt-3 text-center text-xs text-muted">
                没有匹配的主题
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between">
                <span class="field-label">字体大小</span>
                <span class="text-xs text-muted">{{ settings.fontSize }} px</span>
              </div>
              <input
                v-model.number="settings.fontSize"
                type="range"
                min="12"
                max="26"
                step="1"
                class="mt-2 w-full"
                :style="{ accentColor: 'var(--primary)' }"
              />
            </div>

            <div>
              <label class="field-label" for="editor-width-select">编辑区宽度</label>
              <select
                id="editor-width-select"
                v-model="settings.editorWidth"
                class="input-base mt-1.5"
              >
                <option value="narrow">窄（680px）</option>
                <option value="medium">适中（768px）</option>
                <option value="wide">宽（940px）</option>
                <option value="full">铺满窗口</option>
              </select>
            </div>

            <div class="flex flex-col gap-2">
              <label class="toggle-row">
                <span>
                  <span class="block text-sm">专注模式</span>
                  <span class="block text-xs text-muted">突出显示当前编辑的段落，弱化其他内容</span>
                </span>
                <ToggleSwitch v-model="settings.focusMode" />
              </label>
              <label class="toggle-row">
                <span>
                  <span class="block text-sm">打字机模式</span>
                  <span class="block text-xs text-muted">输入时自动滚动，让光标停留在可视区域中央</span>
                </span>
                <ToggleSwitch v-model="settings.typewriterMode" />
              </label>
            </div>
          </section>

          <!-- 编辑器 -->
          <section v-else-if="settingsTab === 'editor'" class="flex flex-col gap-4">
            <label class="toggle-row">
              <span>
                <span class="block text-sm">自动保存</span>
                <span class="block text-xs text-muted">定期保存已命名的文档；未命名草稿会自动保留并在下次启动时恢复</span>
              </span>
              <ToggleSwitch v-model="settings.autoSave" />
            </label>
            <div v-if="settings.autoSave" class="flex items-center gap-2 text-xs text-muted">
              自动保存间隔
              <input
                v-model.number="settings.autoSaveInterval"
                type="number"
                min="5"
                max="600"
                class="input-base w-24"
              />
              秒
            </div>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">拼写检查</span>
                <span class="block text-xs text-muted">在编辑区启用系统拼写检查（英文为主）</span>
              </span>
              <ToggleSwitch v-model="settings.spellcheck" />
            </label>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">智能标点</span>
                <span class="block text-xs text-muted">自动将引号、-- 与 ... 转换为弯引号、破折号和省略号</span>
              </span>
              <ToggleSwitch v-model="settings.smartPunctuation" />
            </label>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">自动配对括号与引号</span>
                <span class="block text-xs text-muted">输入 (、[、{、引号等时自动补全闭合符号，再次输入闭合符号可跳过</span>
              </span>
              <ToggleSwitch v-model="settings.autoPair" />
            </label>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">Emoji 短代码</span>
                <span class="block text-xs text-muted">输入 :smile: 等短代码后自动转换为对应 Emoji</span>
              </span>
              <ToggleSwitch v-model="settings.emojiShortcodes" />
            </label>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">源码模式显示行号</span>
                <span class="block text-xs text-muted">在 Markdown 源码模式左侧显示行号（关闭自动换行时生效）</span>
              </span>
              <ToggleSwitch v-model="settings.sourceLineNumbers" />
            </label>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">源码模式自动换行</span>
                <span class="block text-xs text-muted">长行在源码模式下自动折行显示</span>
              </span>
              <ToggleSwitch v-model="settings.sourceWrap" />
            </label>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">只读模式</span>
                <span class="block text-xs text-muted">锁定编辑区，仅可浏览与复制内容</span>
              </span>
              <ToggleSwitch v-model="settings.readOnly" />
            </label>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">启动时恢复上次打开的文档</span>
                <span class="block text-xs text-muted">重新打开上次退出时保留的标签页</span>
              </span>
              <ToggleSwitch v-model="settings.restoreSession" />
            </label>
            <div>
              <label class="field-label" for="custom-css-input">自定义 CSS</label>
              <textarea
                id="custom-css-input"
                v-model="settings.customCss"
                class="input-base mt-1.5 min-h-[90px] resize-y font-mono text-xs"
                spellcheck="false"
                placeholder="/* 例如：*/.tiptap-prose { letter-spacing: 0.02em; }"
              ></textarea>
              <p class="mt-1.5 text-[11px] text-muted">样式会实时应用到编辑器界面，并随设置保存在本机。</p>
            </div>
            <p class="rounded-md border border-border bg-panel px-3 py-2 text-[11px] leading-relaxed text-muted">
              小提示：编辑器支持表格编辑、任务列表、KaTeX 数学公式、Mermaid 图表、脚注与 [toc] 目录；图片可以直接粘贴或拖拽到文档中，已保存的文档会把图片存入同级的 assets 目录。
            </p>
          </section>

          <!-- 导出 PDF -->
          <section v-else-if="settingsTab === 'pdf'" class="flex flex-col gap-4">
            <div>
              <span class="field-label">纸张大小</span>
              <div class="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <button
                  v-for="size in pdfPageSizes"
                  :key="size.value"
                  type="button"
                  class="pdf-option-card"
                  :class="{ 'pdf-option-card-active': settings.pdf.pageSize === size.value }"
                  @click="settings.pdf.pageSize = size.value"
                >
                  <span class="block text-sm font-medium">{{ size.value }}</span>
                  <span class="block text-[11px] text-muted">{{ size.label }}</span>
                </button>
              </div>
            </div>

            <div>
              <span class="field-label">页面方向</span>
              <div class="segmented mt-1.5">
                <button
                  type="button"
                  class="seg-btn"
                  :class="{ 'seg-btn-active': settings.pdf.orientation === 'portrait' }"
                  @click="settings.pdf.orientation = 'portrait'"
                >
                  纵向
                </button>
                <button
                  type="button"
                  class="seg-btn"
                  :class="{ 'seg-btn-active': settings.pdf.orientation === 'landscape' }"
                  @click="settings.pdf.orientation = 'landscape'"
                >
                  横向
                </button>
              </div>
            </div>

            <div>
              <span class="field-label">页边距</span>
              <div class="segmented mt-1.5">
                <button
                  v-for="preset in marginPresets"
                  :key="preset.id"
                  type="button"
                  class="seg-btn"
                  :class="{ 'seg-btn-active': settings.pdf.marginPreset === preset.id }"
                  @click="applyMarginPreset(preset.id)"
                >
                  {{ preset.label }}
                </button>
              </div>
              <div class="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label
                  v-for="field in marginFields"
                  :key="field.key"
                  class="flex flex-col gap-1 text-[11px] text-muted"
                >
                  {{ field.label }}
                  <span class="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      class="input-base"
                      :value="settings.pdf[field.key]"
                      @input="updateMargin(field.key, $event)"
                    />
                    <span class="shrink-0">mm</span>
                  </span>
                </label>
              </div>
            </div>

            <div class="flex flex-col items-start gap-4 rounded-md border border-border bg-panel p-3 sm:flex-row">
              <div class="pdf-page-preview shrink-0" :style="pdfPagePreviewStyle">
                <div class="absolute" :style="pdfContentPreviewStyle">
                  <div class="pdf-preview-line" style="width: 58%; height: 7px"></div>
                  <div class="pdf-preview-line mt-1.5" style="width: 92%"></div>
                  <div class="pdf-preview-line mt-1" style="width: 86%"></div>
                  <div class="pdf-preview-line mt-1" style="width: 90%"></div>
                  <div class="pdf-preview-line mt-1.5" style="width: 70%"></div>
                  <div class="pdf-preview-line mt-1" style="width: 88%"></div>
                </div>
              </div>
              <div class="min-w-0 flex-1 text-xs leading-relaxed text-muted">
                <p class="font-medium text-foreground">
                  {{ settings.pdf.pageSize }} · {{ settings.pdf.orientation === 'landscape' ? '横向' : '纵向' }}
                </p>
                <p class="mt-1">
                  页边距：上 {{ settings.pdf.marginTop }} mm · 右 {{ settings.pdf.marginRight }} mm · 下
                  {{ settings.pdf.marginBottom }} mm · 左 {{ settings.pdf.marginLeft }} mm
                </p>
                <p class="mt-1">
                  导出时会调用系统打印对话框，在目标打印机中选择「另存为 PDF / Microsoft Print to PDF」即可保存为 PDF 文件。
                </p>
              </div>
            </div>

            <label class="toggle-row">
              <span>
                <span class="block text-sm">打印背景色</span>
                <span class="block text-xs text-muted">保留代码块、表格表头的底色；关闭后以纯白背景和黑色文字输出</span>
              </span>
              <ToggleSwitch v-model="settings.pdf.printBackground" />
            </label>

            <div class="flex justify-end">
              <button type="button" class="btn-base btn-primary" @click="printFromSettings">
                导出为 PDF / 打印…
              </button>
            </div>
          </section>

          <!-- AI 配置 -->
          <section v-else-if="settingsTab === 'ai'">
            <AiConfigPanel />
          </section>

          <!-- 云同步 -->
          <section v-else-if="settingsTab === 'sync'" class="flex flex-col gap-4">
            <p class="rounded-md border border-border bg-panel px-3 py-2 text-[11px] leading-relaxed text-muted">
              云同步默认关闭。开启后可将本地目录中的 Markdown、图片与 .xmind 思维导图同步到 WebDAV（坚果云、Nextcloud、OwnCloud 等）、夸克网盘或百度网盘，并在多台设备间共享文档。凭据与网盘目录仅保存在本机设置中。
            </p>
            <label class="toggle-row">
              <span>
                <span class="block text-sm">开启云同步</span>
                <span class="block text-xs text-muted">默认关闭；开启后可配置同步方式并手动或自动双向同步</span>
              </span>
              <ToggleSwitch v-model="settings.sync.enabled" />
            </label>

            <template v-if="settings.sync.enabled">
              <div>
                <div class="field-label">同步方式</div>
                <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    class="rounded-xl border px-3 py-2.5 text-left transition-colors"
                    :class="
                      settings.sync.provider === 'webdav'
                        ? 'border-primary bg-[var(--primary-soft)]'
                        : 'border-border bg-background hover:border-muted'
                    "
                    :aria-pressed="settings.sync.provider === 'webdav'"
                    @click="settings.sync.provider = 'webdav'"
                  >
                    <span
                      class="flex items-center gap-1.5 text-sm font-medium"
                      :class="settings.sync.provider === 'webdav' ? 'text-primary' : 'text-foreground'"
                    >
                      <AppIcon name="cloud" :size="15" />
                      <span>WebDAV</span>
                    </span>
                    <span class="mt-1 block text-[11px] leading-relaxed text-muted">
                      坚果云、Nextcloud、OwnCloud 等
                    </span>
                  </button>
                  <button
                    type="button"
                    class="rounded-xl border px-3 py-2.5 text-left transition-colors"
                    :class="
                      settings.sync.provider === 'quark'
                        ? 'border-primary bg-[var(--primary-soft)]'
                        : 'border-border bg-background hover:border-muted'
                    "
                    :aria-pressed="settings.sync.provider === 'quark'"
                    @click="settings.sync.provider = 'quark'"
                  >
                    <span
                      class="flex items-center gap-1.5 text-sm font-medium"
                      :class="settings.sync.provider === 'quark' ? 'text-primary' : 'text-foreground'"
                    >
                      <AppIcon name="cloud" :size="15" />
                      <span>夸克网盘</span>
                    </span>
                    <span class="mt-1 block text-[11px] leading-relaxed text-muted">
                      通过夸克网盘官方的本地同步目录双向同步
                    </span>
                  </button>
                  <button
                    type="button"
                    class="rounded-xl border px-3 py-2.5 text-left transition-colors"
                    :class="
                      settings.sync.provider === 'baidu'
                        ? 'border-primary bg-[var(--primary-soft)]'
                        : 'border-border bg-background hover:border-muted'
                    "
                    :aria-pressed="settings.sync.provider === 'baidu'"
                    @click="settings.sync.provider = 'baidu'"
                  >
                    <span
                      class="flex items-center gap-1.5 text-sm font-medium"
                      :class="settings.sync.provider === 'baidu' ? 'text-primary' : 'text-foreground'"
                    >
                      <AppIcon name="cloud" :size="15" />
                      <span>百度网盘</span>
                    </span>
                    <span class="mt-1 block text-[11px] leading-relaxed text-muted">
                      通过百度网盘官方的本地同步目录双向同步
                    </span>
                  </button>
                </div>
              </div>

              <template v-if="settings.sync.provider === 'webdav'">
                <div>
                  <label class="field-label" for="sync-url">WebDAV 地址</label>
                  <input
                    id="sync-url"
                    v-model.trim="settings.sync.remoteUrl"
                    class="input-base mt-1"
                    placeholder="https://dav.jianguoyun.com/dav/"
                    spellcheck="false"
                  />
                </div>
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label class="field-label" for="sync-user">用户名</label>
                    <input
                      id="sync-user"
                      v-model.trim="settings.sync.username"
                      class="input-base mt-1"
                      placeholder="账号或邮箱"
                      spellcheck="false"
                    />
                  </div>
                  <div>
                    <label class="field-label" for="sync-pass">密码 / 应用密码</label>
                    <input
                      id="sync-pass"
                      v-model="settings.sync.password"
                      type="password"
                      class="input-base mt-1"
                      placeholder="推荐使用应用密码"
                      spellcheck="false"
                    />
                  </div>
                </div>
                <div>
                  <label class="field-label" for="sync-remote-dir">远程目录</label>
                  <input
                    id="sync-remote-dir"
                    v-model.trim="settings.sync.remoteDir"
                    class="input-base mt-1"
                    placeholder="openTypora"
                    spellcheck="false"
                  />
                </div>
              </template>

              <template v-else>
                <p class="rounded-md border border-border bg-panel px-3 py-2 text-[11px] leading-relaxed text-muted">
                  {{ settings.sync.provider === 'quark' ? '夸克网盘' : '百度网盘' }}未提供通用的第三方接口，本应用通过与官方桌面客户端的「本地同步目录」双向同步：请先安装并登录官方客户端，开启文件夹同步，然后选择对应的本地同步目录，客户端会自动把改动上传到网盘。
                </p>
                <div>
                  <label class="field-label" for="sync-cloud-dir">
                    {{ settings.sync.provider === 'quark' ? '夸克网盘' : '百度网盘' }}本地同步目录
                  </label>
                  <div class="mt-1 flex gap-2">
                    <input
                      id="sync-cloud-dir"
                      v-model="settings.sync.cloudDir"
                      class="input-base flex-1"
                      placeholder="选择官方客户端的本地同步目录"
                      spellcheck="false"
                    />
                    <button type="button" class="btn-base shrink-0" @click="chooseCloudFolder">
                      选择…
                    </button>
                  </div>
                </div>
                <div>
                  <label class="field-label" for="sync-remote-dir">网盘同步子目录</label>
                  <input
                    id="sync-remote-dir"
                    v-model.trim="settings.sync.remoteDir"
                    class="input-base mt-1"
                    placeholder="openTypora"
                    spellcheck="false"
                  />
                  <p class="mt-1 text-[11px] text-muted">
                    会在网盘同步目录中创建此子目录用于存放同步文档，默认 openTypora。
                  </p>
                </div>
              </template>

              <div>
                <label class="field-label" for="sync-local-dir">本地同步目录</label>
                <div class="mt-1 flex gap-2">
                  <input
                    id="sync-local-dir"
                    v-model="settings.sync.localDir"
                    class="input-base flex-1"
                    placeholder="选择本地文件夹"
                    spellcheck="false"
                  />
                  <button type="button" class="btn-base shrink-0" @click="chooseSyncFolder">
                    选择…
                  </button>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  class="btn-base"
                  :disabled="testing || syncing"
                  @click="testConnection()"
                >
                  {{ testing ? '测试中…' : '测试连接' }}
                </button>
                <button
                  type="button"
                  class="btn-base btn-primary"
                  :disabled="syncing || testing"
                  @click="runSync()"
                >
                  {{ syncing ? '同步中…' : '立即同步' }}
                </button>
                <span v-if="testOk" class="text-xs text-green-600 dark:text-green-400">
                  {{ testOk }}
                </span>
                <span v-if="testError" class="text-xs text-red-600 dark:text-red-400">
                  {{ testError }}
                </span>
              </div>

              <div
                v-if="syncError || syncSummary"
                class="rounded-md border border-border bg-panel px-3 py-2 text-xs"
              >
                <p v-if="syncError" class="text-red-600 dark:text-red-400">
                  同步失败：{{ syncError }}
                </p>
                <template v-if="syncSummary">
                  <p class="font-medium">{{ syncSummary.syncedAt }} · {{ syncSummary.message }}</p>
                  <ul v-if="syncSummary.conflictFiles.length" class="mt-1 list-disc pl-4 text-muted">
                    <li v-for="file in syncSummary.conflictFiles" :key="file">
                      冲突副本已保存：{{ file }}
                    </li>
                  </ul>
                  <ul
                    v-if="syncSummary.errors.length"
                    class="mt-1 list-disc pl-4 text-red-600 dark:text-red-400"
                  >
                    <li v-for="(err, index) in syncSummary.errors.slice(0, 5)" :key="index">
                      {{ err }}
                    </li>
                  </ul>
                </template>
              </div>

              <div class="flex flex-col gap-2">
                <label class="toggle-row">
                  <span>
                    <span class="block text-sm">自动同步</span>
                    <span class="block text-xs text-muted">在后台按固定间隔自动执行双向同步</span>
                  </span>
                  <ToggleSwitch v-model="settings.sync.autoSync" />
                </label>
                <div v-if="settings.sync.autoSync" class="flex items-center gap-2 text-xs text-muted">
                  同步间隔
                  <input
                    v-model.number="settings.sync.syncInterval"
                    type="number"
                    min="1"
                    max="1440"
                    class="input-base w-20"
                  />
                  分钟
                </div>
                <label class="toggle-row">
                  <span>
                    <span class="block text-sm">同步删除操作</span>
                    <span class="block text-xs text-muted">
                      开启后，一侧删除的文件会从另一侧移除；默认关闭，仅把文件重新同步回来，避免误删
                    </span>
                  </span>
                  <ToggleSwitch v-model="settings.sync.propagateDeletes" />
                </label>
              </div>
            </template>

            <div
              v-else
              class="rounded-md border border-dashed border-border px-3 py-3 text-center text-xs text-muted"
            >
              云同步已关闭。开启后可以选择 WebDAV、夸克网盘或百度网盘进行同步。
            </div>
          </section>

          <!-- 更新与关于 -->
          <section v-else class="flex flex-col gap-4">
            <div class="flex items-center gap-3">
              <div
                class="flex size-11 items-center justify-center rounded-xl text-lg font-bold text-white"
                style="background: var(--primary)"
              >
                T
              </div>
              <div>
                <div class="text-base font-semibold">openTypora</div>
                <div class="text-xs text-muted">版本 v{{ APP_VERSION }} · Typora 风格 Markdown 编辑器</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button type="button" class="btn-base" @click="openExternalUrl(PROJECT_URL)">
                项目主页
              </button>
              <button type="button" class="btn-base" @click="openExternalUrl(GITHUB_URL)">
                GitHub 仓库
              </button>
              <button type="button" class="btn-base" @click="openExternalUrl(ISSUES_URL)">
                问题反馈
              </button>
            </div>

            <div class="setting-block">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="text-sm">软件更新</div>
                  <div v-if="updateChecking" class="text-xs text-muted">正在检查最新版本…</div>
                  <div v-else-if="updateError" class="text-xs text-red-600 dark:text-red-400">
                    {{ updateError }}
                  </div>
                  <div v-else-if="updateInfo" class="text-xs text-muted">
                    <template v-if="updateInfo.hasUpdate">
                      发现新版本 <span class="font-medium">v{{ updateInfo.latest }}</span>
                    </template>
                    <template v-else>当前版本 v{{ APP_VERSION }} 已是最新</template>
                  </div>
                  <div v-else class="text-xs text-muted">
                    从 GitHub Releases 获取最新版本与更新说明
                  </div>
                </div>
                <div class="flex shrink-0 gap-2">
                  <button
                    type="button"
                    class="btn-base"
                    :disabled="updateChecking"
                    @click="checkForUpdate({ showDialog: false })"
                  >
                    {{ updateChecking ? '检查中…' : '检查更新' }}
                  </button>
                  <button
                    v-if="updateInfo?.hasUpdate"
                    type="button"
                    class="btn-base btn-primary"
                    @click="openUpdateDialog"
                  >
                    查看新版本
                  </button>
                </div>
              </div>
              <div v-if="updateInfo?.hasUpdate" class="mt-2 text-xs text-muted">
                <button
                  type="button"
                  class="underline"
                  style="color: var(--primary)"
                  @click="openExternalUrl(updateInfo.url)"
                >
                  前往 GitHub 下载页
                </button>
              </div>
              <label class="toggle-row mt-3">
                <span>
                  <span class="block text-sm">启动时自动检查更新</span>
                  <span class="block text-xs text-muted">每天最多检查一次，有新版本时自动提示</span>
                </span>
                <ToggleSwitch v-model="settings.autoCheckUpdate" />
              </label>
            </div>

            <div class="setting-block">
              <div class="mb-2 text-sm font-medium">快捷键</div>
              <div class="grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs text-muted sm:grid-cols-2">
                <div
                  v-for="item in shortcuts"
                  :key="item.keys"
                  class="flex items-center justify-between gap-2"
                >
                  <span>{{ item.label }}</span>
                  <kbd class="shortcut-key">{{ item.keys }}</kbd>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-content {
  max-height: 76vh;
}
.nav-item-active {
  background: var(--primary-soft) !important;
  color: var(--primary) !important;
  font-weight: 600;
}
@media (max-width: 767px) {
  .modal-panel nav {
    scrollbar-width: none;
  }
  .modal-panel nav::-webkit-scrollbar {
    display: none;
  }
  .settings-content {
    max-height: calc(100vh - 150px);
    max-height: calc(100dvh - 150px);
  }
  .seg-btn {
    padding-top: 0.5rem;
    padding-bottom: 0.5rem;
  }
}
.field-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--foreground);
}
.segmented {
  display: flex;
  gap: 0.2rem;
  border-radius: 0.7rem;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 0.2rem;
}
.seg-btn {
  flex: 1 1 0;
  border-radius: 0.5rem;
  padding: 0.4rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s, box-shadow 0.15s;
}
.seg-btn:hover {
  color: var(--foreground);
}
.seg-btn-active {
  background: var(--background);
  color: var(--foreground);
  box-shadow: 0 1px 3px var(--shadow-color);
}
.theme-card {
  border-radius: 0.75rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 0.45rem;
  transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s;
}
.theme-card:hover {
  border-color: var(--primary);
  transform: translateY(-1px);
  box-shadow: 0 6px 18px var(--shadow-color);
}
.theme-card-active {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary), 0 4px 14px var(--primary-ring);
}
.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  border-radius: 0.75rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 0.7rem 0.85rem;
  transition: border-color 0.15s, background-color 0.15s;
}
.toggle-row:hover {
  border-color: var(--muted);
}
.setting-block {
  border-radius: 0.75rem;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 0.85rem;
}
.shortcut-key {
  border-radius: 0.35rem;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 0.1rem 0.4rem;
  font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace;
  font-size: 0.6875rem;
  color: var(--foreground);
}
.pdf-option-card {
  border-radius: 0.65rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 0.55rem 0.65rem;
  text-align: left;
  transition: border-color 0.15s, box-shadow 0.15s, background-color 0.15s;
}
.pdf-option-card:hover {
  border-color: var(--primary);
}
.pdf-option-card-active {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
  background: var(--panel);
}
.pdf-page-preview {
  position: relative;
  width: 150px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: #ffffff;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
}
.pdf-preview-line {
  height: 3px;
  border-radius: 1px;
  background: #94a3b8;
  opacity: 0.75;
}
</style>