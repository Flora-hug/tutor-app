import { useState } from 'react'
import { syncBank } from '../utils/githubSync.js'

// 「设置」弹窗：
// 1) DeepSeek API Key 运行时输入（存本浏览器，不进打包产物）
// 2) 题库云端同步（GitHub）：启用后电脑/手机题库自动同步
export default function SettingsModal({ onClose }) {
  const [key, setKey] = useState(localStorage.getItem('deepseek_key') || '')
  const [ghEnabled, setGhEnabled] = useState(localStorage.getItem('gh_sync_enabled') === '1')
  const [ghRepo, setGhRepo] = useState(localStorage.getItem('gh_repo') || 'Flora-hug/tutor-app')
  const [ghPat, setGhPat] = useState(localStorage.getItem('gh_pat') || '')
  const [keySaved, setKeySaved] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')

  const saveKey = () => {
    const v = key.trim()
    if (v) localStorage.setItem('deepseek_key', v)
    else localStorage.removeItem('deepseek_key')
    setKeySaved(true)
    setTimeout(() => setKeySaved(false), 1500)
  }

  const saveGh = () => {
    localStorage.setItem('gh_sync_enabled', ghEnabled ? '1' : '0')
    localStorage.setItem('gh_repo', ghRepo.trim())
    if (ghPat.trim()) localStorage.setItem('gh_pat', ghPat.trim())
    setSyncMsg('同步设置已保存')
    setTimeout(() => setSyncMsg(''), 1500)
  }

  const doSync = async () => {
    // 先把 UI 上的勾选/仓库/Token 写进 localStorage，再 syncBank()，
    // 避免「UI 勾了但没点保存 → 同步失败：未启用同步」的歧义。
    localStorage.setItem('gh_sync_enabled', ghEnabled ? '1' : '0')
    localStorage.setItem('gh_repo', (ghRepo || '').trim() || 'Flora-hug/tutor-app')
    if (ghPat.trim()) localStorage.setItem('gh_pat', ghPat.trim())

    setSyncing(true)
    setSyncMsg('准备同步…')
    try {
      const r = await syncBank({
        // 单次同步最长 90 秒（大多情况几秒到二三十秒内结束）；超时后会抛错而不是无尽转圈
        timeoutMs: 90_000,
        onProgress: (stage, info) => {
          if (stage === 'bank-blob') setSyncMsg(`上传 bank.json（${info.count} 道题）…`)
          else if (stage === 'images-start') setSyncMsg(info.total === 0 ? '无需上传图片，提交中…' : `准备上传 ${info.total} 张图片…`)
          else if (stage === 'images-progress') setSyncMsg(`上传图片 ${info.done}/${info.total}…`)
          else if (stage === 'images-done') setSyncMsg(info.total ? `图片已上传（${info.done}/${info.total}），正在写入分支…` : '正在写入分支…')
          else if (stage === 'commit') setSyncMsg('正在写入云端分支…')
          else if (stage === 'done') setSyncMsg('写入完成…')
        },
      })
      localStorage.setItem('gh_last_sync', new Date().toLocaleString())
      setSyncMsg(`同步成功，云端共 ${r.count} 道`)
    } catch (e) {
      setSyncMsg('同步失败：' + (e?.message || e))
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title">设置</div>

        {/* ── DeepSeek Key ── */}
        <div className="settings-section">
          <div className="settings-section-title">DeepSeek API Key</div>
          <p className="modal-desc">
            你的 Key 只保存在本浏览器（localStorage），不会上传到任何服务器，也不会出现在网站代码里。
            部署到公网后，每台设备首次使用 AI 功能前需各自填入。
          </p>
          <input
            className="modal-input"
            type="password"
            placeholder={key ? '已设置，留空则清除' : '粘贴你的 DeepSeek API Key'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <div className="modal-actions">
            <button className="btn-ghost" onClick={onClose}>
              关闭
            </button>
            <button className="btn-primary" onClick={saveKey}>
              保存 Key
            </button>
          </div>
          {keySaved && <div className="modal-ok">Key 已保存 ✓</div>}
        </div>

        {/* ── GitHub 同步 ── */}
        <div className="settings-section">
          <div className="settings-section-title">题库云端同步（GitHub）</div>
          <p className="modal-desc">
            把题库存到你的 GitHub 仓库（独立 data 分支），电脑/手机两端自动同步。
            需要你生成一个 Personal Access Token（勾 repo 权限），仅存本浏览器。
          </p>

          <label className="settings-toggle">
            <input
              type="checkbox"
              checked={ghEnabled}
              onChange={(e) => setGhEnabled(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
            />
            <span>启用云端同步</span>
          </label>

          <div className="field">
            <label>仓库（owner/name）</label>
            <input
              type="text"
              value={ghRepo}
              onChange={(e) => setGhRepo(e.target.value)}
              placeholder="Flora-hug/tutor-app"
            />
          </div>
          <div className="field">
            <label>GitHub Token</label>
            <input
              type="password"
              value={ghPat}
              onChange={(e) => setGhPat(e.target.value)}
              placeholder="ghp_... 仅存本浏览器"
            />
          </div>

          <div className="modal-actions">
            <button className="btn-ghost" onClick={onClose}>
              关闭
            </button>
            <button className="btn-outline" onClick={saveGh}>
              保存设置
            </button>
          </div>

          <button
            className="btn btn-primary"
            style={{ marginTop: 10, width: '100%' }}
            disabled={!ghEnabled || syncing}
            onClick={doSync}
          >
            {syncing ? '同步中…' : '立即同步题库'}
          </button>

          {syncMsg && <div className="modal-ok">{syncMsg}</div>}
        </div>
      </div>
    </div>
  )
}
