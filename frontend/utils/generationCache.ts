import {
  GENERATION_CACHE_STORE_NAME,
  openLocalDatabase,
  requestResult,
} from './localDb'

export interface CachedGeneration {
  key: string
  imageUrl: string
  styleKey: string
  createdAt: number
}

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const CACHE_MAX_ENTRIES = 30

/**
 * 同一张草图 + 同一风格 + 同一强度的内容哈希。
 * 不存草图本身，只保存生成结果；哈希用 SHA-256，旧浏览器回退到 FNV-1a。
 */
export async function buildGenerationCacheKey(
  sketchBase64: string,
  styleKey: string,
  promptOverride = '',
  strength = 0.6,
): Promise<string> {
  const payload = `${styleKey}\n${promptOverride}\n${strength}\n${sketchBase64}`
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(payload)
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  }

  let hash = 2166136261
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `fnv-${(hash >>> 0).toString(16)}-${payload.length}`
}

export async function readGenerationCache(key: string): Promise<CachedGeneration | null> {
  const db = await openLocalDatabase()
  try {
    const tx = db.transaction(GENERATION_CACHE_STORE_NAME, 'readonly')
    const item = await requestResult(tx.objectStore(GENERATION_CACHE_STORE_NAME).get(key)) as CachedGeneration | undefined
    if (!item) return null
    if (!item.imageUrl || Date.now() - item.createdAt > CACHE_TTL_MS) {
      await removeGenerationCache(key, db)
      return null
    }
    return item
  }
  finally {
    db.close()
  }
}

export async function writeGenerationCache(input: { key: string, imageUrl: string, styleKey: string }): Promise<void> {
  const db = await openLocalDatabase()
  try {
    const tx = db.transaction(GENERATION_CACHE_STORE_NAME, 'readwrite')
    const store = tx.objectStore(GENERATION_CACHE_STORE_NAME)
    await requestResult(store.put({ ...input, createdAt: Date.now() }))

    const all = await requestResult(store.getAll()) as CachedGeneration[]
    const expired = all.filter(item => Date.now() - item.createdAt > CACHE_TTL_MS)
    const valid = all
      .filter(item => !expired.includes(item))
      .sort((a, b) => b.createdAt - a.createdAt)
    const overflow = valid.slice(CACHE_MAX_ENTRIES)
    for (const item of [...expired, ...overflow]) {
      await requestResult(store.delete(item.key))
    }
  }
  finally {
    db.close()
  }
}

export async function clearGenerationCache(): Promise<void> {
  const db = await openLocalDatabase()
  try {
    const tx = db.transaction(GENERATION_CACHE_STORE_NAME, 'readwrite')
    await requestResult(tx.objectStore(GENERATION_CACHE_STORE_NAME).clear())
  }
  finally {
    db.close()
  }
}

async function removeGenerationCache(key: string, db: IDBDatabase): Promise<void> {
  const tx = db.transaction(GENERATION_CACHE_STORE_NAME, 'readwrite')
  await requestResult(tx.objectStore(GENERATION_CACHE_STORE_NAME).delete(key))
}
