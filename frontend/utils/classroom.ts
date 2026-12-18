/**
 * 课堂模式的前端小工具：房间码、随机昵称、课堂图片压缩和教师会话密钥。
 * 所有数据都只围绕“房间”存在，不包含学生账号或设备标识。
 */

export interface ClassroomWork {
  id: string
  nickname: string
  styleTitle: string
  image: string
  createdAt: number
}

export interface PublicClassroomRoom {
  code: string
  createdAt: number
  expiresAt: number
  open: boolean
  workCount: number
  works: ClassroomWork[]
  latestAt: number
}

export const CLASSROOM_ROOM_CODE_PATTERN = /^\d{6}$/
export const CLASSROOM_MAX_IMAGE_CHARS = 180 * 1024

export function normalizeRoomCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim() : ''
  return CLASSROOM_ROOM_CODE_PATTERN.test(code) ? code : ''
}

export function makeRandomNickname(): string {
  return `小画家 ${10 + Math.floor(Math.random() * 90)} 号`
}

export function getHostKey(code: string): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.sessionStorage.getItem(`classroom:host:${code}`) || ''
  }
  catch {
    return ''
  }
}

export function saveHostKey(code: string, hostKey: string) {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(`classroom:host:${code}`, hostKey)
  }
  catch {
    // 隐私模式下只保留当前页面状态
  }
}

export function errorMessage(error: unknown, fallback = '请稍后再试'): string {
  const err = error as {
    data?: { statusMessage?: string, message?: string }
    statusMessage?: string
    message?: string
  }
  return err?.data?.statusMessage || err?.data?.message || err?.statusMessage || err?.message || fallback
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('图片读取失败'))
    image.src = src
  })
}

/**
 * 课堂墙只接收压缩后的 JPEG：单张不超过 200KB，避免老师端每 3 秒拉取一次
 * 几十张原始大图。用白色底避免透明 PNG 转 JPEG 后变黑。
 */
export async function compressClassroomImage(
  source: string,
  maxChars = CLASSROOM_MAX_IMAGE_CHARS,
): Promise<string> {
  if (!source || !source.startsWith('data:image/')) {
    throw new Error('没有可以提交的作品图片')
  }

  const image = await loadImage(source)
  const width = image.naturalWidth || image.width
  const height = image.naturalHeight || image.height
  if (!width || !height) throw new Error('作品图片尺寸无效')

  const maxSides = [960, 720, 540, 420]
  const qualities = [0.8, 0.7, 0.6, 0.5]

  for (const maxSide of maxSides) {
    const scale = Math.min(1, maxSide / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('浏览器不支持图片压缩')

    ctx.fillStyle = '#fffdf8'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)

    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      if (dataUrl.length <= maxChars) return dataUrl
    }
  }

  throw new Error('作品图片压缩后仍超过 200KB，请换一张更简洁的作品')
}
