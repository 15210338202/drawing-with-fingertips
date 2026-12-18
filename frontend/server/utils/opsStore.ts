import type { AnalyticsEvent } from '~/utils/analytics'

/**
 * 线上运营看板的匿名事件存储。
 *
 * 复用课堂 KV（CLASSROOM_KV）避免再要求配置第二个 binding；如果后续有独立
 * OPS_KV 绑定也会优先使用。没有 KV 时退回进程内存，仅用于本地开发预览。
 */
const OPS_PREFIX = 'ops:evt:'
const OPS_TTL_SECONDS = 60 * 60 * 24 * 30
const MAX_EVENTS = 5000

interface KVListResult {
  keys: Array<{ name: string }>
  list_complete?: boolean
  cursor?: string
}

interface KVLike {
  get(key: string, type?: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
  list?(options: { prefix: string, cursor?: string, limit?: number }): Promise<KVListResult>
}

const memoryEvents = new Map<string, AnalyticsEvent>()

function getEnv(event: any): any {
  return event?.context?.cloudflare?.env
    ?? (globalThis as any).__env__
    ?? (globalThis as any).process?.env
    ?? {}
}

export function getOpsKv(event: any): KVLike | null {
  const env = getEnv(event)
  const candidate = env.OPS_KV ?? env.CLASSROOM_KV
  return candidate && typeof candidate.get === 'function' && typeof candidate.put === 'function'
    ? candidate
    : null
}

export function getOpsStorageMode(event: any): 'kv' | 'memory' {
  return getOpsKv(event) ? 'kv' : 'memory'
}

function eventKey(item: AnalyticsEvent): string {
  return `${OPS_PREFIX}${String(item.ts).padStart(13, '0')}:${item.id}`
}

export async function putOpsEvent(event: any, item: AnalyticsEvent): Promise<void> {
  const kv = getOpsKv(event)
  if (!kv) {
    memoryEvents.set(item.id, item)
    if (memoryEvents.size > MAX_EVENTS) {
      const oldest = [...memoryEvents.values()].sort((a, b) => a.ts - b.ts)[0]
      if (oldest) memoryEvents.delete(oldest.id)
    }
    return
  }

  await kv.put(eventKey(item), JSON.stringify(item), { expirationTtl: OPS_TTL_SECONDS })
}

export async function listOpsEvents(event: any): Promise<AnalyticsEvent[]> {
  const kv = getOpsKv(event)
  if (!kv) return [...memoryEvents.values()].sort((a, b) => a.ts - b.ts)

  if (typeof kv.list !== 'function') return []

  const byId = new Map<string, AnalyticsEvent>()
  let cursor: string | undefined
  let pages = 0

  do {
    const result = await kv.list({ prefix: OPS_PREFIX, cursor, limit: 1000 })
    for (const key of result.keys) {
      const raw = await kv.get(key.name)
      if (!raw) continue
      try {
        const parsed = JSON.parse(raw) as AnalyticsEvent
        if (parsed && typeof parsed.id === 'string' && typeof parsed.ts === 'number') {
          byId.set(parsed.id, parsed)
        }
      }
      catch {
        // 忽略损坏的单条记录，不能影响整个看板
      }
    }
    cursor = result.cursor
    pages++
  } while (cursor && pages < 20)

  return [...byId.values()].sort((a, b) => a.ts - b.ts).slice(-MAX_EVENTS)
}
