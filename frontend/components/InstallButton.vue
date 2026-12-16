<template>
  <button
    v-if="mounted && canInstall"
    type="button"
    class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/40"
    title="安装到本机，离线也能打开画室"
    aria-label="安装应用"
    @click="install"
  >
    <svg viewBox="0 0 24 24" class="h-4 w-4 text-sage" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
    <span class="hidden sm:inline">安装应用</span>
  </button>
</template>

<script setup lang="ts">
import { useUIStore } from '~/stores/ui'

const ui = useUIStore()
const { canInstall, promptInstall } = useInstallPrompt()
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})

async function install() {
  const outcome = await promptInstall()
  if (outcome === 'accepted') ui.showToast('已安装到本机，离线也能打开画室')
}
</script>
