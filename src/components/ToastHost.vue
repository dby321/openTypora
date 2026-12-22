<script setup lang="ts">
import { toasts, type ToastItem } from '../composables/useToast'
import AppIcon from './AppIcon.vue'

function iconFor(kind: ToastItem['kind']): string {
  if (kind === 'success') return 'check-circle'
  if (kind === 'error') return 'alert'
  return 'info'
}
</script>

<template>
  <div data-print="hide" class="pointer-events-none fixed bottom-8 right-3 z-[100] flex flex-col items-end gap-2 md:bottom-10 md:right-4">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="toast-item"
      :class="'toast-' + toast.kind"
    >
      <span class="toast-icon">
        <AppIcon :name="iconFor(toast.kind)" :size="15" />
      </span>
      <span class="leading-snug">{{ toast.message }}</span>
    </div>
  </div>
</template>

<style scoped>
.toast-item {
  display: flex;
  max-width: min(440px, calc(100vw - 1.5rem));
  align-items: center;
  gap: 0.55rem;
  border-radius: 0.75rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 0.55rem 0.85rem 0.55rem 0.65rem;
  font-size: 0.8rem;
  color: var(--foreground);
  box-shadow: 0 16px 40px var(--shadow-color);
  animation: panel-in 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.toast-icon {
  display: flex;
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
}
.toast-success .toast-icon {
  background: rgba(22, 163, 74, 0.14);
  color: #16a34a;
}
.toast-error .toast-icon {
  background: rgba(220, 38, 38, 0.14);
  color: #dc2626;
}
.toast-info .toast-icon {
  background: var(--primary-soft);
  color: var(--primary);
}
</style>