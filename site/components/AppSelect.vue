<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SiteIcon from './SiteIcon.vue'

export interface AppSelectOption {
  value: string
  label: string
  description?: string
  group?: string
  badge?: string
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: AppSelectOption[]
    placeholder?: string
    searchable?: boolean
    ariaLabel?: string
    size?: 'sm' | 'md'
  }>(),
  {
    placeholder: '请选择',
    searchable: false,
    ariaLabel: '下拉选择',
    size: 'md',
  },
)
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)

const open = ref(false)
const query = ref('')
const activeIndex = ref(0)
const menuStyle = ref<Record<string, string>>({})
let menuIdSeq = 0
const menuId = 'app-select-menu-' + (++menuIdSeq) + '-' + Math.floor(Math.random() * 100000)

const selectedOption = computed(() => props.options.find((o) => o.value === props.modelValue))

const filteredOptions = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return props.options
  return props.options.filter((o) =>
    [o.label, o.description || '', o.group || '', o.badge || ''].join(' ').toLowerCase().includes(q),
  )
})

function computePosition() {
  const trigger = triggerRef.value
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  const menuWidth = Math.max(rect.width, 260)
  const estimatedHeight = Math.min(360, Math.max(160, filteredOptions.value.length * 44 + (props.searchable ? 60 : 16)))
  const spaceBelow = window.innerHeight - rect.bottom
  const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow
  const left = Math.min(Math.max(8, rect.left), window.innerWidth - menuWidth - 8)
  const top = openUp ? Math.max(8, rect.top - estimatedHeight - 6) : rect.bottom + 6
  menuStyle.value = {
    position: 'fixed',
    left: left + 'px',
    top: top + 'px',
    width: menuWidth + 'px',
    maxHeight: estimatedHeight + 'px',
    zIndex: '300',
  }
}

async function openMenu() {
  if (open.value) return
  open.value = true
  query.value = ''
  const selIdx = props.options.findIndex((o) => o.value === props.modelValue)
  activeIndex.value = selIdx >= 0 ? selIdx : 0
  await nextTick()
  computePosition()
  if (props.searchable) searchInputRef.value?.focus()
  scrollActiveIntoView()
}

function closeMenu(returnFocus = false) {
  if (!open.value) return
  open.value = false
  if (returnFocus) triggerRef.value?.focus()
}

function toggleMenu() {
  if (open.value) closeMenu()
  else void openMenu()
}

function selectOption(option: AppSelectOption) {
  emit('update:modelValue', option.value)
  closeMenu(true)
}

function scrollActiveIntoView() {
  nextTick(() => {
    menuRef.value?.querySelector('.as-option-active')?.scrollIntoView({ block: 'nearest' })
  })
}

function moveActive(delta: number) {
  const len = filteredOptions.value.length
  if (!len) return
  activeIndex.value = (activeIndex.value + delta + len) % len
  scrollActiveIntoView()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (!open.value) void openMenu()
    else moveActive(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (!open.value) void openMenu()
    else moveActive(-1)
  } else if (e.key === 'Home' && open.value) {
    e.preventDefault()
    activeIndex.value = 0
    scrollActiveIntoView()
  } else if (e.key === 'End' && open.value) {
    e.preventDefault()
    activeIndex.value = Math.max(0, filteredOptions.value.length - 1)
    scrollActiveIntoView()
  } else if (e.key === 'Enter' || (e.key === ' ' && document.activeElement === triggerRef.value)) {
    if (!open.value) {
      e.preventDefault()
      void openMenu()
    } else {
      e.preventDefault()
      const opt = filteredOptions.value[activeIndex.value]
      if (opt) selectOption(opt)
    }
  } else if (e.key === 'Escape' && open.value) {
    e.preventDefault()
    e.stopPropagation()
    closeMenu(true)
  } else if (e.key === 'Tab' && open.value) {
    closeMenu()
  }
}

function onDocumentPointerDown(e: Event) {
  if (!open.value) return
  const target = e.target as Node | null
  if (!target) return
  if (rootRef.value?.contains(target) || menuRef.value?.contains(target)) return
  closeMenu()
}

function onWindowChange() {
  if (open.value) computePosition()
}

watch(filteredOptions, (list) => {
  if (activeIndex.value >= list.length) activeIndex.value = Math.max(0, list.length - 1)
})

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  window.addEventListener('resize', onWindowChange)
  window.addEventListener('scroll', onWindowChange, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  window.removeEventListener('resize', onWindowChange)
  window.removeEventListener('scroll', onWindowChange, true)
})
</script>

<template>
  <div ref="rootRef" class="as-root" :class="{ 'as-open': open }" @keydown="onKeydown">
    <button
      ref="triggerRef"
      type="button"
      role="combobox"
      class="as-trigger"
      :class="{ 'as-sm': size === 'sm' }"
      :aria-label="ariaLabel"
      :aria-expanded="open"
      :aria-controls="menuId"
      :aria-activedescendant="open && filteredOptions[activeIndex] ? menuId + '-' + activeIndex : undefined"
      aria-haspopup="listbox"
      @click="toggleMenu"
    >
      <span class="as-trigger-label" :class="{ 'as-placeholder': !selectedOption }">
        {{ selectedOption ? selectedOption.label : placeholder }}
      </span>
      <span class="as-chevron"><SiteIcon name="chevron-down" :size="15" /></span>
    </button>

    <Teleport to="body">
      <div v-if="open" :id="menuId" ref="menuRef" class="as-menu" role="listbox" :aria-label="ariaLabel" :style="menuStyle" @keydown="onKeydown">
        <div v-if="searchable" class="as-search-row">
          <SiteIcon name="search" :size="14" />
          <input
            ref="searchInputRef"
            v-model="query"
            type="text"
            class="as-search-input"
            placeholder="搜索选项…"
            aria-label="搜索下拉选项"
            @keydown.stop="onKeydown"
          />
        </div>
        <div class="as-options-scroll">
          <div v-if="filteredOptions.length === 0" class="as-empty">无匹配选项</div>
          <button
            v-for="(opt, idx) in filteredOptions"
            :key="opt.value"
            :id="menuId + '-' + idx"
            type="button"
            role="option"
            class="as-option"
            :class="{ 'as-option-active': idx === activeIndex, 'as-option-selected': opt.value === modelValue }"
            :aria-selected="opt.value === modelValue"
            @mouseenter="activeIndex = idx"
            @click="selectOption(opt)"
          >
            <span class="as-opt-main">
              <span class="as-opt-label">{{ opt.label }}</span>
              <span v-if="opt.description" class="as-opt-desc">{{ opt.description }}</span>
            </span>
            <span v-if="opt.badge" class="as-badge">{{ opt.badge }}</span>
            <span v-if="opt.value === modelValue" class="as-check"><SiteIcon name="check" :size="14" /></span>
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.as-root { display: inline-block; min-width: 150px; }
.as-trigger {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; height: 40px; padding: 0 12px;
  border: 1px solid var(--border-strong); border-radius: 9px;
  background: var(--panel); color: var(--text); font-size: 13.5px; cursor: pointer;
  transition: border-color .15s, box-shadow .15s;
}
.as-sm { height: 32px; border-radius: 8px; font-size: 12.5px; padding: 0 10px; }
.as-root.as-open .as-trigger { border-color: var(--primary); box-shadow: 0 0 0 3px var(--primary-soft); }
.as-trigger-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.as-placeholder { color: var(--muted); }
.as-chevron { display: inline-flex; color: var(--muted); flex-shrink: 0; transition: transform .15s; }
.as-open .as-chevron { transform: rotate(180deg); color: var(--primary); }

.as-menu {
  display: flex; flex-direction: column; background: var(--panel); color: var(--text);
  border: 1px solid var(--border-strong); border-radius: 11px;
  box-shadow: 0 24px 60px -18px rgba(0, 0, 0, 0.65); overflow: hidden;
}
.as-search-row { display: flex; align-items: center; gap: 7px; padding: 8px 10px; border-bottom: 1px solid var(--border); color: var(--muted); flex-shrink: 0; }
.as-search-input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; color: var(--text); font-size: 13px; }
.as-options-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 5px; }
.as-empty { padding: 18px 12px; text-align: center; color: var(--muted); font-size: 13px; }
.as-option {
  display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
  padding: 7px 9px; border: none; border-radius: 7px; background: transparent; color: var(--text); cursor: pointer;
}
.as-option-active { background: var(--panel-2); }
.as-option-selected { color: var(--primary); }
.as-option-selected.as-option-active { background: var(--primary-soft); }
.as-opt-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.as-opt-label { font-size: 13px; font-weight: 500; }
.as-opt-desc { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.as-badge { font-size: 10.5px; padding: 1px 6px; border-radius: 999px; background: var(--panel-2); color: var(--muted); flex-shrink: 0; }
.as-check { color: var(--primary); flex-shrink: 0; display: inline-flex; }
</style>
