import { ref } from 'vue'

/** Incremented whenever an embedded .xmind file may have changed on disk. */
export const xmindReloadTick = ref(0)

export function notifyXmindChanged() {
  xmindReloadTick.value++
}
