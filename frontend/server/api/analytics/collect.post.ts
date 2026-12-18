import type { AnalyticsEvent, AnalyticsEventFields, AnalyticsEventName } from '~/utils/analytics'
import { putOpsEvent } from '~/server/utils/opsStore'

const EVENT_NAMES: AnalyticsEventName[] = [
  'enter',
  'grant_camera',
  'first_stroke',
  'ai_prompt',
  'style_pick',
  'generate_ok',
  'generate_fail',
  'save_card',
  'share',
]

const RESULT_VALUES = ['allow', 'deny', 'unsupported'] as const
const MODE_VALUES = ['hand', 'touch', 'mouse'] as const
const DURATION_VALUES = ['fast', 'medium', 'slow'] as const
const REASON_VALUES = ['offline', 'timeout', 'network', 'server', 'fallback', 'unknown'] as const

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const clean = value.trim().slice(0, max)
  return clean || undefined
}

function sanitize(payload: any): AnalyticsEvent | null {
  if (!payload || typeof payload !== 'object') return null
  if (!EVENT_NAMES.includes(payload.event)) return null

  const id = text(payload.id, 100)
  const sessionId = text(payload.sessionId, 100)
  const ts = Number(payload.ts)
  if (!id || !sessionId || !Number.isFinite(ts)) return null
  if (ts < Date.now() - 1000 * 60 * 60 * 24 * 30 || ts > Date.now() + 1000 * 60 * 10) return null

  const fields: AnalyticsEventFields = {}
  const source = text(payload.source, 20)
  if (source === 'direct' || source === 'share') fields.source = source
  const result = text(payload.result, 20)
  if (RESULT_VALUES.includes(result as any)) fields.result = result as any
  const mode = text(payload.mode, 20)
  if (MODE_VALUES.includes(mode as any)) fields.mode = mode as any
  if (typeof payload.degraded === 'boolean') fields.degraded = payload.degraded
  if (typeof payload.index === 'number' && Number.isFinite(payload.index)) {
    fields.index = Math.max(1, Math.min(3, Math.floor(payload.index)))
  }
  const duration = text(payload.duration, 20)
  if (DURATION_VALUES.includes(duration as any)) fields.duration = duration as any
  const reason = text(payload.reason, 20)
  if (REASON_VALUES.includes(reason as any)) fields.reason = reason as any
  if (typeof payload.first === 'boolean') fields.first = payload.first
  const tier = text(payload.tier, 20)
  if (tier === 'image' || tier === 'wall') fields.tier = tier

  return {
    id,
    event: payload.event,
    ts,
    sessionId,
    ...fields,
  }
}

export default defineEventHandler(async (event) => {
  const payload = await readBody<any>(event)
  const item = sanitize(payload)
  if (!item) {
    throw createError({ statusCode: 400, statusMessage: '无效的匿名事件' })
  }

  try {
    await putOpsEvent(event, item)
    return { ok: true }
  }
  catch (err) {
    console.warn('[ops] 写入匿名事件失败：', err)
    // 看板是旁路能力，上报失败不应当打断客户端主流程
    return { ok: false }
  }
})
