import { ref } from 'vue'

export const online = ref(true)
let listenersBound = false

function bindEvents() {
  if (listenersBound || typeof window === 'undefined') return
  listenersBound = true
  online.value = window.navigator.onLine
  window.addEventListener('online', () => {
    online.value = true
  })
  window.addEventListener('offline', () => {
    online.value = false
  })
}

/** 全局在线状态；SSR 默认 true，客户端挂载后读取 navigator.onLine，避免 hydration mismatch */
export function useOnline() {
  onMounted(bindEvents)
  return online
}
