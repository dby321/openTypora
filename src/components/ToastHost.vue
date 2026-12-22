<script setup lang="ts">
import { toasts } from '../composables/useToast'
</script>

<template>
  <div data-print="hide" class="pointer-events-none fixed bottom-10 right-4 z-[100] flex flex-col items-end gap-2">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="toast-item"
      :class="'toast-' + toast.kind"
    >
      {{ toast.message }}
    </div>
  </div>
</template>

<style scoped>
.toast-item {
  max-width: 420px;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  border-left-width: 3px;
  background: var(--background);
  padding: 0.5rem 0.875rem;
  font-size: 0.8125rem;
  color: var(--foreground);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
}
.toast-success {
  border-left-color: #16a34a;
}
.toast-error {
  border-left-color: #dc2626;
}
.toast-info {
  border-left-color: var(--primary);
}
</style>