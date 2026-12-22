import { ref } from 'vue'

const query = '(max-width: 767px)'
const mql = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null

export const isMobile = ref(mql?.matches ?? false)

mql?.addEventListener('change', (event) => {
  isMobile.value = event.matches
})
