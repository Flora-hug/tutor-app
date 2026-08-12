import { useState } from 'react'
import mammoth from 'mammoth/mammoth.browser'
import { parseQuestionsFromText, htmlToTextWithImageTokens } from '../utils/parseQuestions.js'
import { classifyQuestions } from '../utils/deepseek.js'
import { classifyByKeyword } from '../utils/keywords.js'
import { addQuestionsBatch, buildFingerprintSet, questionFingerprint } from '../utils/storage.js'
import { putImages } from '../utils/imageStore.js'
import Icon from './Icon.jsx'

const MAX_PREVIEW = 5

export default function WordImport({ questions, onImport }) {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState('idle') // idle|parsing|classifying|preview|saving|done|error
  const [statusMsg, setStatusMsg] = useState('')
  const [parsed, setParsed] = useState([])
  const [pendingImages, setPendingImages] = useState([])
  const [imgCount, setImgCount] = useState(0)
  const [error, setError] = useState('')
  const [fileErrors, setFileErrors] = useState([])
  const [dupCount, setDupCount] = useState(0) // 本次被跳过的重复题数量 // 跳过的文件记录
  const [kwFallback, setKwFallback] = useState(0) // 关键词兜底归类的题目数

  // ─── 单个文件处理（返回 { items, images }）───
  async function processOneFile(file, fileLabel) {
    if (!file.name.toLowerCase().endsWith('.docx')) {
      throw new Error(`${fileLabel}：不支持 .doc 格式，请另存为 .docx`)
    }
    const importId = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
    const imgMap = []
    let n = 0
    const options = {
      convertImage: mammoth.images.imgElement((image) =>
        image.read('base64').then((b64) => {
          n += 1
          imgMap.push({ token: `[[IMG:${n}]]`, dataUrl: `data:${image.contentType || 'image/png'};base64,${b64}` })
          return { alt: `[[IMG:${n}]]`, src: '' }
        })
      ),
    }
    const arrayBuffer = await file.arrayBuffer()
    const { value: html } = await mammoth.convertToHtml({ arrayBuffer }, options)
    const rawText = htmlToTextWithImageTokens(html).trim()
    if (!rawText) throw new Error(`${fileLabel}：文档内容为空`)

    const items = parseQuestionsFromText(rawText)
    if (!items.length) throw new Error(`${fileLabel}：未识别到题目（请确认包含题号和答案标记）`)

    // 改写占位符 key，收集本文件用到的图片
    const tokenToKey = new Map()
    const imgToStore = []
    imgMap.forEach((m) => {
      const num = m.token.match(/\d+/)[0]
      const key = `${importId}_${num}`
      tokenToKey.set(m.token, key)
      imgToStore.push({ key, dataUrl: m.dataUrl })
    })
    const used = new Set()
    const rw = (s) => s.replace(/\[\[IMG:\d+\]\]/g, (tok) => {
      const k = tokenToKey.get(tok); if (!k) return ''; used.add(k); return `[[IMG:${k}]]`
    })
    for (const it of items) { it.text = rw(it.text); it.answer = rw(it.answer); it.explanation = rw(it.explanation) }
    const images = imgToStore.filter((x) => used.has(x.key))
    return { items, images }
  }

  // ─── 主处理入口（支持多文件）───
  async function handleFile(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return

    setError('')
    setFileErrors([])
    setParsed([])
    setPendingImages([])
    setImgCount(0)
    setStatus('parsing')

    const allItems = []
    const allImages = []
    const skipped = []

    for (let i = 0; i < files.length; i++) {
      const f = files[i]
      const label = files.length > 1 ? `[${i + 1}/${files.length}] ${f.name}` : f.name
      setStatusMsg(`正在读取 ${label}…`)
      try {
        const { items, images } = await processOneFile(f, f.name)
        allItems.push(...items)
        allImages.push(...images)
      } catch (err) {
        skipped.push(`${f.name}：${err?.message || '解析失败'}`)
      }
    }

    if (skipped.length) setFileErrors(skipped)
    if (!allItems.length) {
      setError('所有文件均未能识别到题目。' + (skipped.length ? skipped.join('；') : ''))
      setStatus('error')
      return
    }

    // 合并 AI 分类（全部文件一起跑，减少 API 调用次数）
    const needIdx = allItems.map((q, i) => q.needsClassify ? i : -1).filter(i => i >= 0)
    if (needIdx.length > 0) {
      setStatus('classifying')
      const totalBatches = Math.ceil(needIdx.length / 25)
      setStatusMsg(`共识别 ${allItems.length} 道题，正在判断章节（${totalBatches} 批）…`)
      try {
        const chapters = await classifyQuestions(needIdx.map(i => ({ text: allItems[i].text })))
        needIdx.forEach((origIdx, j) => { allItems[origIdx].chapter = chapters[j] || '待分类' })
      } catch (err) {
        // AI 分类失败（如未配 Key / 网络异常）不中断导入，降级到关键词兜底
        needIdx.forEach((origIdx) => { if (!allItems[origIdx].chapter) allItems[origIdx].chapter = '待分类' })
      }
    }

    // 关键词兜底：凡仍为 空 / 待分类 / 未分类 的题目，用本地词表近似归类（无需 API Key）
    let fallback = 0
    for (const q of allItems) {
      if (!q.chapter || q.chapter === '待分类' || q.chapter === '未分类') {
        const chapter = classifyByKeyword(q.text)
        if (chapter) { q.chapter = chapter; q.needsClassify = false; fallback++ }
      }
    }
    setKwFallback(fallback)

    // 去重：对比现有题库 + 批次内部互查
    const existingFps = buildFingerprintSet(questions)
    let skippedDup = 0
    const uniqueItems = allItems.filter((q) => {
      const fp = questionFingerprint(q.text)
      if (existingFps.has(fp)) { skippedDup++; return false }
      existingFps.add(fp) // 批次内部也去重
      return true
    })
    // 过滤掉被去重的题目对应的图片（只保留留下来的题目里引用的图）
    const usedImgKeys = new Set(
      uniqueItems.flatMap((q) =>
        (q.text + q.answer + q.explanation).match(/\[\[IMG:([^\]]+)\]\]/g)?.map((m) => m.slice(6, -2)) || []
      )
    )
    const filteredImages = allImages.filter((img) => usedImgKeys.has(img.key))

    setParsed(uniqueItems)
    setPendingImages(filteredImages)
    setImgCount(filteredImages.length)
    setDupCount(skippedDup)
    setStatus('preview')
    setStatusMsg('')
  }

  async function handleConfirm() {
    setStatus('saving')
    setStatusMsg('正在保存题目和图片…')
    try {
      if (pendingImages.length) await putImages(pendingImages.map(({ key, dataUrl }) => ({ key, dataUrl })))
    } catch (err) {
      setError('图片保存失败：' + (err?.message || '') + '（题目仍会导入，图片可能无法显示）')
    }
    const next = addQuestionsBatch(questions, parsed.map((q) => ({
      chapter: q.chapter || '未分类', text: q.text,
      answer: q.answer || '（无）', explanation: q.explanation || '',
    })))
    onImport(next)
    const count = parsed.length, imgs = pendingImages.length
    setParsed([]); setPendingImages([])
    setStatus('done')
    setStatusMsg(`成功导入 ${count} 道题目${imgs ? `，含 ${imgs} 张图片` : ''}！`)
  }

  function handleReset() {
    setParsed([]); setPendingImages([]); setImgCount(0)
    setStatus('idle'); setStatusMsg(''); setError(''); setFileErrors([]); setDupCount(0); setKwFallback(0)
  }

  const busy = status === 'parsing' || status === 'classifying' || status === 'saving'

  return (
    <div className="card">
      <div
        className="card-title"
        style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', marginBottom: open ? 12 : 0 }}
        onClick={() => setOpen(o => !o)}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icon name="upload" size={16} />
          Word 批量导入题目
        </span>
        <span style={{ color: '#8a94a6', fontWeight: 'normal', fontSize: 13 }}>{open ? '收起 ▲' : '展开 ▼'}</span>
      </div>

      {open && (
        <div>
          <p style={{ fontSize: 12, color: '#8a94a6', lineHeight: 1.6, marginBottom: 10 }}>
            支持同时选多份 .docx，自动识别题号、答案、解析和图片，章节由 AI 判断。
          </p>

          {status !== 'done' && (
            <label
              className="btn btn-outline"
              style={{ display: 'inline-block', cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}
            >
              {busy ? '处理中…' : '选择 Word 文件（可多选）'}
              <input type="file" accept=".docx" multiple style={{ display: 'none' }} onChange={handleFile} disabled={busy} />
            </label>
          )}

          {busy && <div className="notice notice-progress" style={{ marginTop: 10 }}>{statusMsg}</div>}
          {error && <div className="notice notice-error" style={{ marginTop: 10 }}>{error}</div>}
          {fileErrors.length > 0 && (
            <div className="notice notice-error" style={{ marginTop: 6, fontSize: 12 }}>
              以下文件被跳过：{fileErrors.join('；')}
            </div>
          )}

          {status === 'done' && (
            <div>
              <div className="notice" style={{ background: '#eafaf1', border: '1px solid #a9dfbf', color: '#1a7a3a', marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Icon name="check-circle" size={14} />
                {statusMsg}
              </div>
              <button className="btn btn-outline btn-small" style={{ marginTop: 10 }} onClick={handleReset}>
                再导入一批
              </button>
            </div>
          )}

          {status === 'preview' && parsed.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="notice notice-info">
                识别到 <b>{parsed.length}</b> 道题目{imgCount ? <>、<b>{imgCount}</b> 张图片</> : ''}
                {dupCount > 0 && <>，已跳过 <b>{dupCount}</b> 道重复题</>}
                {kwFallback > 0 && <>，其中 <b>{kwFallback}</b> 道由关键词自动归类</>}，预览前 {Math.min(MAX_PREVIEW, parsed.length)} 条：
              </div>
              {parsed.slice(0, MAX_PREVIEW).map((q, i) => {
                const imgs = (q.text.match(/\[\[IMG:[^\]]+\]\]/g) || []).length
                const plainText = q.text.replace(/\[\[IMG:[^\]]+\]\]/g, '').trim()
                return (
                  <div className="q-item" key={i}>
                    <span className="q-chapter">{q.chapter || '待分类'}</span>
                    <div className="q-text" style={{ fontSize: 13 }}>
                      {plainText.slice(0, 80)}{plainText.length > 80 ? '…' : ''}
                      {imgs > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#5b7cfa', marginLeft: 6 }}><Icon name="image" size={12} />×{imgs}</span>}
                    </div>
                    {q.answer && <div className="q-answer"><b>答案：</b>{q.answer.slice(0, 60)}</div>}
                  </div>
                )
              })}
              {parsed.length > MAX_PREVIEW && <div className="result-hint">…还有 {parsed.length - MAX_PREVIEW} 道题</div>}
              <div className="btn-row" style={{ marginTop: 12 }}>
                <button className="btn btn-primary" onClick={handleConfirm}>确认导入全部 {parsed.length} 道</button>
                <button className="btn btn-outline" onClick={handleReset}>取消</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
