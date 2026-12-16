<template>
  <div
    class="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-sm"
    role="group"
    aria-label="输入模式"
  >
    <button
      v-for="item in modes"
      :key="item.value"
      type="button"
      class="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/40"
      :class="input.mode === item.value
        ? 'bg-sage text-white'
        : 'text-muted hover:bg-surface-2 hover:text-ink'"
      :aria-pressed="input.mode === item.value"
      :title="item.hint"
      @click="choose(item.value)"
    >
      <span aria-hidden="true">{{ item.icon }}</span>
      <span>{{ item.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { useInputStore } from '~/stores/input'
import type { InputMode } from '~/stores/input'
import { useUIStore } from '~/stores/ui'

const input = useInputStore()
const ui = useUIStore()

const modes: Array<{ value: InputMode; label: string; icon: string; hint: string }> = [
  { value: 'hand', label: '手势', icon: '✋', hint: '捏合落笔，适合已开启摄像头时使用' },
  { value: 'touch', label: '触控', icon: '☝', hint: '用手指在画布上直接绘画' },
  { value: 'mouse', label: '鼠标', icon: '⌁', hint: '按住鼠标拖动绘画' },
]

function choose(mode: InputMode) {
  if (input.mode === mode) return
  input.setMode(mode)
  if (mode !== 'hand') ui.hideGestureNotice()
  ui.showToast(mode === 'hand'
    ? '已切换到手势模式，可在画室开启摄像头'
    : mode === 'touch' ? '已切换到触控模式，在画布上直接画' : '已切换到鼠标模式，按住拖动绘画')
}
</script>
