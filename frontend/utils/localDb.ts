/**
 * 本机 IndexedDB 的统一入口。
 *
 * 数据库同时保存两类本地数据：
 * - story-cards：成长档案里的故事卡
 * - events：匿名使用计数（P1）
 *
 * 两个 store 互不迁移、互不覆盖；升级只做“缺失则创建”，不会清空用户已有内容。
 */

export const LOCAL_DB_NAME = 'fingerprint-studio'
export const LOCAL_DB_VERSION = 3
export const STORY_STORE_NAME = 'story-cards'
export const EVENTS_STORE_NAME = 'events'
export const GENERATION_CACHE_STORE_NAME = 'generation-cache'

export function openLocalDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('当前浏览器不支持本地存储（IndexedDB）'))
  }

  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION)
    }
    catch (err) {
      reject(err)
      return
    }

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORY_STORE_NAME)) {
        const store = db.createObjectStore(STORY_STORE_NAME, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains(EVENTS_STORE_NAME)) {
        const store = db.createObjectStore(EVENTS_STORE_NAME, { keyPath: 'id' })
        store.createIndex('ts', 'ts')
      }
      if (!db.objectStoreNames.contains(GENERATION_CACHE_STORE_NAME)) {
        const store = db.createObjectStore(GENERATION_CACHE_STORE_NAME, { keyPath: 'key' })
        store.createIndex('createdAt', 'createdAt')
      }
    }

    request.onsuccess = () => {
      const db = request.result
      // 其他标签页升级数据库时主动让出连接，避免 blocked。
      db.onversionchange = () => db.close()
      resolve(db)
    }
    request.onerror = () => reject(request.error ?? new Error('打开本地数据失败'))
    request.onblocked = () => reject(new Error('本地数据正被其他页面占用，请关闭其他标签页后重试'))
  })
}

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('本地数据读写失败'))
  })
}

export function createLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}
