<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewContent, NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { languageLabel } from '../utils/codeLanguages'

const props = defineProps(nodeViewProps)
const language = computed(() => String(props.node.attrs.language ?? ''))
const label = computed(() => languageLabel(language.value))
</script>

<template>
  <NodeViewWrapper class="code-block-node" :data-language="label">
    <div class="code-block-head" contenteditable="false">
      <span class="code-block-lang">
        <span class="code-block-lang-dot"></span>
        {{ label }}
      </span>
    </div>
    <pre class="code-block-pre"><NodeViewContent as="code" class="code-block-content" /></pre>
  </NodeViewWrapper>
</template>

<style scoped>
.code-block-node {
  position: relative;
  margin: 1.1em 0;
  border: 1px solid var(--border);
  border-radius: 0.75rem;
  background: var(--panel);
  overflow: hidden;
}
.code-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.35rem 0.75rem;
  border-bottom: 1px solid var(--border);
  background: var(--background);
  user-select: none;
}
.code-block-lang {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--muted);
}
.code-block-lang-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--primary);
  opacity: 0.75;
}
.code-block-pre {
  margin: 0;
  border: none;
  border-radius: 0;
  background: transparent;
  padding: 0.8rem 1.1em;
  overflow-x: auto;
  line-height: 1.6;
  box-shadow: none;
}
.code-block-content {
  display: block;
  outline: none;
  min-height: 1.4em;
  white-space: pre;
  font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace;
  font-size: 0.86em;
  color: var(--foreground);
}
</style>
