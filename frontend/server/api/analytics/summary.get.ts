import { summarizeAnalytics } from '~/utils/analytics'
import { getOpsStorageMode, listOpsEvents } from '~/server/utils/opsStore'

function getEnv(event: any): any {
  return event?.context?.cloudflare?.env
    ?? (globalThis as any).__env__
    ?? (globalThis as any).process?.env
    ?? {}
}

function expectedToken(event: any): string {
  const env = getEnv(event)
  return String(env.OPS_TOKEN ?? '').trim()
}

function tokensMatch(actual: string, expected: string): boolean {
  if (!actual || !expected || actual.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

export default defineEventHandler(async (event) => {
  const expected = expectedToken(event)
  if (!expected) {
    throw createError({
      statusCode: 503,
      statusMessage: '运营看板尚未配置访问口令，请在 Cloudflare 设置 OPS_TOKEN',
    })
  }

  const actual = String(getHeader(event, 'x-ops-token') ?? '').trim()
  if (!tokensMatch(actual, expected)) {
    throw createError({ statusCode: 401, statusMessage: '需要运营访问口令' })
  }

  const query = getQuery(event)
  const days = Math.max(1, Math.min(90, Number(query.days) || 14))
  try {
    const events = await listOpsEvents(event)
    return {
      ...summarizeAnalytics(events, days),
      eventCount: events.length,
      storage: getOpsStorageMode(event),
    }
  }
  catch (err) {
    console.error('[ops] 读取运营看板失败：', err)
    throw createError({ statusCode: 500, statusMessage: '读取运营看板失败' })
  }
})
