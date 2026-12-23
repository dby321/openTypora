import { ref } from 'vue'

export const terminalOpen = ref(false)

export function openTerminal() {
  terminalOpen.value = true
}

export function closeTerminal() {
  terminalOpen.value = false
}
