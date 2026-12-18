import { defineStore } from 'pinia'
import { normalizeRoomCode, makeRandomNickname } from '~/utils/classroom'

/**
 * 当前标签页的课堂身份。
 * 昵称只保存在 sessionStorage，按房间区分；关闭标签页即失效，不做跨会话用户识别。
 */
export const useClassroomStore = defineStore('classroom', {
  state: () => ({
    code: '',
    nickname: '',
  }),
  actions: {
    enterRoom(codeInput: string, nicknameInput?: string) {
      const code = normalizeRoomCode(codeInput)
      if (!code) return

      this.code = code
      let nickname = (nicknameInput || '').trim().slice(0, 20)

      if (typeof window !== 'undefined') {
        try {
          if (!nickname) {
            nickname = window.sessionStorage.getItem(`classroom:nickname:${code}`) || ''
          }
          if (!nickname) {
            nickname = makeRandomNickname()
            window.sessionStorage.setItem(`classroom:nickname:${code}`, nickname)
          }
        }
        catch {
          // 隐私模式/禁用存储时只保留内存昵称
        }
      }

      this.nickname = nickname || makeRandomNickname()
    },

    leaveRoom() {
      this.code = ''
      this.nickname = ''
    },
  },
})
