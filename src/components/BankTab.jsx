import { useState, useEffect, useRef } from 'react'
import {
  loadQuestions,
  addQuestionsBatch,
} from '../utils/storage.js'
import {
  loadSources,
  addSource,
  updateSource,
  deleteSource,
} from '../utils/bankStorage.js'
import {
  SOURCE_TYPES,
  normalizeFieldMap,
  syncSource,
} from '../utils/dataSourceAdapter.js'
import { syncBank, scheduleSync } from '../utils/githubSync.js'
import Icon from './Icon.jsx'

const TYPE_OPTIONS = [
  { key: 'open', label: '开放数据集' },
  { key: 'api', label: '商业API' },
  { key: 'file', label: '自有文件' },
]

const MY_FIELDS = [
  { key: 'text', label: '题干' },
  { key: 'answer', label: '答案' },
  { key: 'explanation', label: '解析' },
  { key: 'chapter', label: '章节/知识点' },
]

function defaultMap() {
  return { text: 'question', answer: 'answer', explanation: 'solution', chapter: 'knowledge_points' }
}

export default function BankTab() {
  const [view, setView] = useState('list') // list | add | sync
  const [sources, setSources] = useState([])
  const [form, setForm] = useState({ name: '', type: 'open', endpoint: '', apiKey: '' })
  const [fieldMap, setFieldMap] = useState(defaultMap())
  const [file, setFile] = useState(null)
  const [agreed, setAgreed] = useState(false)
  const [sync, setSync] = useState(null)
  const fileInputRef = useRef(null)
  const [fileTarget, setFileTarget] = useState(null) // {mode:'add'} | {mode:'resync', sourceId}
  const [cloudSyncing, setCloudSyncing] = useState(false)
  const [cloudMsg, setCloudMsg] = useState(localStorage.getItem('gh_last_sync') ? `上次同步：${localStorage.getItem('gh_last_sync')}` : '')
  const ghEnabled = localStorage.getItem('gh_sync_enabled') === '1'

  async function doCloudSync() {
    setCloudSyncing(true)
    setCloudMsg('同步中…')
    try {
      const r = await syncBank()
      const t = new Date().toLocaleString()
      localStorage.setItem('gh_last_sync', t)
      setCloudMsg(`同步成功，云端共 ${r.count} 道（${t}）`)
    } catch (e) {
      setCloudMsg('同步失败：' + (e?.message || e))
    } finally {
      setCloudSyncing(false)
    }
  }

  useEffect(() => {
    setSources(loadSources())
  }, [])

  // —— 文件选择（新增 / 重新同步 共用）——
  function handleFilePick(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (fileTarget?.mode === 'add') {
      setFile(f)
    } else if (fileTarget?.mode === 'resync') {
      const src = sources.find((s) => s.id === fileTarget.sourceId)
      if (src) runSync({ ...src, _file: f })
    }
    setFileTarget(null)
  }

  function pickFile(mode, sourceId) {
    setFileTarget(mode === 'resync' ? { mode, sourceId } : { mode })
    fileInputRef.current?.click()
  }

  // —— 运行一次同步 ——
  async function runSync(sourceLike) {
    setView('sync')
    setSync({ source: sourceLike, status: 'fetching', progress: 8, items: [], failed: [], dup: 0, total: 0, error: '' })
    try {
      const result = await syncSource(
        sourceLike,
        loadQuestions(),
        (p) => setSync((s) => (s ? { ...s, progress: Math.max(s.progress, 10 + p * 0.9) } : s))
      )
      setSync({ source: sourceLike, status: 'done', progress: 100, ...result, error: '' })
    } catch (err) {
      setSync({
        source: sourceLike,
        status: 'failed',
        progress: 0,
        items: [],
        failed: [],
        dup: 0,
        total: 0,
        error: err?.message || '同步失败',
      })
    }
  }

  function handleSaveAndSync() {
    if (!form.name.trim()) return
    if (form.type !== 'file' && !form.endpoint.trim()) return
    if (form.type === 'file' && !file) return
    if (!agreed) return
    const sourceLike = {
      name: form.name.trim(),
      type: form.type,
      endpoint: form.endpoint.trim(),
      apiKey: form.apiKey.trim(),
      fieldMap: normalizeFieldMap(fieldMap),
      _file: form.type === 'file' ? file : undefined,
    }
    runSync(sourceLike)
  }

  // —— 确认入库 ——
  function handleConfirm() {
    if (!sync || sync.status !== 'done' || !sync.items.length) {
      setSync(null)
      setView('list')
      return
    }
    addQuestionsBatch(loadQuestions(), sync.items)
    const now = new Date().toISOString().slice(0, 10)
    if (sync.source.id) {
      setSources((s) => updateSource(s, sync.source.id, { count: (sync.source.count || 0) + sync.items.length, lastSync: now }))
    } else {
      const { _file, ...rest } = sync.source
      setSources((s) => addSource(s, { ...rest, count: sync.items.length, lastSync: now }))
    }
    setSync(null)
    setView('list')
    scheduleSync() // 数据源批量入库后自动推到 GitHub
  }

  function handleDelete(id) {
    if (!window.confirm('确定删除该数据源配置？（已入库的题目不受影响）')) return
    setSources((s) => deleteSource(s, id))
  }

  // ===== 视图：数据源列表 =====
  function renderList() {
    return (
      <div>
        {ghEnabled && (
          <div className="card gh-sync-card">
            <div className="gh-sync-row">
              <span className="gh-sync-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Icon name="cloud" size={14} />
                云端同步
              </span>
              <button
                className="btn btn-primary btn-small"
                disabled={cloudSyncing}
                onClick={doCloudSync}
              >
                {cloudSyncing ? '同步中…' : '立即同步'}
              </button>
            </div>
            {cloudMsg && <div className="gh-sync-sub">{cloudMsg}</div>}
          </div>
        )}

        <div className="card">
          <p style={{ fontSize: 13, color: '#5a6473', lineHeight: 1.6 }}>
            把题库扩充建立在合规授权源上：开放数据集、授权 API、你自己的文件，都能一键接入并自动去重。
          </p>
        </div>

        <div style={{ fontSize: 13, fontWeight: 600, color: '#8a94a6', margin: '4px 0 8px' }}>
          已接入来源 · {sources.length}
        </div>

        {sources.length === 0 ? (
          <div className="card">
            <div className="empty">还没有接入任何数据源，点下方按钮新增一个吧</div>
          </div>
        ) : (
          sources.map((s) => {
            const t = SOURCE_TYPES[s.type] || SOURCE_TYPES.open
            return (
              <div className="card" key={s.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>{s.name}</span>
                  <span className={`src-tag ${t.tagClass}`}>{t.label}</span>
                </div>
                <div style={{ fontSize: 12, color: '#8a94a6', marginTop: 6 }}>{t.sub}</div>
                <div style={{ fontSize: 12, color: '#8a94a6', marginTop: 2 }}>
                  题目 {s.count || 0} 道 · 上次同步 {s.lastSync || '从未'}
                </div>
                <div className="btn-row" style={{ marginTop: 12 }}>
                  <button
                    className="btn btn-primary btn-small"
                    onClick={() => {
                      if (s.type === 'file') pickFile('resync', s.id)
                      else runSync(s)
                    }}
                  >
                    同步
                  </button>
                  <button className="btn btn-outline btn-small" onClick={() => handleDelete(s.id)}>
                    删除
                  </button>
                </div>
              </div>
            )
          })
        )}

        <button
          className="btn btn-primary"
          onClick={() => {
            setForm({ name: '', type: 'open', endpoint: '', apiKey: '' })
            setFieldMap(defaultMap())
            setFile(null)
            setAgreed(false)
            setView('add')
          }}
        >
          + 新增数据源
        </button>

        <div className="empty" style={{ marginTop: 8, fontSize: 12 }}>
          所有来源仅用于个人备课，不会对外分发。
        </div>
      </div>
    )
  }

  // ===== 视图：新增数据源 =====
  function renderAdd() {
    const isFile = form.type === 'file'
    const canSave = form.name.trim() && (isFile ? file : form.endpoint.trim()) && agreed
    return (
      <div>
        <button className="back-link" onClick={() => setView('list')}>← 返回</button>

        <div className="card">
          <div className="card-title">源类型</div>
          <div className="seg">
            {TYPE_OPTIONS.map((o) => (
              <button
                key={o.key}
                className={`seg-item ${form.type === o.key ? 'active' : ''}`}
                onClick={() => setForm({ ...form, type: o.key })}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-title">基础信息</div>
          <div className="field">
            <label>名称</label>
            <input
              type="text"
              placeholder="如：LiveK12Bench"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          {!isFile && (
            <div className="field">
              <label>数据地址 / Endpoint</label>
              <input
                type="text"
                placeholder="https://... 或本地文件路径"
                value={form.endpoint}
                onChange={(e) => setForm({ ...form, endpoint: e.target.value })}
              />
            </div>
          )}
          {isFile && (
            <div className="field">
              <label>数据文件（.json / .csv）</label>
              <button className="btn btn-outline btn-small" onClick={() => pickFile('add')}>
                {file ? '重新选择文件' : '选择文件'}
              </button>
              {file && <div className="file-hint">{file.name}</div>}
            </div>
          )}
          {form.type === 'api' && (
            <div className="field">
              <label>API Key（仅商业 API）</label>
              <input
                type="text"
                placeholder="留空则使用文件导入"
                value={form.apiKey}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
              />
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">字段映射</div>
          {MY_FIELDS.map((f) => (
            <div className="map-row" key={f.key} style={{ marginBottom: 8 }}>
              <input
                className="map-src"
                value={fieldMap[f.key]}
                onChange={(e) => setFieldMap({ ...fieldMap, [f.key]: e.target.value })}
              />
              <span className="map-arrow">→</span>
              <span className="map-my">{f.label}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
            />
            <span style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>
              我已确认该数据源的授权范围，仅用于个人备课，不对外分发。
            </span>
          </label>
        </div>

        <button className="btn btn-primary" disabled={!canSave} onClick={handleSaveAndSync}>
          保存并同步
        </button>
      </div>
    )
  }

  // ===== 视图：同步预览 / 结果（合并设计稿 C、D 两屏）=====
  function renderSync() {
    const s = sync
    if (!s) {
      setView('list')
      return null
    }
    const showRetry = s.failed.length > 0 && s.source.type !== 'file'
    return (
      <div>
        <button className="back-link" onClick={() => { setSync(null); setView('list') }}>← 返回</button>
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>同步预览</h2>

        {s.status === 'fetching' && (
          <div className="progress-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: 'var(--primary-dark)' }}>正在从 {s.source.name} 拉取…</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary)' }}>{Math.round(s.progress)}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: s.progress + '%' }} />
            </div>
          </div>
        )}

        {s.status === 'failed' && (
          <div className="status-card">
            <div className="status-row">
              <span className="status-title">同步失败</span>
            </div>
            <div className="status-sub">无法从该数据源获取题目：{s.error}。请检查地址、网络或授权后重试。</div>
          </div>
        )}

        {s.status === 'done' && (
          <>
            {s.failed.length > 0 && (
              <div className="status-card">
                <div className="status-row">
                  <span className="status-title">部分同步成功</span>
                </div>
                <div className="status-num" style={{ marginTop: 6 }}>
                  已同步 {s.items.length} 道 · {s.failed.length} 道失败
                </div>
                <div className="status-sub">失败项多为字段缺失，可在字段映射中调整后重试。</div>
              </div>
            )}

            {s.failed.length > 0 && (
              <>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#8a94a6', margin: '4px 0 8px' }}>
                  失败项 · {s.failed.length}
                </div>
                {s.failed.map((f, i) => (
                  <div className="q-item" key={i}>
                    <div className="q-tags">
                      <span className="src-tag src-tag-fail">同步失败</span>
                      {f.chapter && <span className="q-chapter">{f.chapter}</span>}
                    </div>
                    <div className="q-text">{f.text ? f.text.slice(0, 80) : '（无题干）'}</div>
                    <div className="fail-reason">失败原因：{f.reason}</div>
                  </div>
                ))}
              </>
            )}

            <div style={{ fontSize: 13, fontWeight: 600, color: '#8a94a6', margin: '12px 0 8px' }}>
              拉取结果 · 已匹配 {s.items.length} 道
            </div>
            {s.items.length === 0 ? (
              <div className="empty">没有可入库的题目</div>
            ) : (
              <>
                {s.items.slice(0, 5).map((q, i) => (
                  <div className="q-item" key={i}>
                    <div className="q-tags">
                      {q.chapter && <span className="q-chapter">{q.chapter}</span>}
                      {q._level && <span className={`q-level q-level-${q._level}`}>匹配{q._level}</span>}
                    </div>
                    <div className="q-text">{q.text.slice(0, 80)}{q.text.length > 80 ? '…' : ''}</div>
                    <div className="q-answer"><b>答案：</b>{q.answer.slice(0, 40)}</div>
                  </div>
                ))}
                {s.items.length > 5 && <div className="result-hint">…还有 {s.items.length - 5} 道题</div>}
              </>
            )}

            {s.dup > 0 && (
              <div className="notice notice-info">
                识别到 {s.items.length + s.dup} 道，已跳过 {s.dup} 道重复题（基于题指纹去重）
              </div>
            )}

            <div className="btn-row" style={{ marginTop: 12 }}>
              <button className="btn btn-primary" disabled={s.items.length === 0} onClick={handleConfirm}>
                确认入库（{s.items.length} 道）
              </button>
            </div>
            {showRetry && (
              <button className="btn btn-outline" style={{ marginTop: 10 }} onClick={() => runSync(s.source)}>
                重试失败项
              </button>
            )}
          </>
        )}
      </div>
    )
  }

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.csv"
        style={{ display: 'none' }}
        onChange={handleFilePick}
      />
      {view === 'list' && renderList()}
      {view === 'add' && renderAdd()}
      {view === 'sync' && renderSync()}
    </div>
  )
}
