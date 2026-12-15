<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-[65] border-t border-line bg-surface/95 px-4 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-8px_24px_rgba(61,58,53,0.08)] backdrop-blur-md xl:hidden"
    aria-label="移动端快捷操作"
  >
    <div class="mx-auto grid max-w-md grid-cols-3 gap-1">
      <button
        type="button"
        class="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        @click="emit('openTools')"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        工具
      </button>
      <button
        type="button"
        class="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        @click="emit('openAssistant')"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 3a8 8 0 0 0-8 8v4a3 3 0 0 0 3 3h1v-6H5" />
          <path d="M12 3a8 8 0 0 1 8 8v4a3 3 0 0 1-3 3h-1v-6h3" />
          <path d="M9 18a4 4 0 0 0 6 0" />
        </svg>
        小绘
      </button>
      <button
        type="button"
        class="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        @click="emit('openArchive')"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="8.5" cy="9" r="1.5" />
          <path d="m21 15-5-5L5 20" />
        </svg>
        档案
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
const emit = defineEmits<{
  openTools: []
  openAssistant: []
  openArchive: []
}>()
</script>
