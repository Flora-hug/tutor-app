import { useState } from 'react'
import { syncBank, pullPublic } from '../utils/githubSync.js'
import Icon from './Icon.jsx'

// 「设置」弹窗：
// 1) DeepSeek API Key 运行时输入（存本浏览器，不进打包产物）
// 2) 题库云端同步（GitHub）：启用后电脑/手机题库自动同步
export default function SettingsModal({ onClose }) {
  const [key, setKey] = useState(localStorage.getItem('deepseek_key') || '')
  const [ghEnabled, setGhEnabled] = useState(localStorage.getItem('gh_sync_enabled') === '1')
  const [ghRepo, setGhRepo] = useState(localStorage.getItem('gh_repo') || 'Flora-hug/tutor-app')
  const [ghPat, setGhPat] = useState(localStorage.getItem('gh_pat') || '')
  const [ghPublicRead, setGhPublicRead] = useState(localStorage.getItem('gh_public_read') !== '0')
  const [keySaved, setKeySaved] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [pullingPublic, setPullingPublic] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')
  const [publicMsg, setPublicMsg] = useState('')

  const saveKey = () => {
    const v = key.trim()
    if (v) localStorage.setItem('deepseek_key', v)
    else localStorage.removeItem('deepseek_key')
    setKeySaved(true)
    setTimeout(() => setKeySaved(false), 1500)
  }

  const saveGh = () => {
    localStorage.setItem('gh_sync_enabled', ghEnabled ? '1' : '0')
    localStorage.setItem('gh_public_read', ghPublicRead ? '1' : '0')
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

  // 公开只读拉取：匿名 GET，无需 Token。复用上面 ghRepo 字段。
  const doPullPublic = async () => {
    localStorage.setItem('gh_public_read', ghPublicRead ? '1' : '0')
    localStorage.setItem('gh_repo', (ghRepo || '').trim() || 'Flora-hug/tutor-app')
    setPullingPublic(true)
    setPublicMsg('正在从云端拉取…')
    try {
      const r = await pullPublic()
      if (r && r.ok) {
        localStorage.setItem('gh_last_sync', new Date().toLocaleString())
        setPublicMsg(`拉取成功，本地共 ${r.count} 道`)
      } else if (r && r.skipped) {
        setPublicMsg('未启用公开只读同步')
      } else {
        setPublicMsg('拉取失败：' + (r?.reason || '未知原因'))
      }
    } catch (e) {
      setPublicMsg('拉取失败：' + (e?.message || e))
    } finally {
      setPullingPublic(false)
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

          {/* 身份标识：PAT 持有者=后台管理员（可读写）；其他访客=只读自动同步 */}
          <div
            className="role-badge"
            style={{
              marginBottom: 10,
              padding: '8px 12px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              background: ghPat.trim() ? 'rgba(74,108,247,0.12)' : 'rgba(120,130,150,0.12)',
              color: ghPat.trim() ? 'var(--primary)' : '#6b7280',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {ghPat.trim() ? <Icon name="shield" size={14} /> : <Icon name="eye" size={14} />}
            {ghPat.trim()
              ? '后台管理员（可读写 · 导入/删除自动同步云端）'
              : '访客（只读 · 打开 App 即自动同步云端题库）'}
          </div>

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

        {/* ── 公开只读（无需 Token，让别人也能看到你的题库） ── */}
        <div className="settings-section">
          <div className="settings-section-title">共享查看（访客自动同步，无需 Token）</div>
          <p className="modal-desc">
            仓库必须是公开的。同事/家人/第二台设备<b>无需任何配置</b>：打开 App 就会自动匿名拉取完整题库
            （含图片 CDN 映射），与本地合并——不用手动点拉取。
            <br />
            下方开关默认开启；若想只用本机自带题目，可关掉。带 Token 的后台管理员改动会自动推上来，
            访客下次打开即看到更新。
          </p>

          <label className="settings-toggle">
            <input
              type="checkbox"
              checked={ghPublicRead}
              onChange={(e) => setGhPublicRead(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
            />
            <span>打开 App 自动拉取云端题库（默认开）</span>
          </label>

          <button
            className="btn btn-outline"
            style={{ marginTop: 10, width: '100%' }}
            disabled={!ghPublicRead || pullingPublic}
            onClick={doPullPublic}
          >
            {pullingPublic ? '拉取中…' : '立即刷新云端题库'}
          </button>

          {publicMsg && <div className="modal-ok">{publicMsg}</div>}
        </div>
      </div>
    </div>
  )
}
