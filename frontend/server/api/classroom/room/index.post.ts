export default defineEventHandler(async (event) => {
  try {
    const room = await createClassroomRoom(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return {
      code: room.code,
      hostKey: room.hostKey,
      createdAt: room.createdAt,
      expiresAt: room.expiresAt,
    }
  }
  catch (error) {
    throw classroomErrorToH3(error)
  }
})
