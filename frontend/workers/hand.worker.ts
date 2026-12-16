/**
 * 手部关键点识别 Worker。
 *
 * ⚠️ 这个文件里不能有运行时 import/export，只有 `import type` 可以（编译期会被抹掉）。
 * 两条原因：
 *
 * 1. Vite 只有 build 时才把 Worker 打成独立产物；dev 下它只是把 .ts 转成 .js 直接丢给浏览器。
 *    传统 Worker 拿到带 ESM import 的脚本就会报
 *    "Cannot use import statement outside a module"。
 * 2. MediaPipe 加载 WASM 加载器的逻辑是：
 *      if (typeof importScripts !== 'function') { document.createElement('script') }
 *      else { importScripts(...) }
 *    模块 Worker 里 importScripts 和 document 都没有，两条路全断（报 "document is not defined"）。
 *    所以 Worker 必须是传统模式。
 *
 * 结论：MediaPipe 用 importScripts 加载它的 IIFE 版本（vision_bundle.js，执行后挂全局 Vision），
 * 而不是让打包器把它当成模块 import 进来——dev 下 Vite 会往那个文件里注入 ESM 语句，importScripts 会挂。
 */

import type { HandLandmarker } from '@mediapipe/tasks-vision'

/** 模型文件放在 public/models/ 下 */
const MODEL_PATH = '/models/hand_landmarker.task'
/** 官方 CDN 模型：同源 Pages 在部分网络下速度很慢，同源等待过久时切换到 CDN。 */
const CDN_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

/**
 * 两份运行时资源的地址，都是「本地优先、CDN 兜底」。
 * 想彻底离线：把 node_modules/@mediapipe/tasks-vision 下的 wasm 目录拷到 public/wasm，
 * 再把 vision_bundle.js 拷到 public/vendor/，代码不用改。
 */
const LOCAL_WASM_PATH = '/wasm'
// 线上实测 jsdelivr 在当前网络不可达；unpkg 的 bundle/wasm 可用且速度正常。
const CDN_WASM_PATH = 'https://unpkg.com/@mediapipe/tasks-vision@1.1.0/wasm'
const LOCAL_BUNDLE_PATH = '/vendor/vision_bundle.js'
const CDN_BUNDLE_URL = 'https://unpkg.com/@mediapipe/tasks-vision@1.1.0/vision_bundle.js'

/**
 * 模型侧置信度。
 *
 * R6 几何过滤默认关闭后，这两项就是唯一的前置过滤；0.6 是在 R6 开启时调高的，
 * 会把手离脸较近、侧着、被遮挡的真实手一起挡掉（线上出现过“手指捏合但没识别”）。
 * 这里放宽到 0.5，优先保证真实手能进入；假阳性交给后续几何/主手逻辑处理。
 * tracking 保持 0.4：太严会让侧手/快速移动时的跟踪状态被丢弃。
 */
const DETECTION_CONFIDENCE = 0.5
const PRESENCE_CONFIDENCE = 0.5
const TRACKING_CONFIDENCE = 0.4

/** 最多同时检测两只手：一只手画画，另一只手留给后续的辅助手势 */
const MAX_HANDS = 2

/** 归一化的关键点：x、y 在 0–1，z 是相对深度（2D 结果里只用于调试） */
export interface HandLandmark {
  x: number
  y: number
  z: number
}

/** MediaPipe 输出的左右手标签；模型给不出时归为 Unknown */
export type Handedness = 'Left' | 'Right' | 'Unknown'

/**
 * 一只手的完整结果。
 *
 * landmarks      → 2D 归一化坐标。画布、准星、覆盖层、R7 透视校正**只准用它**。
 * worldLandmarks → 3D 世界坐标（米，原点在手掌中心）。
 *                  侧手/自遮挡时深度会漂，当前只作诊断，不参与捏合判定；
 *                  画布、准星、覆盖层仍然只准用 landmarks。
 */
export interface DetectedHand {
  /** 21 个 2D 归一化关键点 */
  landmarks: HandLandmark[]
  /** 21 个 3D 世界坐标关键点；模型异常时可能为 null，调用方要兜底 */
  worldLandmarks: HandLandmark[] | null
  /** 模型判定的左右手；前端只用它做身份标签，不用于显示语义 */
  handedness: Handedness
  /** 左右手分类置信度，主手初始选择时作为第二排序依据 */
  handednessScore: number
}

/** 主线程 → Worker */
export interface DetectRequest {
  imageBitmap: ImageBitmap
  timestamp: number
}

/** Worker → 主线程 */
export type WorkerResponse =
  | { type: 'ready' }
  /** 这一帧检测到的所有手（0–2 只），按 MediaPipe 的输出顺序 */
  | { type: 'result', hands: DetectedHand[] }
  | { type: 'error', message: string }

/** MediaPipe 传统脚本版挂出来的全局对象，类型直接借用 npm 包的声明 */
type VisionApi = typeof import('@mediapipe/tasks-vision')

/**
 * Worker 里没有 window，self 就是 DedicatedWorkerGlobalScope。
 * 这里不引 webworker 类型库（会和项目里的 DOM 类型互相冲突），手写一个最小接口。
 * importScripts 是传统 Worker 独有的，模块 Worker 里没有。
 */
const workerScope = self as unknown as {
  postMessage: (message: WorkerResponse) => void
  onmessage: ((event: MessageEvent<DetectRequest>) => void) | null
  importScripts: (...urls: string[]) => void
  Vision?: VisionApi
}

let landmarker: HandLandmarker | null = null
let ready = false
/** 上一次传给 detectForVideo 的时间戳，必须严格递增 */
let lastTimestamp = -1

function post(message: WorkerResponse) {
  workerScope.postMessage(message)
}

function errorText(err: unknown) {
  return (err as Error | undefined)?.message ?? String(err)
}

/**
 * 线上首屏实测：Cloudflare Pages 在国内部分网络下带宽很慢，13MB WASM + 8MB 模型
 * 往往超过 15-25 秒；旧的短超时会把“慢但能用”的网络误判为加载失败。
 * 首次加载放宽到分钟级，之后由 Service Worker 缓存；离线/二次进入不再重复下载。
 */
const LOCAL_BUNDLE_TIMEOUT_MS = 12_000
const CDN_BUNDLE_TIMEOUT_MS = 60_000
const LOCAL_WASM_TIMEOUT_MS = 15_000
const CDN_WASM_TIMEOUT_MS = 180_000
const LOCAL_MODEL_TIMEOUT_MS = 12_000
const CDN_MODEL_TIMEOUT_MS = 120_000

function errorName(err: unknown) {
  return (err as Error | undefined)?.name ?? ''
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

async function fetchWithTimeout(url: string, timeoutMs: number, label: string): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`${label} 加载失败（HTTP ${res.status}）`)
    return res
  } catch (err) {
    if (errorName(err) === 'AbortError') throw new Error(`${label} 加载超时`)
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 线上 HEAD 探测曾出现一直不返回的情况，导致 init 永远停在“模型加载中”。
 * 这里不再用 HEAD 探测，直接取本地资源并用超时包住；本地失败才走 CDN。
 * 传统脚本先用 fetch 拿文本再 importScripts(blob)，这样连脚本本身也能被超时打断。
 */
async function loadVision(bundleUrl: string, timeoutMs: number): Promise<VisionApi> {
  const res = await fetchWithTimeout(bundleUrl, timeoutMs, 'MediaPipe 脚本')
  const code = await withTimeout(res.text(), timeoutMs, 'MediaPipe 脚本读取超时')
  const objectUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }))
  try {
    workerScope.importScripts(objectUrl)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }

  const vision = workerScope.Vision
  if (!vision) throw new Error('vision_bundle.js 已加载，但全局没有 Vision')
  return vision
}

/**
 * 线上同源资源在部分网络下慢到十几秒，而 unpkg 可用。
 * 线上优先 CDN，失败再回退同源；本地开发和离线（PWA 缓存可用）仍优先同源。
 */
function shouldPreferCdn() {
  const host = typeof location !== 'undefined' ? location.hostname : ''
  const isLocalHost = host === 'localhost' || host === '127.0.0.1'
  const online = typeof navigator === 'undefined' || navigator.onLine !== false
  return !isLocalHost && online
}

async function loadVisionWithFallback(): Promise<VisionApi> {
  const candidates = shouldPreferCdn()
    ? [
        { label: 'CDN', url: CDN_BUNDLE_URL, timeout: CDN_BUNDLE_TIMEOUT_MS },
        { label: '本地', url: LOCAL_BUNDLE_PATH, timeout: LOCAL_BUNDLE_TIMEOUT_MS },
      ]
    : [
        { label: '本地', url: LOCAL_BUNDLE_PATH, timeout: LOCAL_BUNDLE_TIMEOUT_MS },
        { label: 'CDN', url: CDN_BUNDLE_URL, timeout: CDN_BUNDLE_TIMEOUT_MS },
      ]
  const errors: string[] = []
  for (const candidate of candidates) {
    try {
      return await loadVision(candidate.url, candidate.timeout)
    } catch (err) {
      errors.push(`${candidate.label}：${errorText(err)}`)
    }
  }
  throw new Error(`MediaPipe 脚本加载失败：${errors.join('；')}`)
}

async function fetchModelBufferFrom(url: string, timeoutMs: number, label: string): Promise<Uint8Array> {
  const res = await fetchWithTimeout(url, timeoutMs, label)
  const buffer = await withTimeout(res.arrayBuffer(), timeoutMs, `${label}读取超时`)
  return new Uint8Array(buffer)
}

async function fetchModelBuffer(): Promise<Uint8Array> {
  const candidates = shouldPreferCdn()
    ? [
        { label: '手部模型（CDN）', url: CDN_MODEL_URL, timeout: CDN_MODEL_TIMEOUT_MS },
        { label: '手部模型', url: MODEL_PATH, timeout: LOCAL_MODEL_TIMEOUT_MS },
      ]
    : [
        { label: '手部模型', url: MODEL_PATH, timeout: LOCAL_MODEL_TIMEOUT_MS },
        { label: '手部模型（CDN）', url: CDN_MODEL_URL, timeout: CDN_MODEL_TIMEOUT_MS },
      ]
  const errors: string[] = []
  for (const candidate of candidates) {
    try {
      return await fetchModelBufferFrom(candidate.url, candidate.timeout, candidate.label)
    } catch (err) {
      errors.push(`${candidate.label}：${errorText(err)}`)
    }
  }
  throw new Error(`手部模型加载失败：${errors.join('；')}`)
}

/** 除 delegate 之外两套配置完全一样，抽出来避免抄两遍 */
function optionsWith(delegate: 'GPU' | 'CPU', modelAssetBuffer: Uint8Array) {
  return {
    baseOptions: { modelAssetBuffer, delegate },
    runningMode: 'VIDEO' as const,
    // 关键：从 1 改成 2。双手模式下推理耗时会上涨，
    // 但主线程的 latest-wins 单槽会自然把有效帧率稳定在 Worker 的吞吐上。
    numHands: MAX_HANDS,
    minHandDetectionConfidence: DETECTION_CONFIDENCE,
    minHandPresenceConfidence: PRESENCE_CONFIDENCE,
    minTrackingConfidence: TRACKING_CONFIDENCE,
  }
}

/** MediaPipe 的 categoryName 是 string，这里收窄成前端约定的三种值 */
function normalizeHandedness(name: string | undefined): Handedness {
  return name === 'Left' || name === 'Right' ? name : 'Unknown'
}

/**
 * 把一帧的 MediaPipe 结果整理成主线程需要的结构。
 *
 * 注意 handedness 字段：新版包同时提供 `handedness`（推荐）和 `handednesses`（已废弃）。
 * 这里优先用新字段，再退回旧字段，避免 CDN 上不同小版本之间出现 undefined。
 */
function toDetectedHands(result: {
  landmarks?: HandLandmark[][]
  worldLandmarks?: HandLandmark[][]
  handedness?: { categoryName: string, score: number }[][]
  handednesses?: { categoryName: string, score: number }[][]
}): DetectedHand[] {
  const hands: DetectedHand[] = []
  const landmarksList = result.landmarks ?? []
  const worldList = result.worldLandmarks ?? []
  const categoriesList = result.handedness ?? result.handednesses ?? []

  for (let index = 0; index < landmarksList.length; index++) {
    const landmarks = landmarksList[index]
    // 正常一定是 21 个点；残缺结果直接丢，免得下游数组越界读到半个手掌
    if (!landmarks || landmarks.length < 21) continue

    const category = categoriesList[index]?.[0]

    hands.push({
      landmarks,
      worldLandmarks: worldList[index] ?? null,
      handedness: normalizeHandedness(category?.categoryName),
      handednessScore: category?.score ?? 0,
    })
  }

  return hands
}

/** Worker 一启动就加载模型，好了主动通知主线程 */
async function init() {
  try {
    const vision = await loadVisionWithFallback()
    const modelBuffer = await fetchModelBuffer()

    // forVisionTasks 只生成路径描述，真正 importScripts/fetch WASM 发生在 createFromOptions。
    // 因此回退必须包住“创建 landmarker”这一步，而不能只包住 forVisionTasks。
    // importScripts 会阻塞 Worker 线程，setTimeout 在阻塞期间无法打断它；
    // 因此线上必须优先走可达的 CDN，不能让同源慢 WASM 先卡住线程。
    const candidates = shouldPreferCdn()
      ? [
          { label: 'CDN', path: CDN_WASM_PATH, timeout: CDN_WASM_TIMEOUT_MS },
          { label: '本地', path: LOCAL_WASM_PATH, timeout: LOCAL_WASM_TIMEOUT_MS },
        ]
      : [
          { label: '本地', path: LOCAL_WASM_PATH, timeout: LOCAL_WASM_TIMEOUT_MS },
          { label: 'CDN', path: CDN_WASM_PATH, timeout: CDN_WASM_TIMEOUT_MS },
        ]
    const errors: string[] = []

    for (const candidate of candidates) {
      try {
        const fileset = await vision.FilesetResolver.forVisionTasks(candidate.path)
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            landmarker = await withTimeout(
              vision.HandLandmarker.createFromOptions(
                fileset,
                optionsWith(delegate, modelBuffer.slice()),
              ),
              candidate.timeout,
              `${candidate.label} ${delegate} 手部模型初始化超时`,
            )
            ready = true
            post({ type: 'ready' })
            return
          } catch (err) {
            errors.push(`${candidate.label} ${delegate}：${errorText(err)}`)
          }
        }
      } catch (err) {
        errors.push(`${candidate.label} WASM：${errorText(err)}`)
      }
    }

    throw new Error(errors.join('；'))
  } catch (err) {
    post({ type: 'error', message: `手部模型加载失败：${errorText(err)}` })
  }
}

workerScope.onmessage = (event) => {
  const { imageBitmap, timestamp } = event.data

  if (!landmarker || !ready) {
    // 模型还没好也得把这张图还回去，不然显存一直占着
    imageBitmap.close()
    return
  }

  try {
    // 时间戳必须递增，否则 detectForVideo 直接抛错
    lastTimestamp = Math.max(timestamp, lastTimestamp + 1)

    const result = landmarker.detectForVideo(imageBitmap, lastTimestamp)

    // R3 + R4：2D 给画布/准星/捏合，3D 只作诊断，handedness 给主手身份维持。
    // 没检测到手时也回一个空数组 —— 主线程靠这一帧做「丢手」计时。
    post({ type: 'result', hands: toDetectedHands(result) })
  } catch (err) {
    post({ type: 'error', message: `推理失败：${errorText(err)}` })
  } finally {
    // bitmap 的所有权已经转移到这里了，用完必须 close，否则显存会一直涨
    imageBitmap.close()
  }
}

void init()
