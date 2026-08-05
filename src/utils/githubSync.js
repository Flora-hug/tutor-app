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

const API = 'https://api.github.com'
const BRANCH = 'data'
const PATH = 'bank.json'
const DEFAULT_REPO = 'Flora-hug/tutor-app'

function cfg() {
  return {
    repo: (localStorage.getItem('gh_repo') || DEFAULT_REPO).trim(),
    pat: (localStorage.getItem('gh_pat') || '').trim(),
    enabled: localStorage.getItem('gh_sync_enabled') === '1',
  }
}

function headers(pat) {
  return {
    Authorization: `Bearer ${pat}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  }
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

// 推送 bank.json；sha 为空表示新建文件。返回新 sha。
async function pushBank(repo, pat, record, sha) {
  const body = {
    message: `sync bank ${new Date().toISOString()}`,
    content: b64encode(JSON.stringify(record, null, 2)),
    branch: BRANCH,
  }
  if (sha) body.sha = sha
  const res = await fetch(`${API}/repos/${repo}/contents/${PATH}`, {
    method: 'PUT',
    headers: headers(pat),
    body: JSON.stringify(body),
  })
  if (res.status === 409) {
    // 内部错误：仅作信号用，不直接外露给用户；外层 pushWithRetry 会处理
    const err = new Error('CONFLICT')
    err.code = 409
    throw err
  }
  if (!res.ok) throw new Error(`推送失败：${res.status}`)
  const data = await res.json()
  return data.content.sha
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
  return { questions, deleted }
}

// 完整同步：拉取 → 合并（本地+远程）→ 推送合并结果 → 写回本地。
// 并发安全：同一时刻多次调用会共享同一个进行中的同步，避免互相把对方挤成 409。
let _syncInFlight = null
export async function syncBank() {
  if (_syncInFlight) return _syncInFlight
  _syncInFlight = (async () => {
    const { repo, pat, enabled } = cfg()
    if (!enabled) throw new Error('未启用同步')
    if (!pat) throw new Error('未填写 GitHub Token')
    await ensureBranch(repo, pat)
    const pulled = await pullBank(repo, pat)
    const local = loadQuestions()
    const localDeleted = loadDeleted()
    const merged = mergeBanks(local, pulled.content, localDeleted)
    const record = { version: 1, updatedAt: Date.now(), questions: merged.questions, deleted: merged.deleted }
    await pushWithRetry(repo, pat, record, pulled.sha)
    saveQuestions(merged.questions)
    return { ok: true, count: merged.questions.length }
  })()
  try {
    return await _syncInFlight
  } finally {
    _syncInFlight = null
  }
}

// 推送，遇 409 冲突自动重拉重合并再推；连续冲突最多 4 次，否则抛清晰错误。
async function pushWithRetry(repo, pat, record, sha) {
  const MAX = 4
  let curSha = sha
  let curRecord = record
  for (let attempt = 0; attempt < MAX; attempt++) {
    try {
      return await pushBank(repo, pat, curRecord, curSha)
    } catch (err) {
      if (err.code !== 409) throw err
      // 重新拉取并合并，确保带上别人刚推上来的改动
      const pulled = await pullBank(repo, pat)
      const local = loadQuestions()
      const localDeleted = loadDeleted()
      const merged = mergeBanks(local, pulled.content, localDeleted)
      curRecord = { version: 1, updatedAt: Date.now(), questions: merged.questions, deleted: merged.deleted }
      curSha = pulled.sha
      saveQuestions(merged.questions)
    }
  }
  throw new Error(`同步冲突，已重试 ${MAX} 次仍失败，请稍后再试`)
}

// 仅从云端拉取并合并到本地（不推送），用于启动时快速获取其他设备的更新。
export async function pullOnly() {
  const { repo, pat, enabled } = cfg()
  if (!enabled || !pat) return { ok: false, skipped: true }
  await ensureBranch(repo, pat)
  const pulled = await pullBank(repo, pat)
  const local = loadQuestions()
  const localDeleted = loadDeleted()
  const merged = mergeBanks(local, pulled.content, localDeleted)
  const record = { version: 1, updatedAt: Date.now(), questions: merged.questions, deleted: merged.deleted }
  // 拉取后也把合并结果推回，保证双向一致（若本地有改动也会一起带上）
  await pushWithRetry(repo, pat, record, pulled.sha)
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
