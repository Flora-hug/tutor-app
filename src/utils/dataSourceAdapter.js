// 数据源适配器：把不同来源的题数据统一映射成题库 Question 模型
// 复用 storage.js 的题指纹去重，保证与现有 Word 导入逻辑一致

import { questionFingerprint, buildFingerprintSet } from './storage.js'

// 三种源类型：开放数据集 / 商业API / 自有文件
export const SOURCE_TYPES = {
  open: { label: '开放数据集', sub: 'CC 协议 · 个人自用', tagClass: 'src-tag-open' },
  api: { label: '商业API', sub: '已授权 · 商业API', tagClass: 'src-tag-api' },
  file: { label: '自有文件', sub: '本地文件导入', tagClass: 'src-tag-file' },
}

// 默认字段映射：源中的字段名 → 我们的字段（text/answer/explanation/chapter）
export function normalizeFieldMap(raw) {
  return {
    text: (raw && raw.text) || 'question',
    answer: (raw && raw.answer) || 'answer',
    explanation: (raw && raw.explanation) || 'solution',
    chapter: (raw && raw.chapter) || 'knowledge_points',
  }
}

// 解析上传文件为原始对象数组（支持 .json / .csv）
export function parseFileToRaw(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const content = String(reader.result)
        if (file.name.toLowerCase().endsWith('.json')) {
          const data = JSON.parse(content)
          const arr = Array.isArray(data) ? data : data.questions || data.data || data.items || []
          if (!Array.isArray(arr)) throw new Error('JSON 中没有题目数组')
          resolve(arr)
        } else if (file.name.toLowerCase().endsWith('.csv')) {
          resolve(parseCSV(content))
        } else {
          reject(new Error('仅支持 .json / .csv 文件'))
        }
      } catch (e) {
        reject(new Error('文件解析失败：' + e.message))
      }
    }
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsText(file)
  })
}

// 从 endpoint 拉取（open / api 通用，api 自动带 Authorization）
export async function fetchFromEndpoint(source) {
  const headers = {}
  if (source.type === 'api' && source.apiKey) {
    headers['Authorization'] = 'Bearer ' + source.apiKey
  }
  const res = await fetch(source.endpoint, { headers })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const data = await res.json()
  const arr = Array.isArray(data) ? data : data.questions || data.data || data.items || []
  if (!Array.isArray(arr)) throw new Error('返回数据中没有题目数组')
  return arr
}

// —— 简易 CSV 解析（支持引号包裹与转义双引号）——
function splitCSVLine(line) {
  const out = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"'
        i++
      } else q = !q
    } else if (c === ',' && !q) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out
}

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (!lines.length) return []
  const headers = splitCSVLine(lines[0]).map((h) => h.trim())
  return lines.slice(1).map((line) => {
    const cells = splitCSVLine(line)
    const obj = {}
    headers.forEach((h, i) => {
      obj[h] = (cells[i] ?? '').trim()
    })
    return obj
  })
}

/**
 * 拉取并映射一道同步：
 * - 获取原始数组（file 走本地解析，open/api 走 fetch）
 * - 按字段映射归一化，用题指纹去重
 * - 缺题干/缺答案的题进入 failed 列表（供异常态展示）
 * 返回 { items, failed, dup, total }
 */
export async function syncSource(source, existingQuestions, onProgress) {
  let raw
  if (source.type === 'file') {
    if (!source._file) throw new Error('缺少数据文件')
    raw = await parseFileToRaw(source._file)
  } else {
    raw = await fetchFromEndpoint(source)
  }

  const map = normalizeFieldMap(source.fieldMap)
  const existingFps = buildFingerprintSet(existingQuestions)
  const items = []
  const failed = []
  let dup = 0
  const total = raw.length

  for (let i = 0; i < raw.length; i++) {
    const r = raw[i] || {}
    const text = (r[map.text] ?? '').toString().trim()
    const answer = (r[map.answer] ?? '').toString().trim()
    const explanation = (r[map.explanation] ?? '').toString().trim()
    const chapter = (r[map.chapter] ?? '').toString().trim()

    if (!text) {
      failed.push({ reason: '字段缺失（无题干字段）', text: '', chapter })
      continue
    }
    if (!answer) {
      failed.push({ reason: '字段缺失（无 answer 字段）', text, chapter })
      continue
    }
    const fp = questionFingerprint(text)
    if (existingFps.has(fp)) {
      dup++
      continue
    }
    existingFps.add(fp)
    items.push({ chapter: chapter || '未分类', text, answer, explanation, _level: '高' })
    if (onProgress) onProgress(Math.round(((i + 1) / total) * 100))
  }

  return { items, failed, dup, total }
}
