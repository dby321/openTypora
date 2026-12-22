import { ref } from 'vue'

export const mathDialogOpen = ref(false)
export const mathDialogMode = ref<'inline' | 'block'>('inline')
export const mathDialogLatex = ref('')

export function openMathDialog(mode: 'inline' | 'block' = 'inline', initial = '') {
  mathDialogMode.value = mode
  mathDialogLatex.value = initial
  mathDialogOpen.value = true
}

export function closeMathDialog() {
  mathDialogOpen.value = false
}
