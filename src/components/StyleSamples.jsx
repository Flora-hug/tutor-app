import { useState, useEffect } from 'react'
import { loadSamples, addSample, deleteSample } from '../utils/storage.js'
import Icon from './Icon.jsx'

/**
 * 可复用的“风格范例”管理组件。
 * props:
 *   storageKey - localStorage 键（feedback_samples / speech_samples）
 *   title      - 显示标题
 *   placeholder- 输入框占位提示
 *   onChange   - 范例变化时回调，把最新范例数组传给父组件
 */
export default function StyleSamples({ storageKey, title, placeholder, onChange }) {
  const [samples, setSamples] = useState([])
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    const s = loadSamples(storageKey)
    setSamples(s)
    onChange?.(s)
    // 首次若无范例，自动展开引导用户填写
    if (s.length === 0) setOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  function handleAdd() {
    if (!draft.trim()) return
    const next = addSample(storageKey, samples, draft)
    setSamples(next)
    setDraft('')
    onChange?.(next)
  }

  function handleDelete(id) {
    const next = deleteSample(storageKey, samples, id)
    setSamples(next)
    onChange?.(next)
  }

  return (
    <div className="card">
      <div
        className="card-title"
        style={{ cursor: 'pointer', marginBottom: open ? 12 : 0, display: 'flex', justifyContent: 'space-between' }}
        onClick={() => setOpen((o) => !o)}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icon name="palette" size={16} />
          {title}
          {samples.length > 0 ? (
            <span style={{ color: '#1a9d55', fontWeight: 'normal', marginLeft: 8, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Icon name="check" size={11} />
              已设置 {samples.length} 段
            </span>
          ) : (
            <span style={{ color: '#8a94a6', fontWeight: 'normal', marginLeft: 8, fontSize: 12 }}>
              未设置，用默认风格
            </span>
          )}
        </span>
        <span style={{ color: '#8a94a6' }}>{open ? '收起 ▲' : '展开 ▼'}</span>
      </div>

      {open && (
        <div>
          <p style={{ fontSize: 12, color: '#8a94a6', lineHeight: 1.6, marginBottom: 10 }}>
            粘贴一段你自己写过的内容，AI 会模仿你的语气、用词和结构来生成。可添加多段。
          </p>

          {samples.map((s, i) => (
            <div className="q-item" key={s.id}>
              <button className="q-delete" title="删除" onClick={() => handleDelete(s.id)}>
                <Icon name="x" size={12} />
              </button>
              <span className="q-chapter">范例 {i + 1}</span>
              <div className="q-text" style={{ whiteSpace: 'pre-wrap' }}>{s.text}</div>
            </div>
          ))}

          <div className="field" style={{ marginTop: 6 }}>
            <textarea
              placeholder={placeholder}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </div>
          <button className="btn btn-primary btn-small" onClick={handleAdd} disabled={!draft.trim()} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icon name="plus" size={13} />
            保存这段范例
          </button>
        </div>
      )}
    </div>
  )
}
