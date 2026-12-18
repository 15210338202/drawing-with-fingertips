/**
 * P1 匿名使用计数。
 *
 * 只记录“做了什么动作、何时、属于哪个临时会话”，不记录画面内容、文件名、
 * 提示词、账号或设备指纹。事件先写入本机 IndexedDB，同时以同样的白名单字段
 * 上报到运营看板（可在设置中关闭匿名统计）。看板不保存作品或个人信息。
 */

import { createLocalId, EVENTS_STORE_NAME, openLocalDatabase, requestResult } from '~/utils/localDb'

export const ANALYTICS_SCHEMA_VERSION = 1
export const ANALYTICS_MAX_EVENTS = 5000
export const ANALYTICS_RANGE_DAYS = 14
export const ANALYTICS_ENABLED_KEY = 'anonymousStats'
export const ANALYTICS_SESSION_KEY = 'analytics.sessionId'
export const ANALYTICS_FIRST_STROKE_KEY = 'analytics.firstStrokeSeen'
export const ANALYTICS_FIRST_SAVE_KEY = 'analytics.firstSaveSeen'

export type AnalyticsEventName =
  | 'enter'
  | 'grant_camera'
  | 'first_stroke'
  | 'ai_prompt'
  | 'style_pick'
  | 'generate_ok'
  | 'generate_fail'
  | 'save_card'
  | 'share'

export type AnalyticsInputMode = 'hand' | 'touch' | 'mouse'
export type CameraGrantResult = 'allow' | 'deny' | 'unsupported'
export type GenerateDurationBucket = 'fast' | 'medium' | 'slow'
export type GenerateFailReason = 'offline' | 'timeout' | 'network' | 'server' | 'fallback' | 'unknown'

export interface AnalyticsEventFields {
  source?: 'direct' | 'share'
  result?: CameraGrantResult
  mode?: AnalyticsInputMode
  degraded?: boolean
  index?: number
  duration?: GenerateDurationBucket
  reason?: GenerateFailReason
  first?: boolean
  tier?: 'image' | 'wall'
}

export interface AnalyticsEvent extends AnalyticsEventFields {
  id: string
  event: AnalyticsEventName
  ts: number
  sessionId: string
}

export interface AnalyticsDaily {
  date: string
  sessions: number
  enters: number
  enterSessions: number
  firstStrokes: number
  firstStrokeSessions: number
  aiPrompts: number
  aiPromptSessions: number
  generateOk: number
  generateFail: number
  saves: number
  shares: number
  firstStrokeRate: number | null
  aiPromptRate: number | null
  generateSuccessRate: number | null
}

export interface AnalyticsTotals {
  sessions: number
  enters: number
  enterSessions: number
  firstStrokes: number
  firstStrokeSessions: number
  aiPrompts: number
  aiPromptSessions: number
  generateOk: number
  generateFail: number
  saves: number
  shares: number
  firstStrokeRate: number | null
  aiPromptRate: number | null
  generateSuccessRate: number | null
}

export interface AnalyticsSummary {
  schemaVersion: number
  rangeDays: number
  from: string
  to: string
  generatedAt: number
  totals: AnalyticsTotals
  daily: AnalyticsDaily[]
}

export const ANALYTICS_DEFINITIONS = {
  session: '一次浏览器标签页会话；sessionId 存在 sessionStorage，关闭标签页即失效，不做跨会话识别。',
  sessions: '统计区间内出现过任一事件的 sessionId 去重数；daily 为当天去重数。',
  firstStrokeRate: '首次落笔转化率 = 出现过 first_stroke 的会话数 / 出现过 enter 的会话数。',
  aiPromptRate: 'AI 回应触发率 = 出现过 ai_prompt 的会话数 / 出现过 first_stroke 的会话数。',
  generateSuccessRate: '生成成功率 = generate_ok 事件数 / (generate_ok + generate_fail) 事件数；fallback 占位图计为失败。',
  saves: '作品保存数 = save_card 事件数（每次成功存入本机档案记一次）。',
  durations: '生成耗时区间：fast < 5 秒；medium 5–15 秒；slow > 15 秒。',
}

const FIELD_NAMES: Array<keyof AnalyticsEventFields> = [
  'source',
  'result',
  'mode',
  'degraded',
  'index',
  'duration',
  'reason',
  'first',
  'tier',
]

const RESULT_VALUES: CameraGrantResult[] = ['allow', 'deny', 'unsupported']
const MODE_VALUES: AnalyticsInputMode[] = ['hand', 'touch', 'mouse']
const DURATION_VALUES: GenerateDurationBucket[] = ['fast', 'medium', 'slow']
const REASON_VALUES: GenerateFailReason[] = ['offline', 'timeout', 'network', 'server', 'fallback', 'unknown']

let memorySessionId = ''
let memoryFirstStrokeSeen = false
let memoryFirstSaveSeen = false

function safeGet(storage: Storage | undefined, key: string): string | null {
  if (!storage) return null
  try {
    return storage.getItem(key)
  }
  catch {
    return null
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string) {
  if (!storage) return
  try {
    storage.setItem(key, value)
  }
  catch {
    // 隐私模式/禁用存储时退化为当前页面内存
  }
}

/** 从 sessionStorage 取本次标签页的匿名会话 id；没有时生成并保存 */
export function getAnalyticsSessionId(): string {
  if (typeof window === 'undefined') return memorySessionId || (memorySessionId = createLocalId())

  const existing = safeGet(window.sessionStorage, ANALYTICS_SESSION_KEY)
  if (existing) return existing

  const id = createLocalId()
  safeSet(window.sessionStorage, ANALYTICS_SESSION_KEY, id)
  return id
}

/** 默认开启；用户可以随时关闭。关闭后不再写入新事件，但已有事件仍可查看和清除 */
export function isAnalyticsEnabled(): boolean {
  if (typeof window === 'undefined') return false
  return safeGet(window.localStorage, ANALYTICS_ENABLED_KEY) !== 'false'
}

/** 只保留白名单字段，避免调用方不小心把画面、文件名、提示词等写进事件 */
function sanitizeFields(fields: AnalyticsEventFields): AnalyticsEventFields {
  const clean: AnalyticsEventFields = {}

  for (const key of FIELD_NAMES) {
    if (!(key in fields)) continue
    const value = fields[key]

    switch (key) {
      case 'source':
        if (value === 'direct' || value === 'share') clean.source = value
        break
      case 'result':
        if (RESULT_VALUES.includes(value as CameraGrantResult)) clean.result = value as CameraGrantResult
        break
      case 'mode':
        if (MODE_VALUES.includes(value as AnalyticsInputMode)) clean.mode = value as AnalyticsInputMode
        break
      case 'degraded':
      case 'first':
        if (typeof value === 'boolean') clean[key] = value
        break
      case 'index':
        if (typeof value === 'number' && Number.isFinite(value)) {
          clean.index = Math.max(1, Math.min(3, Math.floor(value)))
        }
        break
      case 'duration':
        if (DURATION_VALUES.includes(value as GenerateDurationBucket)) clean.duration = value as GenerateDurationBucket
        break
      case 'reason':
        if (REASON_VALUES.includes(value as GenerateFailReason)) clean.reason = value as GenerateFailReason
        break
      case 'tier':
        if (value === 'image' || value === 'wall') clean.tier = value
        break
    }
  }

  return clean
}

/**
 * 写入一条匿名事件。任何失败都静默吞掉，绝不能影响绘画/生成主流程。
 * 统一走这里，调用方不需要关心 IndexedDB 细节。
 */
export async function trackEvent(name: AnalyticsEventName, fields: AnalyticsEventFields = {}): Promise<void> {
  if (typeof window === 'undefined' || !isAnalyticsEnabled()) return

  const event: AnalyticsEvent = {
    id: createLocalId(),
    event: name,
    ts: Date.now(),
    sessionId: getAnalyticsSessionId(),
    ...sanitizeFields(fields),
  }

  // 本机统计与线上运营看板并行；上报失败绝不影响本机记录或绘画流程。
  reportAnalyticsEvent(event)

  try {
    const db = await openLocalDatabase()
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(EVENTS_STORE_NAME, 'readwrite')
        const store = tx.objectStore(EVENTS_STORE_NAME)
        store.put(event)

        // 同一事务里做 5000 条上限淘汰：只删按 ts 最旧的超出部分。
        const countRequest = store.count()
        countRequest.onsuccess = () => {
          const overflow = countRequest.result - ANALYTICS_MAX_EVENTS
          if (overflow <= 0) return

          let remaining = overflow
          const cursorRequest = store.index('ts').openCursor()
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result
            if (!cursor || remaining <= 0) return
            store.delete(cursor.primaryKey)
            remaining--
            cursor.continue()
          }
        }

        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('写入匿名事件失败'))
        tx.onabort = () => reject(tx.error ?? new Error('写入匿名事件被中止'))
      })
    }
    finally {
      db.close()
    }
  }
  catch (err) {
    // 匿名计数是旁路能力，失败不能影响主流程
    console.warn('[analytics] 写入失败（已忽略）：', err)
  }
}

function reportAnalyticsEvent(event: AnalyticsEvent) {
  if (typeof window === 'undefined' || navigator.onLine === false) return
  void fetch('/api/analytics/collect', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {
    // 看板是旁路能力，失败不提示、不影响主流程
  })
}

export async function listAnalyticsEvents(): Promise<AnalyticsEvent[]> {
  if (typeof indexedDB === 'undefined') return []

  const db = await openLocalDatabase()
  try {
    const tx = db.transaction(EVENTS_STORE_NAME, 'readonly')
    const events = await requestResult(tx.objectStore(EVENTS_STORE_NAME).getAll() as IDBRequest<AnalyticsEvent[]>)
    return events.sort((a, b) => a.ts - b.ts)
  }
  finally {
    db.close()
  }
}

export async function countAnalyticsEvents(): Promise<number> {
  if (typeof indexedDB === 'undefined') return 0

  const db = await openLocalDatabase()
  try {
    const tx = db.transaction(EVENTS_STORE_NAME, 'readonly')
    return await requestResult(tx.objectStore(EVENTS_STORE_NAME).count())
  }
  finally {
    db.close()
  }
}

export async function clearAnalyticsEvents(): Promise<void> {
  if (typeof indexedDB === 'undefined') return

  const db = await openLocalDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(EVENTS_STORE_NAME, 'readwrite')
      tx.objectStore(EVENTS_STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('清除使用记录失败'))
      tx.onabort = () => reject(tx.error ?? new Error('清除使用记录被中止'))
    })
  }
  finally {
    db.close()
  }
}

/** 每次会话第一次落笔返回 true；之后的落笔全部忽略 */
export function claimFirstStroke(): boolean {
  if (typeof window === 'undefined') return false
  if (safeGet(window.sessionStorage, ANALYTICS_FIRST_STROKE_KEY) === '1') return false
  if (memoryFirstStrokeSeen) return false
  memoryFirstStrokeSeen = true
  safeSet(window.sessionStorage, ANALYTICS_FIRST_STROKE_KEY, '1')
  return true
}

/** 每次会话第一次成功存档返回 true；用于 save_card.first */
export function claimFirstSave(): boolean {
  if (typeof window === 'undefined') return false
  if (safeGet(window.sessionStorage, ANALYTICS_FIRST_SAVE_KEY) === '1') return false
  if (memoryFirstSaveSeen) return false
  memoryFirstSaveSeen = true
  safeSet(window.sessionStorage, ANALYTICS_FIRST_SAVE_KEY, '1')
  return true
}

export function durationBucket(startedAt: number, now = Date.now()): GenerateDurationBucket {
  const duration = Math.max(0, now - startedAt)
  if (duration < 5000) return 'fast'
  if (duration < 15000) return 'medium'
  return 'slow'
}

export function classifyGenerateError(err: unknown): GenerateFailReason {
  const name = (err as { name?: string } | null)?.name ?? ''
  const message = String((err as { message?: string } | null)?.message ?? '').toLowerCase()

  if (name === 'TimeoutError' || /timeout|timed out/.test(message)) return 'timeout'
  if (/failed to fetch|network|fetch failed|err_/.test(message)) return 'network'
  return 'server'
}

function startOfLocalDay(ts: number): Date {
  const date = new Date(ts)
  date.setHours(0, 0, 0, 0)
  return date
}

function dayKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function rate(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null
}

function uniqueSessionCount(events: AnalyticsEvent[], name?: AnalyticsEventName): number {
  const ids = new Set<string>()
  for (const event of events) {
    if (!name || event.event === name) ids.add(event.sessionId)
  }
  return ids.size
}

function summarize(events: AnalyticsEvent[]): AnalyticsTotals {
  const enters = events.filter(item => item.event === 'enter').length
  const firstStrokes = events.filter(item => item.event === 'first_stroke').length
  const aiPrompts = events.filter(item => item.event === 'ai_prompt').length
  const generateOk = events.filter(item => item.event === 'generate_ok').length
  const generateFail = events.filter(item => item.event === 'generate_fail').length

  return {
    sessions: uniqueSessionCount(events),
    enters,
    enterSessions: uniqueSessionCount(events, 'enter'),
    firstStrokes,
    firstStrokeSessions: uniqueSessionCount(events, 'first_stroke'),
    aiPrompts,
    aiPromptSessions: uniqueSessionCount(events, 'ai_prompt'),
    generateOk,
    generateFail,
    saves: events.filter(item => item.event === 'save_card').length,
    shares: events.filter(item => item.event === 'share').length,
    firstStrokeRate: rate(uniqueSessionCount(events, 'first_stroke'), uniqueSessionCount(events, 'enter')),
    aiPromptRate: rate(uniqueSessionCount(events, 'ai_prompt'), uniqueSessionCount(events, 'first_stroke')),
    generateSuccessRate: rate(generateOk, generateOk + generateFail),
  }
}

/** 纯函数聚合最近 N 个自然日；不依赖 IndexedDB，方便单测与导出 */
export function summarizeAnalytics(
  events: AnalyticsEvent[],
  days = ANALYTICS_RANGE_DAYS,
  now = Date.now(),
): AnalyticsSummary {
  const safeDays = Math.max(1, Math.min(90, Math.floor(days)))
  const end = startOfLocalDay(now)
  const start = new Date(end)
  start.setDate(start.getDate() - (safeDays - 1))

  const keys: string[] = []
  for (let i = 0; i < safeDays; i++) {
    const date = new Date(start)
    date.setDate(start.getDate() + i)
    keys.push(dayKey(date))
  }

  const buckets = new Map<string, AnalyticsEvent[]>()
  for (const key of keys) buckets.set(key, [])

  const startTs = start.getTime()
  for (const event of events) {
    if (event.ts < startTs) continue
    const key = dayKey(new Date(event.ts))
    buckets.get(key)?.push(event)
  }

  const daily: AnalyticsDaily[] = keys.map((date) => {
    const bucket = buckets.get(date) ?? []
    return { date, ...summarize(bucket) }
  })

  const inRange = events.filter(event => event.ts >= startTs)
  return {
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    rangeDays: safeDays,
    from: keys[0] ?? dayKey(start),
    to: keys[keys.length - 1] ?? dayKey(end),
    generatedAt: now,
    totals: summarize(inRange),
    daily,
  }
}

/** 给答辩/PPT 用的稳定 JSON 结构；包含口径定义，Excel 导入 daily 可直接做表 */
export function buildAnalyticsExport(summary: AnalyticsSummary): string {
  return JSON.stringify({
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    exportedAt: new Date(summary.generatedAt).toISOString(),
    rangeDays: summary.rangeDays,
    from: summary.from,
    to: summary.to,
    definitions: ANALYTICS_DEFINITIONS,
    totals: summary.totals,
    daily: summary.daily,
  }, null, 2)
}

export function formatMetricRate(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`
}
