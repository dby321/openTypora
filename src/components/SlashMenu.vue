<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { Editor } from '@tiptap/core'
import { editorRef, sourceMode } from '../composables/useEditor'
import { settings } from '../composables/useSettings'
import { showToast } from '../composables/useToast'
import {
  SLASH_GROUP_LABELS,
  filterSlashCommands,
  type SlashCommand,
} from '../composables/useSlashCommands'
import AppIcon from './AppIcon.vue'

const slashMenuState = reactive({
  open: false,
  query: '',
  from: 0,
  to: 0,
  left: 0,
  top: 0,
  selected: 0,
})

const menuRef = ref<HTMLElement | null>(null)
let dismissedSlashFrom = -1
let lastQuery = ''
let boundEditor: Editor | null = null

const filtered = computed(() => filterSlashCommands(slashMenuState.query))

const grouped = computed(() => {
  const map = new Map<
    string,
    { id: string; label: string; items: Array<{ index: number; command: SlashCommand }> }
  >()
  filtered.value.forEach((command, index) => {
    let group = map.get(command.group)
    if (!group) {
      group = {
        id: command.group,
        label: SLASH_GROUP_LABELS[command.group],
        items: [],
      }
      map.set(command.group, group)
    }
    group.items.push({ index, command })
  })
  return Array.from(map.values())
})

function closeMenu() {
  if (!slashMenuState.open) return
  slashMenuState.open = false
  slashMenuState.query = ''
  slashMenuState.selected = 0
  lastQuery = ''
}

function computePosition(from: number) {
  const editor = editorRef.value
  if (!editor) return
  try {
    const coords = editor.view.coordsAtPos(from)
    const width = 310
    const estimatedHeight = 380
    let left = coords.left
    if (left + width > window.innerWidth - 12) left = window.innerWidth - width - 12
    left = Math.max(12, left)
    let top = coords.bottom + 8
    if (top + estimatedHeight > window.innerHeight - 12 && coords.top > estimatedHeight + 24) {
      top = Math.max(12, coords.top - estimatedHeight - 8)
    }
    slashMenuState.left = left
    slashMenuState.top = top
  } catch {
    // Editor may be laying out; keep the previous position.
  }
}

function parseSlashTrigger(text: string): { query: string; slashOffset: number } | null {
  if (!text) return null
  const slashIndex = text.lastIndexOf('/')
  if (slashIndex === -1) return null
  const before = slashIndex > 0 ? text[slashIndex - 1] : ''
  // Ignore URL schemes ("http:/"), duplicated slashes and escaped slashes.
  if (before === ':' || before === '/' || before === '\\') return null
  const query = text.slice(slashIndex + 1)
  if (query.includes('\n')) return null
  return { query, slashOffset: slashIndex }
}

function detect() {
  if (sourceMode.value || settings.readOnly) {
    dismissedSlashFrom = -1
    closeMenu()
    return
  }
  const editor = editorRef.value
  if (!editor) {
    closeMenu()
    return
  }
  const { selection } = editor.state
  if (!selection.empty) {
    dismissedSlashFrom = -1
    closeMenu()
    return
  }
  const $from = selection.$from
  const parent = $from.parent
  if (!parent.isTextblock || parent.type.name === 'codeBlock') {
    dismissedSlashFrom = -1
    closeMenu()
    return
  }
  const text = parent.textBetween(0, $from.parentOffset, undefined, ' ')
  const trigger = parseSlashTrigger(text)
  if (!trigger) {
    dismissedSlashFrom = -1
    closeMenu()
    return
  }
  const query = trigger.query
  const slashOffset = trigger.slashOffset
  const slashFrom = $from.start() + slashOffset
  const slashTo = $from.start() + $from.parentOffset
  if (dismissedSlashFrom === slashFrom) {
    closeMenu()
    return
  }
  slashMenuState.open = true
  slashMenuState.query = query
  slashMenuState.from = slashFrom
  slashMenuState.to = slashTo
  if (query !== lastQuery) {
    slashMenuState.selected = 0
    lastQuery = query
  }
  if (slashMenuState.selected >= filtered.value.length) {
    slashMenuState.selected = Math.max(0, filtered.value.length - 1)
  }
  computePosition(slashFrom)
}

function dismiss() {
  dismissedSlashFrom = slashMenuState.from
  closeMenu()
}

function moveSelection(delta: number) {
  const list = filtered.value
  if (list.length === 0) return
  slashMenuState.selected = (slashMenuState.selected + delta + list.length) % list.length
}

function applyCommand(command: SlashCommand) {
  const editor = editorRef.value
  if (!editor) return
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    closeMenu()
    return
  }
  const range = { from: slashMenuState.from, to: slashMenuState.to }
  closeMenu()
  command.apply(editor, range)
}

function executeSelected() {
  const command = filtered.value[slashMenuState.selected]
  if (!command) return
  applyCommand(command)
}

function onWindowKeydown(event: KeyboardEvent) {
  if (!slashMenuState.open || event.isComposing || event.keyCode === 229) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    event.stopImmediatePropagation()
    dismiss()
    return
  }
  const list = filtered.value
  if (list.length === 0) {
    if (event.key === 'Enter' || event.key === 'Tab') {
      dismissedSlashFrom = slashMenuState.from
      closeMenu()
      return
    }
    return
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    event.stopPropagation()
    event.stopImmediatePropagation()
    moveSelection(event.key === 'ArrowDown' ? 1 : -1)
    return
  }
  if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
    event.preventDefault()
    event.stopPropagation()
    event.stopImmediatePropagation()
    executeSelected()
  }
}

function onDocumentMouseDown(event: MouseEvent) {
  if (!slashMenuState.open) return
  const target = event.target as Node | null
  if (target && menuRef.value?.contains(target)) return
  dismissedSlashFrom = slashMenuState.from
  closeMenu()
}

function onDocumentContextMenu() {
  if (slashMenuState.open) {
    dismissedSlashFrom = slashMenuState.from
    closeMenu()
  }
}

function onScroll() {
  if (slashMenuState.open && slashMenuState.from >= 0) {
    computePosition(slashMenuState.from)
  }
}

function onResize() {
  if (slashMenuState.open) closeMenu()
}

function bindEditor() {
  if (boundEditor) {
    boundEditor.off('update', detect)
    boundEditor.off('selectionUpdate', detect)
    boundEditor = null
  }
  const editor = editorRef.value
  if (!editor) return
  boundEditor = editor
  editor.on('update', detect)
  editor.on('selectionUpdate', detect)
}

watch(() => editorRef.value, bindEditor)
watch(
  () => slashMenuState.selected,
  () => {
    nextTick(() => {
      menuRef.value?.querySelector('.slash-menu-item-active')?.scrollIntoView({ block: 'nearest' })
    })
  },
)
watch(filtered, (list) => {
  if (slashMenuState.selected >= list.length) {
    slashMenuState.selected = Math.max(0, list.length - 1)
  }
})

onMounted(() => {
  bindEditor()
  document.addEventListener('mousedown', onDocumentMouseDown, true)
  document.addEventListener('contextmenu', onDocumentContextMenu, true)
  window.addEventListener('keydown', onWindowKeydown, true)
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  if (boundEditor) {
    boundEditor.off('update', detect)
    boundEditor.off('selectionUpdate', detect)
    boundEditor = null
  }
  closeMenu()
  document.removeEventListener('mousedown', onDocumentMouseDown, true)
  document.removeEventListener('contextmenu', onDocumentContextMenu, true)
  window.removeEventListener('keydown', onWindowKeydown, true)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="slashMenuState.open"
      ref="menuRef"
      class="slash-menu"
      :style="{ left: slashMenuState.left + 'px', top: slashMenuState.top + 'px' }"
      @mousedown.prevent.stop
      @contextmenu.prevent.stop
    >
      <div class="slash-menu-head">
        <span class="slash-menu-head-title">插入内容</span>
        <span class="slash-menu-query">/{{ slashMenuState.query }}</span>
      </div>
      <div v-if="filtered.length === 0" class="slash-menu-empty">没有找到匹配的命令</div>
      <div v-else class="slash-menu-list">
        <template v-for="group in grouped" :key="group.id">
          <div class="slash-menu-group">{{ group.label }}</div>
          <button
            v-for="item in group.items"
            :key="item.command.id"
            type="button"
            class="slash-menu-item"
            :class="{ 'slash-menu-item-active': slashMenuState.selected === item.index }"
            @mouseenter="slashMenuState.selected = item.index"
            @mousedown.prevent
            @click="applyCommand(item.command)"
          >
            <span class="slash-menu-icon">
              <AppIcon :name="item.command.icon" :size="15" />
            </span>
            <span class="slash-menu-text">
              <span class="slash-menu-title">{{ item.command.title }}</span>
              <span v-if="item.command.subtitle" class="slash-menu-subtitle">
                {{ item.command.subtitle }}
              </span>
            </span>
          </button>
        </template>
      </div>
      <div class="slash-menu-foot">
        <span>↑↓ 选择</span>
        <span>Enter 确认</span>
        <span>Esc 关闭</span>
      </div>
    </div>
  </Teleport>
</template>
