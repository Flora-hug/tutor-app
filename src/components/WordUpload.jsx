import { useState } from 'react'
import mammoth from 'mammoth/mammoth.browser'
import { generateLessonPlan } from '../utils/deepseek.js'
import StyleSamples from './StyleSamples.jsx'
import Icon from './Icon.jsx'

export default function WordUpload() {
  const [studentName, setStudentName] = useState('')
  const [grade, setGrade] = useState('')
  const [fileName, setFileName] = useState('')
  const [docText, setDocText] = useState('')
  const [speechSamples, setSpeechSamples] = useState([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null) // { plan, speech }
  const [copied, setCopied] = useState(false)

  // 解析 docx → 纯文本
  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setResult(null)

    if (!file.name.toLowerCase().endsWith('.docx')) {
      setError('请上传 .docx 格式的 Word 文件（老版 .doc 不支持）。')
      return
    }

    try {
      const arrayBuffer = await file.arrayBuffer()
      const { value } = await mammoth.extractRawText({ arrayBuffer })
      const text = (value || '').trim()
      if (!text) {
        setError('没有从文档里提取到文字，请检查文件内容。')
        return
      }
      setDocText(text)
      setFileName(file.name)
    } catch (err) {
      console.error(err)
      setError('解析文档失败：' + (err?.message || '未知错误'))
    }
  }

  // 调用 AI 备课
  async function handleGenerate() {
    if (!docText) {
      setError('请先上传一份 .docx 教学资料。')
      return
    }
    setError('')
    setLoading(true)
    setResult(null)
    try {
      const res = await generateLessonPlan({ studentName, grade, docText, speechSamples })
      setResult(res)
    } catch (err) {
      setError(err?.message || 'AI 调用失败，请重试。')
    } finally {
      setLoading(false)
    }
  }

  // 复制家长话术
  async function handleCopy() {
    if (!result?.speech) return
    try {
      await navigator.clipboard.writeText(result.speech)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('复制失败，请手动选中文本复制。')
    }
  }

  return (
    <div>
      <StyleSamples
        storageKey="speech_samples"
        title="我的家长话术风格范例"
        placeholder="粘贴一段你以前发给家长的话术，例如：X 家长您好，今天我们主要复习了……"
        onChange={setSpeechSamples}
      />

      <div className="card">
        <div className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icon name="upload" size={18} />
          上传资料，AI 帮你备课
        </div>

        <div className="field">
          <label>学生姓名</label>
          <input
            type="text"
            placeholder="如：小明"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
          />
        </div>
        <div className="field">
          <label>年级</label>
          <input
            type="text"
            placeholder="如：初二 / 小学五年级"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
          />
        </div>

        <label className="btn btn-outline btn-small" style={{ display: 'inline-block' }}>
          选择 Word 文件（.docx）
          <input
            type="file"
            accept=".docx"
            style={{ display: 'none' }}
            onChange={handleFile}
          />
        </label>
        {fileName && <div className="file-hint">已选择：{fileName}</div>}

        <button
          className="btn btn-primary"
          style={{ marginTop: 14 }}
          onClick={handleGenerate}
          disabled={loading}
        >
          {loading ? 'AI 生成中…' : '生成备课方案'}
        </button>

        {error && <div className="notice notice-error" style={{ marginTop: 12 }}>{error}</div>}
      </div>

      {result && (
        <div className="card">
          <div className="ai-card">
            <h4>备课重点</h4>
            <p>{result.plan}</p>
          </div>
          <div className="ai-card">
            <h4>
              家长话术
              <button className="btn btn-outline btn-small" onClick={handleCopy} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {copied ? <><Icon name="check" size={12} /> 已复制</> : '复制'}
              </button>
            </h4>
            <p>{result.speech}</p>
          </div>
        </div>
      )}
    </div>
  )
}
