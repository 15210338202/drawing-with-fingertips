/**
 * 课堂模式的最小数据层。
 *
 * 生产环境优先使用 Cloudflare KV binding `CLASSROOM_KV`；本地没有绑定（或没有
 * KV 管理权限时）退回进程内 Map，方便开发和本地预览。进程内数据不会跨 Worker
 * isolate 持久化，所以上线前需要给 Pages 项目配置 CLASSROOM_KV。
 */

export const CLASSROOM_ROOM_TTL_MS = 24 * 60 * 60 * 1000
export const CLASSROOM_MAX_WORKS = 40
export const CLASSROOM_MAX_IMAGE_CHARS = 200 * 1024

export interface ClassroomWork {
  id: string
  nickname: string
  styleTitle: string
  image: string
  createdAt: number
}

export interface ClassroomRoom {
  code: string
  hostKey: string
  createdAt: number
  expiresAt: number
  open: boolean
  works: ClassroomWork[]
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

export class ClassroomError extends Error {
  statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'ClassroomError'
    this.statusCode = statusCode
  }
}

interface KVLike {
  get(key: string, type?: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
  delete(key: string): Promise<void>
}

interface MemoryRoom {
  value: ClassroomRoom
  expiresAt: number
}

const memoryRooms = new Map<string, MemoryRoom>()

function roomKey(code: string) {
  return `room:${code}`
}

function randomId(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function getKV(event: any): KVLike | null {
  const envs = [
    event?.context?.cloudflare?.env,
    (globalThis as any).__env__,
    (globalThis as any).process?.env,
  ]
  const kv = envs.map((env: any) => env?.CLASSROOM_KV).find(
    (candidate: any) => candidate && typeof candidate.get === 'function' && typeof candidate.put === 'function',
  )
  return (kv as KVLike | undefined) ?? null
}

function isExpired(room: ClassroomRoom) {
  return !room.expiresAt || room.expiresAt <= Date.now()
}

/**
 * 读取房间；过期房间顺手删除。KV 自己也有 24h TTL，这里再按 expiresAt 检查一次，
 * 防止本地时间/部署时钟误差或未来调整 TTL 后仍有残留。
 */
export async function readClassroomRoom(event: any, code: string): Promise<ClassroomRoom | null> {
  const key = roomKey(code)
  const kv = getKV(event)

  if (kv) {
    const raw = await kv.get(key)
    if (!raw) return null
    const room = JSON.parse(raw) as ClassroomRoom
    if (isExpired(room)) {
      await kv.delete(key)
      return null
    }
    return room
  }

  const entry = memoryRooms.get(key)
  if (!entry) return null
  if (entry.expiresAt <= Date.now() || isExpired(entry.value)) {
    memoryRooms.delete(key)
    return null
  }
  return entry.value
}

async function writeClassroomRoom(event: any, room: ClassroomRoom) {
  const key = roomKey(room.code)
  const kv = getKV(event)
  if (kv) {
    await kv.put(key, JSON.stringify(room), {
      expirationTtl: Math.max(60, Math.ceil((room.expiresAt - Date.now()) / 1000)),
    })
  }
  else {
    memoryRooms.set(key, { value: room, expiresAt: room.expiresAt })
  }
}

function makeCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

export async function createClassroomRoom(event: any): Promise<ClassroomRoom> {
  let code = makeCode()
  for (let attempt = 0; attempt < 20; attempt++) {
    if (!(await readClassroomRoom(event, code))) break
    code = makeCode()
  }
  if (await readClassroomRoom(event, code)) {
    throw new ClassroomError('暂时无法生成房间码，请再试一次', 503)
  }

  const now = Date.now()
  const room: ClassroomRoom = {
    code,
    hostKey: randomId(),
    createdAt: now,
    expiresAt: now + CLASSROOM_ROOM_TTL_MS,
    open: true,
    works: [],
  }
  await writeClassroomRoom(event, room)
  return room
}

export function toPublicClassroomRoom(
  room: ClassroomRoom,
  options: { since?: number, metaOnly?: boolean } = {},
): PublicClassroomRoom {
  const since = options.since ?? 0
  const works = options.metaOnly
    ? []
    : room.works
      .filter(work => work.createdAt > since)
      .sort((a, b) => a.createdAt - b.createdAt)

  return {
    code: room.code,
    createdAt: room.createdAt,
    expiresAt: room.expiresAt,
    open: room.open,
    workCount: room.works.length,
    works,
    latestAt: room.works.reduce((max, work) => Math.max(max, work.createdAt), 0),
  }
}

export async function submitClassroomWork(
  event: any,
  code: string,
  input: { nickname?: string, styleTitle?: string, image?: string },
): Promise<ClassroomRoom> {
  const room = await readClassroomRoom(event, code)
  if (!room) throw new ClassroomError('房间不存在或已过期', 404)
  if (!room.open) throw new ClassroomError('老师已经关闭了这个房间的提交', 409)
  if (room.works.length >= CLASSROOM_MAX_WORKS) throw new ClassroomError('房间已满，请让老师新建一个房间', 409)

  const image = typeof input.image === 'string' ? input.image : ''
  if (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(image)) {
    throw new ClassroomError('请提交一张课堂作品图片', 400)
  }
  if (image.length > CLASSROOM_MAX_IMAGE_CHARS) {
    throw new ClassroomError('图片太大了，请压缩到 200KB 以内再提交', 413)
  }

  const work: ClassroomWork = {
    id: randomId(),
    nickname: (input.nickname || '小画家').trim().slice(0, 20) || '小画家',
    styleTitle: (input.styleTitle || '自由创作').trim().slice(0, 40) || '自由创作',
    image,
    createdAt: Date.now(),
  }
  room.works.push(work)
  await writeClassroomRoom(event, room)
  return room
}

export async function closeClassroomRoom(
  event: any,
  code: string,
  hostKey: string | undefined,
): Promise<ClassroomRoom> {
  const room = await readClassroomRoom(event, code)
  if (!room) throw new ClassroomError('房间不存在或已过期', 404)
  if (!hostKey || hostKey !== room.hostKey) throw new ClassroomError('只有创建房间的老师可以关闭它', 403)
  room.open = false
  await writeClassroomRoom(event, room)
  return room
}

export function classroomErrorToH3(error: unknown) {
  if (error instanceof ClassroomError) {
    return createError({ statusCode: error.statusCode, statusMessage: error.message })
  }
  return error
}
