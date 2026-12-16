import { computed } from 'vue'
import { useGestureStore } from '~/stores/gesture'
import { useInputStore } from '~/stores/input'

/**
 * 画布输入适配层：DrawingCanvas 只依赖这组统一输入，不再直接读取手势 store。
 * 只有 hand 模式暴露手势坐标/状态；触控和鼠标由 DrawingCanvas 的 Pointer Events 产生。
 */
export function useCanvasInput() {
  const input = useInputStore()
  const gesture = useGestureStore()

  return {
    mode: computed(() => input.mode),
    handEnabled: computed(() => input.isHand),
    hoverPoint: computed(() => (input.isHand ? gesture.hoverPoint : null)),
    lastPoint: computed(() => (input.isHand ? gesture.lastPoint : null)),
    state: computed(() => (input.isHand ? gesture.state : 'idle' as const)),
    clearRequested: computed(() => gesture.clearRequested),
  }
}
