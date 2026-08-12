import { useState } from 'react'
import { generateFeedback } from '../utils/deepseek.js'
import StyleSamples from './StyleSamples.jsx'
import Icon from './Icon.jsx'

export default function FeedbackTab() {
  const [studentName, setStudentName] = useState('')
  const [homework, setHomework] = useState(3)
  const [focus, setFocus] = useState(3)
  const [note, setNote] = useState('')
  const [feedbackSamples, setFeedbackSamples] = useState([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState('')
  const [copied, setCopied] = useState(false)

  async function handleGenerate() {
    setError('')
    setLoading(true)
    setResult('')
    try {
      const text = await generateFeedback({ studentName, homework, focus, note, feedbackSamples })
      setResult(text)
    } catch (err) {
      setError(err?.message || 'AI 调用失败，请重试。')
    } finally {
      setLoading(false)
    }
  }

  async function handleCopy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('复制失败，请手动选中文本复制。')
    }
  }

  return (
    <div>
      <StyleSamples
        storageKey="feedback_samples"
        title="我的反馈风格范例"
        placeholder="粘贴一段你以前写过的课后反馈，例如：今天小明状态不错，口算练习明显比上周熟练了……"
        onChange={setFeedbackSamples}
      />

      <div className="card">
        <div className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icon name="wand" size={18} />
          生成课后反馈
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
          <label>作业完成度</label>
          <div className="slider-row">
            <input
              type="range"
              min="1"
              max="5"
              value={homework}
              onChange={(e) => setHomework(Number(e.target.value))}
            />
            <span className="slider-value">{homework} / 5</span>
          </div>
        </div>

        <div className="field">
          <label>课堂专注度</label>
          <div className="slider-row">
            <input
              type="range"
              min="1"
              max="5"
              value={focus}
              onChange={(e) => setFocus(Number(e.target.value))}
            />
            <span className="slider-value">{focus} / 5</span>
          </div>
        </div>

        <div className="field">
          <label>补充备注（本节课具体问题）</label>
          <textarea
            placeholder="如：计算粗心，二次函数图像理解还需巩固"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <button className="btn btn-primary" onClick={handleGenerate} disabled={loading}>
          {loading ? 'AI 生成中…' : '生成反馈'}
        </button>

        {error && <div className="notice notice-error" style={{ marginTop: 12 }}>{error}</div>}
      </div>

      {result && (
        <div className="card">
          <div className="ai-card">
            <h4>
              课后反馈
              <button className="btn btn-outline btn-small" onClick={handleCopy} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {copied ? <><Icon name="check" size={12} /> 已复制</> : '复制'}
              </button>
            </h4>
            <p>{result}</p>
          </div>
        </div>
      )}
    </div>
  )
}
