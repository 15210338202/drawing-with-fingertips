export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const code = getRouterParam(event, 'code') || ''
  if (!/^\d{6}$/.test(code)) throw createError({ statusCode: 400, statusMessage: '房间码是 6 位数字' })

  try {
    const body = await readBody<{ nickname?: string, styleTitle?: string, image?: string }>(event)
    const room = await submitClassroomWork(event, code, body || {})
    return { ok: true, room: toPublicClassroomRoom(room) }
  }
  catch (error) {
    throw classroomErrorToH3(error)
  }
})
