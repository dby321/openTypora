<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { editorRef, sourceMode } from '../composables/useEditor'
import { settings } from '../composables/useSettings'
import AppIcon from './AppIcon.vue'

const tick = ref(0)
let bound: ((...args: unknown[]) => void) | null = null

onMounted(() => {
  bound = () => {
    tick.value++
  }
  editorRef.value?.on('transaction', bound)
})
onUnmounted(() => {
  if (bound) editorRef.value?.off('transaction', bound)
})

const visible = computed(() => {
  void tick.value
  if (sourceMode.value || settings.readOnly) return false
  return editorRef.value?.isActive('table') ?? false
})

function run(action: (editor: NonNullable<typeof editorRef.value>) => void) {
  const editor = editorRef.value
  if (!editor) return
  action(editor)
  tick.value++
}

const actions: Array<{ title: string; icon: string; run: (e: NonNullable<typeof editorRef.value>) => void }> = [
  { title: '上方插入行', icon: 'arrow-up', run: (e) => e.chain().focus().addRowBefore().run() },
  { title: '下方插入行', icon: 'arrow-down', run: (e) => e.chain().focus().addRowAfter().run() },
  { title: '删除当前行', icon: 'minus', run: (e) => e.chain().focus().deleteRow().run() },
  { title: '左侧插入列', icon: 'chevron-left', run: (e) => e.chain().focus().addColumnBefore().run() },
  { title: '右侧插入列', icon: 'chevron-right', run: (e) => e.chain().focus().addColumnAfter().run() },
  { title: '删除当前列', icon: 'x', run: (e) => e.chain().focus().deleteColumn().run() },
]
</script>

<template>
  <div v-if="visible" class="table-controls" data-print="hide">
    <div class="table-controls-group">
      <button
        v-for="action in actions"
        :key="action.title"
        type="button"
        class="table-ctrl-btn"
        :title="action.title"
        @click="run(action.run)"
      >
        <AppIcon :name="action.icon" :size="14" />
      </button>
    </div>
    <span class="table-ctrl-sep"></span>
    <div class="table-controls-group">
      <button
        type="button"
        class="table-ctrl-btn"
        title="合并单元格"
        @click="run((e) => e.chain().focus().mergeCells().run())"
      >
        合并
      </button>
      <button
        type="button"
        class="table-ctrl-btn"
        title="拆分单元格"
        @click="run((e) => e.chain().focus().splitCell().run())"
      >
        拆分
      </button>
      <button
        type="button"
        class="table-ctrl-btn"
        title="切换表头行"
        @click="run((e) => e.chain().focus().toggleHeaderRow().run())"
      >
        表头
      </button>
      <button
        type="button"
        class="table-ctrl-btn table-ctrl-danger"
        title="删除表格"
        @click="run((e) => e.chain().focus().deleteTable().run())"
      >
        删除表格
      </button>
    </div>
  </div>
</template>
