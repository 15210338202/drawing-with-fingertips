/**
 * 本地「成长档案」：把故事卡存进 IndexedDB。
 *
 * 为什么不直接下载：
 * - 语音指令/异步任务触发的 `<a download>` 没有用户手势，会被浏览器拦截；
 * - 故事卡是 Base64 大字符串，localStorage 几 MB 就会满，IndexedDB 更适合存图片。
 *
 * 数据只在本机，不上传；档案页里再显式点击下载。
 */

export interface ArchivedStoryCard {
  id: string
  dataUrl: string
  createdAt: number
  styleTitle: string
  caption: string
  roomCode?: string
}

import { createLocalId, openLocalDatabase, requestResult, STORY_STORE_NAME as STORE_NAME } from '~/utils/localDb'

/** 存入一张故事卡；返回带 id/时间的记录，方便页面立即显示 */
export async function saveStoryCardToArchive(input: {
  dataUrl: string
  styleTitle: string
  caption: string
  roomCode?: string
}): Promise<ArchivedStoryCard> {
  if (!input.dataUrl) throw new Error('故事卡内容为空')

  const card: ArchivedStoryCard = {
    id: createLocalId(),
    dataUrl: input.dataUrl,
    createdAt: Date.now(),
    styleTitle: input.styleTitle.trim().slice(0, 40) || '自由创作',
    caption: input.caption.trim().slice(0, 200),
    roomCode: input.roomCode?.trim().slice(0, 6) || undefined,
  }

  const db = await openLocalDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(card)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('保存故事卡失败'))
      tx.onabort = () => reject(tx.error ?? new Error('保存故事卡被中止'))
    })
  }
  finally {
    db.close()
  }

  // 尽量让浏览器不要在空间紧张时清掉档案；不支持就算了，不阻塞保存。
  try {
    await navigator.storage?.persist?.()
  }
  catch {
    // 忽略：持久化授权不是保存成功的前提
  }

  return card
}

/** 按时间倒序列出全部故事卡 */
export async function listStoryCards(): Promise<ArchivedStoryCard[]> {
  const db = await openLocalDatabase()
  try {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const cards = await requestResult(tx.objectStore(STORE_NAME).getAll() as IDBRequest<ArchivedStoryCard[]>)
    return cards.sort((a, b) => b.createdAt - a.createdAt)
  }
  finally {
    db.close()
  }
}

export async function deleteStoryCard(id: string): Promise<void> {
  const db = await openLocalDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('删除故事卡失败'))
      tx.onabort = () => reject(tx.error ?? new Error('删除故事卡被中止'))
    })
  }
  finally {
    db.close()
  }
}

/**
 * 清空整本本机档案。
 * 用 store.clear() 而不是 deleteDatabase()：其他标签页还开着时删除数据库会被 blocked，
 * 清空记录更可靠，也不会让当前页面拿到失效连接。
 */
export async function clearStoryCards(): Promise<void> {
  const db = await openLocalDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('清空故事卡失败'))
      tx.onabort = () => reject(tx.error ?? new Error('清空故事卡被中止'))
    })
  }
  finally {
    db.close()
  }
}

/**
 * 显式下载档案卡。
 * 只能在用户点击事件里调用；语音/异步路径请先存档案，再让用户来这里点。
 */
export function downloadStoryCard(card: Pick<ArchivedStoryCard, 'dataUrl' | 'createdAt'>) {
  const date = new Date(card.createdAt)
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`
  const link = document.createElement('a')
  link.download = `指尖绘迹-故事卡-${stamp}.png`
  link.href = card.dataUrl
  document.body.appendChild(link)
  link.click()
  link.remove()
}
