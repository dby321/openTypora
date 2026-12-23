import { ref } from 'vue'

export type TutorialTab = 'markdown' | 'mermaid'

export const tutorialOpen = ref(false)
export const tutorialTab = ref<TutorialTab>('markdown')

export function openTutorial(tab: TutorialTab = 'markdown') {
  tutorialTab.value = tab
  tutorialOpen.value = true
}

export function closeTutorial() {
  tutorialOpen.value = false
}
