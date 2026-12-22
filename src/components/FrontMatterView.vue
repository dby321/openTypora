<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { settings } from '../composables/useSettings'

const props = defineProps(nodeViewProps)
const value = computed(() => String(props.node.attrs.value ?? ''))

function onInput(event: Event) {
  if (settings.readOnly) return
  props.updateAttributes({ value: (event.target as HTMLTextAreaElement).value })
}
</script>

<template>
  <NodeViewWrapper class="front-matter-node" contenteditable="false">
    <div class="front-matter-header">
      <span>YAML Front Matter</span>
      <span class="front-matter-hint">元数据块</span>
    </div>
    <textarea
      class="front-matter-editor"
      :value="value"
      rows="3"
      spellcheck="false"
      :readonly="settings.readOnly"
      placeholder="title: 文档标题&#10;author: 作者"
      @input="onInput"
    ></textarea>
  </NodeViewWrapper>
</template>
