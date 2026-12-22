<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    disabled?: boolean
  }>(),
  { disabled: false },
)

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
}>()

function toggle() {
  if (props.disabled) return
  emit('update:modelValue', !props.modelValue)
}
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="toggle-switch"
    :class="{ 'toggle-switch-on': modelValue }"
    @click="toggle"
  >
    <span class="toggle-thumb"></span>
  </button>
</template>

<style scoped>
.toggle-switch {
  position: relative;
  display: inline-flex;
  width: 2.15rem;
  height: 1.25rem;
  flex-shrink: 0;
  align-items: center;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 2px;
  transition: background-color 0.18s ease, border-color 0.18s ease;
  cursor: pointer;
}
.toggle-switch:hover {
  border-color: var(--muted);
}
.toggle-switch-on {
  background: var(--primary);
  border-color: var(--primary);
}
.toggle-switch:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.toggle-thumb {
  width: 0.875rem;
  height: 0.875rem;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transform: translateX(0);
  transition: transform 0.18s cubic-bezier(0.4, 0, 0.2, 1);
}
.toggle-switch-on .toggle-thumb {
  transform: translateX(0.875rem);
}
</style>
