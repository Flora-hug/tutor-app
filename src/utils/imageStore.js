// IndexedDB 图片存储：存放题目附带的图片（base64 dataURL），容量远大于 localStorage
// 每张图以 key（如 "q12_1"）索引，题目文本里用 [[IMG:q12_1]] 占位符引用

const DB_NAME = 'tutor_images'
const STORE = 'images'
const DB_VERSION = 1

let dbPromise = null

function openDB() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE) // key 由调用方显式提供
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

// 存一张图，key 为字符串，dataUrl 为 "data:image/png;base64,...."
export async function putImage(key, dataUrl) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(dataUrl, key)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

// 批量存图：entries = [{ key, dataUrl }]
export async function putImages(entries) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    for (const { key, dataUrl } of entries) store.put(dataUrl, key)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

// 取一张图，返回 dataUrl 或 null
export async function getImage(key) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).get(key)
    req.onsuccess = () => resolve(req.result || null)
    req.onerror = () => reject(req.error)
  })
}

// 删除一张图
export async function deleteImage(key) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(key)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

// ===== 跨设备图片同步所需的本地元数据 =====
// 设计：图片字节本身存 GitHub data 分支（images/<key>.<ext>），题目文本仍用
// [[IMG:key]] 占位符；本地用下面这组 localStorage 元数据把 key 解析成 CDN 地址。
// 注意：这里的分支名必须与 githubSync.js 的 BRANCH 保持一致（当前为 'data'）。
const BRANCH = 'data'
const IMG_MAP_KEY = 'bank_images_map_v1'   // { [key]: ext }，供渲染时拼 CDN 地址
const UPLOADED_KEY = 'bank_images_uploaded_v1' // { [key]: true }，已推到 GitHub 的图片

// 图片 key → 扩展名 映射（用于把 [[IMG:key]] 拼成 CDN 链接）
export function loadImageMap() {
  try { return JSON.parse(localStorage.getItem(IMG_MAP_KEY) || '{}') || {} }
  catch { return {} }
}
export function saveImageMap(map) {
  try { localStorage.setItem(IMG_MAP_KEY, JSON.stringify(map || {})) } catch { /* ignore */ }
}

// 已上传到 GitHub 的图片 key 集合（避免每次同步重复上传）
export function loadUploadedSet() {
  try { return JSON.parse(localStorage.getItem(UPLOADED_KEY) || '{}') || {} }
  catch { return {} }
}
export function saveUploadedSet(set) {
  try { localStorage.setItem(UPLOADED_KEY, JSON.stringify(set || {})) } catch { /* ignore */ }
}

// 由 dataURL 的 MIME 推断扩展名
export function dataUrlExt(dataUrl) {
  const m = /data:image\/([a-zA-Z0-9.+-]+)/.exec(dataUrl || '')
  if (!m) return 'png'
  const t = m[1].toLowerCase()
  if (t === 'jpeg') return 'jpg'
  if (t === 'svg+xml') return 'svg'
  return t
}

// 生成 jsDelivr CDN 图片地址（repo 取自同步设置 gh_repo，默认 Flora-hug/tutor-app）
export function imageCdnUrl(key, ext) {
  const repo = (localStorage.getItem('gh_repo') || 'Flora-hug/tutor-app').trim()
  return `https://cdn.jsdelivr.net/gh/${repo}@${BRANCH}/images/${key}.${ext}`
}
