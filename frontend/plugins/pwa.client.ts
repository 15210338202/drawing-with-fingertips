export default defineNuxtPlugin(() => {
  if (!('serviceWorker' in navigator)) return
  if (import.meta.dev) return

  const register = () => {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      // 有更新时静默激活，下一次进入页面即可用上新版本。
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            worker.postMessage({ type: 'SKIP_WAITING' })
          }
        })
      })
    }).catch(() => {
      // 不支持或被浏览器策略禁用时，应用继续以在线模式运行。
    })
  }

  // 水合可能发生在 load 之后，不能只依赖 load 事件。
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
})
