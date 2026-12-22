<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'

const props = defineProps(nodeViewProps)
const tick = ref(0)

interface HeadingItem {
  level: number
  text: string
  pos: number
}

const headings = computed<HeadingItem[]>(() => {
  void tick.value
  const items: HeadingItem[] = []
  props.editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      items.push({
        level: Number(node.attrs.level) || 1,
        text: node.textContent.trim() || '(无标题)',
        pos,
      })
    }
  })
  return items
})

function refresh() {
  tick.value++
}

function jumpTo(item: HeadingItem) {
  const dom = props.editor.view.nodeDOM(item.pos) as HTMLElement | null
  if (dom && typeof dom.scrollIntoView === 'function') {
    dom.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

onMounted(() => {
  props.editor.on('update', refresh)
})
onBeforeUnmount(() => {
  props.editor.off('update', refresh)
})
</script>

<template>
  <NodeViewWrapper class="toc-node" contenteditable="false">
    <div class="toc-title">目录</div>
    <div v-if="headings.length === 0" class="toc-empty">文档中暂无标题</div>
    <div v-else class="toc-list">
      <button
        v-for="(item, index) in headings"
        :key="index"
        type="button"
        class="toc-item"
        :class="`toc-level-${Math.min(item.level, 6)}`"
        :style="{ paddingLeft: (item.level - 1) * 14 + 'px' }"
        @mousedown.prevent.stop
        @click.stop.prevent="jumpTo(item)"
      >
        {{ item.text }}
      </button>
    </div>
  </NodeViewWrapper>
</template>
