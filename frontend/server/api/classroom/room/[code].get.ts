export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const code = getRouterParam(event, 'code') || ''
  if (!/^\d{6}$/.test(code)) throw createError({ statusCode: 400, statusMessage: '房间码是 6 位数字' })

  const room = await readClassroomRoom(event, code)
  if (!room) throw createError({ statusCode: 404, statusMessage: '房间不存在或已过期' })

  const query = getQuery(event)
  const since = Number(query.since || 0)
  return toPublicClassroomRoom(room, {
    since: Number.isFinite(since) ? since : 0,
    metaOnly: query.meta === '1',
  })
})
