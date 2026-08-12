// 跨设备题库同步：把题库存到 GitHub 仓库的独立 data 分支（bank.json），
// 电脑/手机两端通过 GitHub REST API + 用户自己的 PAT 进行拉取/推送合并。
//
// 设计要点：
// - 数据存在 data 分支而非 main，避免每次同步触发 Pages 重建。
// - 合并主键用题目指纹（questionFingerprint），因为 id 是设备内自增、跨设备不可靠。
// - 每题带 updatedAt，合并时后写覆盖（last-write-wins）。
// - 删除用 deleted 集合（fp→时间戳）传播，实现跨设备删。
// - 同步为「打开 app / 手动点按钮」触发，非实时；单用户足够。

import {
  loadQuestions,
  saveQuestions,
  loadDeleted,
  questionFingerprint,
} from './storage.js'
import {
  getImage,
  loadImageMap,
  saveImageMap,
  loadUploadedSet,
  saveUploadedSet,
  dataUrlExt,
} from './imageStore.js'

const API = 'https://api.github.com'
const BRANCH = 'data'
const PATH = 'bank.json'
const DEFAULT_REPO = 'Flora-hug/tutor-app'

function cfg() {
  return {
    repo: (localStorage.getItem('gh_repo') || DEFAULT_REPO).trim(),
    pat: (localStorage.getItem('gh_pat') || '').trim(),
    enabled: localStorage.getItem('gh_sync_enabled') === '1',
    publicRead: localStorage.getItem('gh_public_read') === '1',
  }
}

// 构造 GitHub API 请求头：pat 为空时省略 Authorization，公开仓库允许匿名 GET。
function headers(pat) {
  const h = {
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  }
  if (pat) h.Authorization = `Bearer ${pat}`
  return h
}

// UTF-8 安全的 base64 编解码（GitHub 内容是 UTF-8 字节的 base64）
function b64encode(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin)
}
function b64decode(b64) {
  const bin = atob((b64 || '').replace(/\s/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder('utf-8').decode(bytes)
}

// 确保 data 分支存在（不存在则从默认分支创建）
async function ensureBranch(repo, pat) {
  const head = await fetch(`${API}/repos/${repo}/branches/${BRANCH}`, { headers: headers(pat) })
  if (head.ok) return
  // 取默认分支的提交 SHA
  const infoRes = await fetch(`${API}/repos/${repo}`, { headers: headers(pat) })
  if (!infoRes.ok) throw new Error(`仓库不存在或无权限：${infoRes.status}`)
  const info = await infoRes.json()
  const base = info.default_branch || 'main'
  const baseRes = await fetch(`${API}/repos/${repo}/branches/${base}`, { headers: headers(pat) })
  const baseJson = await baseRes.json()
  const createRes = await fetch(`${API}/repos/${repo}/git/refs`, {
    method: 'POST',
    headers: headers(pat),
    body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: baseJson.commit.sha }),
  })
  if (!createRes.ok) throw new Error(`创建 data 分支失败：${createRes.status}`)
}

// 拉取 bank.json，返回 { content, sha }；文件不存在返回 { content:null, sha:null }
async function pullBank(repo, pat) {
  const res = await fetch(`${API}/repos/${repo}/contents/${PATH}?ref=${BRANCH}`, {
    headers: headers(pat),
  })
  if (res.status === 404) return { content: null, sha: null }
  if (!res.ok) throw new Error(`拉取失败：${res.status}`)
  const data = await res.json()
  const text = b64decode(data.content)
  return { content: JSON.parse(text), sha: data.sha }
}

// ===== Git Data API（用于提交图片等大文件，绕过 Contents API 的 1MB 单文件上限）=====
// 一次同步把 bank.json 和「本次需要上传的图片」放进同一个 commit，避免自分片冲突。

// 读取 data 分支当前头指针的 commit sha（分支不存在返回 null）
async function getRef(repo, pat) {
  const res = await fetch(`${API}/repos/${repo}/git/refs/heads/${BRANCH}`, { headers: headers(pat) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`读取分支失败：${res.status}`)
  return (await res.json()).object.sha
}

// 创建一个 blob（文件内容），返回 sha。contentB64 为字节的 base64。
async function createBlob(repo, pat, contentB64) {
  const res = await fetch(`${API}/repos/${repo}/git/blobs`, {
    method: 'POST',
    headers: headers(pat),
    body: JSON.stringify({ content: contentB64, encoding: 'base64' }),
  })
  if (!res.ok) throw new Error(`上传文件失败：${res.status}`)
  return (await res.json()).sha
}

// 基于 baseTree 创建一个新 tree，entries 为要新增/覆盖的文件
async function createTree(repo, pat, baseTree, entries) {
  const res = await fetch(`${API}/repos/${repo}/git/trees`, {
    method: 'POST',
    headers: headers(pat),
    body: JSON.stringify({ base_tree: baseTree, tree: entries }),
  })
  if (!res.ok) throw new Error(`构建文件树失败：${res.status}`)
  return (await res.json()).sha
}

// 创建 commit
async function createCommit(repo, pat, message, tree, parents) {
  const res = await fetch(`${API}/repos/${repo}/git/commits`, {
    method: 'POST',
    headers: headers(pat),
    body: JSON.stringify({ message, tree, parents }),
  })
  if (!res.ok) throw new Error(`提交失败：${res.status}`)
  return (await res.json()).sha
}

// 把分支头指针指向新的 commit sha
async function updateRef(repo, pat, commitSha) {
  const res = await fetch(`${API}/repos/${repo}/git/refs/heads/${BRANCH}`, {
    method: 'PATCH',
    headers: headers(pat),
    body: JSON.stringify({ sha: commitSha }),
  })
  if (!res.ok) throw new Error(`更新分支失败：${res.status}`)
}

// 合并两端题库：按指纹合并，updatedAt 后写覆盖；应用 deleted 集合。
export function mergeBanks(localQuestions, remoteContent, localDeleted) {
  const remote = remoteContent || { questions: [], deleted: {} }
  const map = new Map()

  const feed = (q) => {
    const fp = questionFingerprint(q.text)
    const ts = q.updatedAt || 0
    const existing = map.get(fp)
    if (!existing || ts > existing.updatedAt) {
      map.set(fp, { q, updatedAt: ts })
    }
  }
  ;(remote.questions || []).forEach(feed)
  ;(localQuestions || []).forEach(feed)

  // 合并 deleted 集合（取较新时间戳）
  const deleted = { ...(remote.deleted || {}) }
  Object.entries(localDeleted || {}).forEach(([fp, t]) => {
    if (!deleted[fp] || t > deleted[fp]) deleted[fp] = t
  })

  const questions = []
  let nextId = 1
  for (const [fp, { q, updatedAt }] of map) {
    const delTime = deleted[fp] || 0
    // 只有真正存在删除记录（delTime > 0）且更新时间不晚于删除时间时才视为已删除；
    // 否则会把没有 updatedAt 的老题（如种子库）误判为已删除，导致 sync 推 0 道。
    if (delTime > 0 && updatedAt <= delTime) continue
    questions.push({
      id: nextId++,
      chapter: q.chapter || '未分类',
      text: q.text || '',
      answer: q.answer || '',
      explanation: q.explanation || '',
      updatedAt,
    })
  }

  // 合并图片映射（key → 扩展名）：远程 + 本地已记录，取并集。
  // 真正写入 bank.json 的 images 会在提交时只保留「当前题目引用的」key，避免残留。
  const images = { ...(remote.images || {}) }
  const localImages = loadImageMap()
  Object.keys(localImages).forEach((k) => { if (!images[k]) images[k] = localImages[k] })

  return { questions, deleted, images }
}

// 收集题目（文本/答案/解析）里引用的所有图片 key（[[IMG:key]]）
export function collectImageKeys(questions) {
  const set = new Set()
  const re = /\[\[IMG:([^\]]+)\]\]/g
  for (const q of questions || []) {
    for (const field of [q.text, q.answer, q.explanation]) {
      if (!field) continue
      let m
      while ((m = re.exec(field))) set.add(m[1])
    }
  }
  return [...set]
}

// 完整同步：拉取 → 合并（本地+远程）→ 上传缺失图片+写 bank.json 到同一 commit → 写回本地。
// 并发安全：同一时刻多次调用会共享同一个进行中的同步。
// onProgress(stage, info) 可选回调，用于 UI 实时显示阶段文案。
let _syncInFlight = null
export async function syncBank({ timeoutMs = 0, onProgress } = {}) {
  if (_syncInFlight) return _syncInFlight
  _syncInFlight = (async () => {
    const { repo, pat, enabled } = cfg()
    if (!enabled) throw new Error('未启用同步')
    if (!pat) throw new Error('未填写 GitHub Token')
    const run = (async () => {
      await ensureBranch(repo, pat)
      const { questions, images } = await commitSyncWithRetry(repo, pat, onProgress)
      saveImageMap(images)
      saveQuestions(questions)
      return { ok: true, count: questions.length }
    })()
    if (!timeoutMs || timeoutMs <= 0) return run()
    // 超时兜底：即便内部卡住也给出明确提示，避免无尽转圈
    let timer
    const t = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`同步超时（已超过 ${Math.round(timeoutMs / 1000)}s 未完成），请检查网络后重试`)), timeoutMs)
    })
    try {
      return await Promise.race([run, t])
    } finally {
      clearTimeout(timer)
    }
  })()
  try {
    return await _syncInFlight
  } finally {
    _syncInFlight = null
  }
}

// 把一组任务按并发上限并行执行（保持输入顺序输出）
async function parallelLimit(items, limit, fn) {
  const results = new Array(items.length)
  let idx = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const i = idx++
      if (i >= items.length) return
      results[i] = await fn(items[i], i)
    }
  })
  await Promise.all(workers)
  return results
}

// 提交，遇分支冲突（别的设备抢先提交）自动重拉重合并再提交；连续最多 4 次。
async function commitSyncWithRetry(repo, pat, onProgress) {
  const MAX = 4
  for (let attempt = 0; attempt < MAX; attempt++) {
    try {
      return await commitSyncOnce(repo, pat, onProgress)
    } catch (err) {
      const msg = (err && err.message) || ''
      // 分支被别的同步抢先更新（ref 不是 fast-forward）→ 整体重试
      if (/分支|ref|fast.?forward|409|422|更新分支/.test(msg)) continue
      throw err
    }
  }
  throw new Error(`同步冲突，已重试 ${MAX} 次仍失败，请稍后再试`)
}

// 单次提交：把 bank.json 与「本次需要的图片」放进同一个 commit。
async function commitSyncOnce(repo, pat, onProgress) {
  const report = (stage, info) => { try { onProgress && onProgress(stage, info) } catch { /* ignore */ } }
  const head = await getRef(repo, pat)
  if (!head) {
    await ensureBranch(repo, pat)
    const h = await getRef(repo, pat)
    if (!h) throw new Error('无法获取 data 分支头指针')
    return commitSyncOnce(repo, pat, onProgress)
  }
  // 当前头指针对应的 tree（作为 base_tree，保留分支上已有的其他文件）
  const commitRes = await fetch(`${API}/repos/${repo}/git/commits/${head}`, { headers: headers(pat) })
  if (!commitRes.ok) throw new Error(`读取提交失败：${commitRes.status}`)
  const baseTree = (await commitRes.json()).tree.sha

  // 拉取当前 bank.json（文本），与本地合并
  const pulled = await pullBank(repo, pat)
  const local = loadQuestions()
  const localDeleted = loadDeleted()
  const merged = mergeBanks(local, pulled.content, localDeleted)

  // 只保留「当前题目引用到的」图片进入 images 映射，避免残留
  const referenced = collectImageKeys(merged.questions)
  const images = {}
  referenced.forEach((k) => { if (merged.images[k]) images[k] = merged.images[k] })

  // bank.json 自身的 blob
  const record = {
    version: 1,
    updatedAt: Date.now(),
    questions: merged.questions,
    deleted: merged.deleted,
    images,
  }
  report('bank-blob', { count: merged.questions.length })
  const bankBlob = await createBlob(repo, pat, b64encode(JSON.stringify(record, null, 2)))

  // 需要上传的图片：被引用、且本地有、且尚未上传过的
  const uploaded = loadUploadedSet()
  const toUpload = []
  for (const key of referenced) {
    if (uploaded[key] || images[key]) continue // 已在云端（或本次已登记）
    const dataUrl = await getImage(key)
    if (!dataUrl) continue // 本地图片缺失（理论上不会发生），跳过，渲染时会显示缺失
    const ext = dataUrlExt(dataUrl)
    const b64 = dataUrl.split(',')[1]
    toUpload.push({ key, ext, b64 })
    images[key] = ext // 先登记，这样后续即便上传中断，下次跳过
  }

  report('images-start', { total: toUpload.length })
  // 并行上传（每批最多 4 张同时），并把每张上传完的 key 立即写回 uploaded 集合
  // —— 这样下次同步或中途断网都知道哪些已经上去了，不会重传。
  const treeEntries = [{ path: PATH, mode: '100644', type: 'blob', sha: bankBlob }]
  let done = 0
  await parallelLimit(toUpload, 4, async ({ key, ext, b64 }) => {
    const blobSha = await createBlob(repo, pat, b64)
    treeEntries.push({ path: `images/${key}.${ext}`, mode: '100644', type: 'blob', sha: blobSha })
    uploaded[key] = true
    saveUploadedSet(uploaded)
    done++
    report('images-progress', { done, total: toUpload.length })
  })
  report('images-done', { done, total: toUpload.length })

  report('commit', {})
  const treeSha = await createTree(repo, pat, baseTree, treeEntries)
  const commitSha = await createCommit(repo, pat, `sync bank ${new Date().toISOString()}`, treeSha, [head])
  await updateRef(repo, pat, commitSha)
  report('done', {})
  return { questions: merged.questions, images }
}

// 启动时拉取并合并（同样会补传缺失图片，保证双向一致）。
export async function pullOnly() {
  const { repo, pat, enabled } = cfg()
  if (!enabled || !pat) return { ok: false, skipped: true }
  const r = await syncBank()
  return { ok: r.ok, count: r.count }
}

// 公开只读拉取：无需 PAT，从公开仓库匿名 GET bank.json，合并到本地，**不写回**。
// 适用于同事/家人/第二台设备：打开 App 即自动拉到完整题库；改动不会推上去。
// GitHub 对公开仓库的读操作免认证（每小时 60 次/IP，普通使用足够）。
// 默认开启（localStorage 里没有 gh_public_read 或值为 '1' 都执行）；仅显式置 '0' 才跳过。
export async function pullPublic() {
  const { repo } = cfg()
  const flag = localStorage.getItem('gh_public_read')
  if (flag === '0') return { ok: false, skipped: true }
  const pulled = await pullBank(repo, '') // pat 留空 → 走匿名 GET
  if (!pulled.content) return { ok: false, reason: '云端暂无题库（首次需要 Token 同步过一次）' }
  const local = loadQuestions()
  const localDeleted = loadDeleted()
  const merged = mergeBanks(local, pulled.content, localDeleted)
  saveImageMap(merged.images)
  saveQuestions(merged.questions)
  return { ok: true, count: merged.questions.length }
}

// 防抖自动同步：在任何「导入/删除题目」操作之后调用，无需用户再去点同步按钮。
// 多次连续改动（如一次导入几百道）会合并成一次网络请求；失败静默忽略，
// 下次打开 App 或手动点同步时仍会补推。
let _syncTimer = null
export function scheduleSync(delay = 1200) {
  if (localStorage.getItem('gh_sync_enabled') !== '1') return
  if (!localStorage.getItem('gh_pat')) return
  if (_syncTimer) clearTimeout(_syncTimer)
  _syncTimer = setTimeout(() => {
    _syncTimer = null
    // 若已有同步在跑，跳过本次（syncBank 内部并发保护也会合并）
    if (_syncInFlight) return
    syncBank().catch(() => {
      /* 离线 / Token 失效等静默忽略，下次同步补推 */
    })
  }, delay)
}
