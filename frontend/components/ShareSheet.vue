<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[100] bg-ink/35 backdrop-blur-sm"
        @click="emit('update:open', false)"
      />
    </Transition>
    <Transition name="slide-up">
      <div
        v-if="open"
        class="fixed inset-0 z-[110] flex items-end justify-center p-3 sm:items-center sm:p-6"
        @click.self="emit('update:open', false)"
      >
        <section
          class="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border border-line bg-surface shadow-2xl sm:max-h-[92vh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-title"
          @click.stop
        >
          <header class="flex shrink-0 items-start justify-between gap-4 px-6 pb-3 pt-5 sm:px-8">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Share your artwork</p>
              <h2 id="share-title" class="mt-1 text-xl font-bold text-ink">分享这张作品</h2>
              <p class="mt-1 text-sm text-muted">生成分享卡，保存原图到本地相册，或复制图片分享。</p>
            </div>
            <button
              type="button"
              class="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink"
              aria-label="关闭分享"
              @click="emit('update:open', false)"
            >
              <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </header>

          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4 sm:px-8">
            <div class="flex gap-2">
              <button
                v-for="item in formats"
                :key="item.id"
                type="button"
                class="min-h-10 flex-1 rounded-full border px-4 text-sm font-medium transition-colors"
                :class="format === item.id
                  ? 'border-sage bg-sage text-white'
                  : 'border-line bg-surface text-ink hover:bg-surface-2'"
                :aria-pressed="format === item.id"
                @click="emit('update:format', item.id)"
              >
                {{ item.label }}
              </button>
            </div>

            <div class="relative mt-4 overflow-hidden rounded-2xl border border-line bg-surface-2">
              <img
                v-if="dataUrl"
                :src="dataUrl"
                alt="作品分享卡预览"
                class="mx-auto max-h-[54vh] w-auto max-w-full object-contain"
              >
              <div
                v-if="loading"
                class="absolute inset-0 grid min-h-[240px] place-items-center bg-surface/75 backdrop-blur-sm"
                aria-live="polite"
              >
                <span class="animate-pulse text-sm font-semibold text-sage-strong">正在生成分享卡…</span>
              </div>
            </div>

            <p v-if="error" class="mt-2 text-sm leading-6 text-danger" role="alert">{{ error }}</p>
          </div>

          <footer class="shrink-0 border-t border-line px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-8">
            <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                class="min-h-11 rounded-xl border border-line bg-surface-2 px-5 text-sm font-medium text-ink transition-colors hover:bg-line/50"
                @click="emit('update:open', false)"
              >
                关闭
              </button>
              <button
                type="button"
                class="min-h-11 rounded-xl border border-sage/20 bg-sage-soft px-5 text-sm font-medium text-sage-strong transition-colors hover:bg-sage-soft/80 disabled:opacity-50"
                :disabled="!dataUrl || loading"
                @click="emit('copy')"
              >
                复制图片
              </button>
              <button
                type="button"
                class="min-h-11 rounded-xl bg-sage px-5 text-sm font-medium text-white shadow-md transition-colors hover:bg-sage-strong disabled:opacity-50"
                :disabled="!dataUrl || loading"
                @click="emit('download')"
              >
                保存到本地
              </button>
            </div>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import type { ShareCardFormat } from '~/utils/storyCard'

const props = defineProps<{
  open: boolean
  format: ShareCardFormat
  dataUrl: string | null
  loading: boolean
  error: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:format': [value: ShareCardFormat]
  download: []
  copy: []
}>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) {
    event.preventDefault()
    event.stopImmediatePropagation()
    emit('update:open', false)
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown, true))

const formats: Array<{ id: ShareCardFormat, label: string }> = [
  { id: 'portrait', label: '竖版 3:4' },
  { id: 'square', label: '方形 1:1' },
]
</script>
