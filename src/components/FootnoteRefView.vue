<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'

const props = defineProps(nodeViewProps)
const tick = ref(0)
const label = computed(() => String(props.node.attrs.label ?? ''))
const index = ref(0)
const defPos = ref<number | null>(null)
const title = ref('')

function refresh() {
  tick.value++
  let count = 0
  let foundIndex = 0
  let foundPos: number | null = null
  let foundText = ''
  const seen = new Set<string>()
  props.editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'footnoteReference') {
      const refLabel = String(node.attrs.label ?? '')
      if (!seen.has(refLabel)) {
        seen.add(refLabel)
        count++
      }
      if (refLabel === label.value) foundIndex = seen.has(refLabel) ? [...seen].indexOf(refLabel) + 1 : count
    } else if (node.type.name === 'footnoteDefinition' && node.attrs.label === label.value) {
      foundPos = pos
      foundText = node.textContent
    }
  })
  index.value = foundIndex
  defPos.value = foundPos
  title.value = foundText || `脚注 ${label.value}`
}

function jump() {
  const pos = defPos.value
  if (pos === null) return
  const dom = props.editor.view.nodeDOM(pos) as HTMLElement | null
  if (dom && typeof dom.scrollIntoView === 'function') {
    dom.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
}

onMounted(() => {
  refresh()
  props.editor.on('update', refresh)
})
onBeforeUnmount(() => {
  props.editor.off('update', refresh)
})
</script>

<template>
  <NodeViewWrapper
    as="sup"
    class="footnote-ref-node"
    :title="title"
    contenteditable="false"
    @mousedown.prevent.stop
    @click.stop.prevent="jump"
  >
    [{{ index || label }}]
  </NodeViewWrapper>
</template>
