import { defineStore } from 'pinia'

export type InputMode = 'hand' | 'touch' | 'mouse'

const INPUT_MODE_KEY = 'inputMode'

/**
 * 画布输入模式：手势、触控、鼠标共用同一套绘画逻辑。
 * 默认在 SSR 和客户端首屏都保持 hand，挂载后再根据指针类型/本地偏好切换，避免 hydration mismatch。
 */
export const useInputStore = defineStore('input', {
  state: () => ({
    mode: 'hand' as InputMode,
    initialized: false,
  }),
  getters: {
    isHand: state => state.mode === 'hand',
    isTouch: state => state.mode === 'touch',
    isMouse: state => state.mode === 'mouse',
  },
  actions: {
    initMode() {
      if (this.initialized || typeof window === 'undefined') return

      try {
        const saved = window.localStorage.getItem(INPUT_MODE_KEY)
        if (saved === 'hand' || saved === 'touch' || saved === 'mouse') {
          this.mode = saved
        }
        else if (window.matchMedia?.('(hover: none) and (pointer: coarse)').matches) {
          this.mode = 'touch'
        }
        else if (window.matchMedia?.('(hover: none)').matches && navigator.maxTouchPoints > 0) {
          this.mode = 'touch'
        }
      }
      catch {
        // 存储被禁用时按默认手势模式运行
      }

      this.initialized = true
    },

    setMode(mode: InputMode) {
      this.mode = mode
      if (typeof window === 'undefined') return
      try {
        window.localStorage.setItem(INPUT_MODE_KEY, mode)
      }
      catch {
        // 只对本次会话生效
      }
    },
  },
})
