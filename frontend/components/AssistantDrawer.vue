<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[85] bg-ink/25 backdrop-blur-[2px] xl:hidden"
        @click="emit('update:open', false)"
      />
    </Transition>
    <Transition name="slide-up">
      <div
        v-if="open"
        class="fixed inset-x-0 bottom-0 z-[90] flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[28px] border border-line bg-surface shadow-2xl xl:hidden"
        role="dialog"
        aria-modal="true"
        aria-label="小绘与风格"
      >
        <div class="relative flex shrink-0 items-center justify-between border-b border-line px-4 pb-2 pt-3">
          <span class="mx-auto h-1.5 w-12 rounded-full bg-line" />
          <button
            type="button"
            class="absolute right-4 grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="收起小绘"
            @click="emit('update:open', false)"
          >
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div class="min-h-0 flex-1 overflow-hidden p-2">
          <AssistantDock class="h-full min-h-0 border-0 shadow-none" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import AssistantDock from '~/components/studio/AssistantDock.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
</script>
