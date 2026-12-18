export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const code = getRouterParam(event, 'code') || ''
  if (!/^\d{6}$/.test(code)) throw createError({ statusCode: 400, statusMessage: '房间码是 6 位数字' })

  try {
    const body = await readBody<{ hostKey?: string }>(event)
    const room = await closeClassroomRoom(event, code, body?.hostKey)
    return { ok: true, room: toPublicClassroomRoom(room) }
  }
  catch (error) {
    throw classroomErrorToH3(error)
  }
})
