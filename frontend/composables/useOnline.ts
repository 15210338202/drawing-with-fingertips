import { ref } from 'vue'

export const online = ref(true)
let listenersBound = false
let probing = false

/**
 * 浏览器 navigator.onLine 在 DevTools 的 Offline 模拟、部分代理/VPN 断网场景下
 * 仍可能是 true。用同源 /api/health 做一次真实网络探测，避免离线横幅不出现。
 * /api/ 在 Service Worker 中不会被缓存，离线时会自然失败。
 */
async function probe() {
  if (typeof window === 'undefined' || probing) return
  if (!window.navigator.onLine) {
    online.value = false
    return
  }
  probing = true
  const controller = new AbortController()
  // 线上 /api/health 在慢网络下可能十几秒才返回，超时不能太短，否则在线会被误判为离线。
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const res = await fetch(`/api/health?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
    online.value = res.ok
  } catch {
    online.value = false
  } finally {
    clearTimeout(timer)
    probing = false
  }
}

function bindEvents() {
  if (listenersBound || typeof window === 'undefined') return
  listenersBound = true
  online.value = window.navigator.onLine
  void probe()

  window.addEventListener('online', () => {
    online.value = true
    void probe()
  })
  window.addEventListener('offline', () => {
    online.value = false
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void probe()
  })
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void probe()
  }, 8000)
}

/** 全局在线状态；SSR 默认 true，客户端挂载后读取 navigator.onLine 并做网络探测，避免 hydration mismatch */
export function useOnline() {
  onMounted(bindEvents)
  return online
}
