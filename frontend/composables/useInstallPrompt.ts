import { ref } from 'vue'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const deferredPrompt = ref<InstallPromptEvent | null>(null)
const canInstall = ref(false)
const installed = ref(false)
let listenersBound = false

function ensureInstallListeners() {
  if (listenersBound || typeof window === 'undefined') return
  listenersBound = true

  if (window.matchMedia?.('(display-mode: standalone)').matches) {
    installed.value = true
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt.value = event as InstallPromptEvent
    canInstall.value = !installed.value
  })

  window.addEventListener('appinstalled', () => {
    installed.value = true
    canInstall.value = false
    deferredPrompt.value = null
  })
}

export function useInstallPrompt() {
  onMounted(ensureInstallListeners)

  async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const prompt = deferredPrompt.value
    if (!prompt) return 'unavailable'

    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
      deferredPrompt.value = null
      canInstall.value = false
      return choice.outcome
    }
    catch {
      return 'unavailable'
    }
  }

  return { canInstall, installed, promptInstall }
}
