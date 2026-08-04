import { useState } from 'react'

// 「🔑 设置」弹窗：让用户运行时填入 DeepSeek API Key，只存浏览器 localStorage。
// 这样部署到公网后，Key 不会进入打包产物，每台设备首次使用 AI 前各自填一次即可。
export default function SettingsModal({ onClose }) {
  const saved = localStorage.getItem('deepseek_key') || ''
  const [value, setValue] = useState(saved)
  const [justSaved, setJustSaved] = useState(false)

  const handleSave = () => {
    const v = value.trim()
    if (v) localStorage.setItem('deepseek_key', v)
    else localStorage.removeItem('deepseek_key')
    setJustSaved(true)
    setTimeout(() => onClose && onClose(), 600)
  }

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title">DeepSeek API Key 设置</div>
        <p className="modal-desc">
          你的 Key 只保存在本浏览器（localStorage），不会上传到任何服务器，也不会出现在网站代码里。
          部署到公网后，每台设备首次使用 AI 功能前需各自填入。
        </p>
        <input
          className="modal-input"
          type="password"
          placeholder={saved ? '已设置，留空则清除' : '粘贴你的 DeepSeek API Key'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="modal-actions">
          <button className="btn-ghost" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" onClick={handleSave}>
            保存
          </button>
        </div>
        {justSaved && <div className="modal-ok">已保存 ✓</div>}
      </div>
    </div>
  )
}
