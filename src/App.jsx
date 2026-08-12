import { useState, useEffect } from 'react'
import SearchTab from './components/SearchTab.jsx'
import WordUpload from './components/WordUpload.jsx'
import FeedbackTab from './components/FeedbackTab.jsx'
import BankTab from './components/BankTab.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import TabIcon from './components/TabIcon.jsx'
import Icon from './components/Icon.jsx'
import { syncBank, pullPublic } from './utils/githubSync.js'

const TABS = [
  { key: 'search', icon: 'search', label: '搜题' },
  { key: 'plan', icon: 'plan', label: '备课' },
  { key: 'feedback', icon: 'feedback', label: '反馈' },
  { key: 'bank', icon: 'bank', label: '题库' },
]

export default function App() {
  const [active, setActive] = useState('search')
  const [showSettings, setShowSettings] = useState(false)
  const [keyOk, setKeyOk] = useState(
    () => !!localStorage.getItem('deepseek_key') || !!import.meta.env.VITE_DEEPSEEK_KEY,
  )

  // 启动后静默拉取一次：
  // - 后台管理员（配置了 PAT 且启用）→ 全量同步（读+写，导入/删除自动推云端）
  // - 其他设备/同事/家人 → 默认自动匿名拉取公开题库，无需任何手动操作
  useEffect(() => {
    const hasPat = !!(localStorage.getItem('gh_pat') || '').trim()
    const fullEnabled = localStorage.getItem('gh_sync_enabled') === '1' && hasPat
    const publicRead = localStorage.getItem('gh_public_read') !== '0' // 默认开启
    const run = fullEnabled
      ? syncBank()
      : publicRead
        ? pullPublic()
        : Promise.resolve()
    run
      .then((r) => {
        if (r && r.ok) {
          const t = new Date().toLocaleString()
          localStorage.setItem('gh_last_sync', t)
        }
      })
      .catch(() => {
        /* 离线或 token 无效时静默忽略 */
      })
  }, [])

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>家教助手</h1>
        <button
          className={`settings-btn ${keyOk ? 'set' : ''}`}
          onClick={() => setShowSettings(true)}
          title="API Key 设置"
        >
          <Icon name="key" size={18} />
        </button>
      </header>

      <main className="app-main">
        <ErrorBoundary>
          {active === 'search' && <SearchTab />}
          {active === 'plan' && <WordUpload />}
          {active === 'feedback' && <FeedbackTab />}
          {active === 'bank' && <BankTab />}
        </ErrorBoundary>
      </main>

      <nav className="tab-bar">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`tab-btn ${active === t.key ? 'active' : ''}`}
            onClick={() => setActive(t.key)}
          >
            <span className="tab-icon"><TabIcon name={t.icon} /></span>
            <span className="tab-label">{t.label}</span>
          </button>
        ))}
      </nav>

      {showSettings && (
        <SettingsModal
          onClose={() => {
            setShowSettings(false)
            setKeyOk(!!localStorage.getItem('deepseek_key') || !!import.meta.env.VITE_DEEPSEEK_KEY)
          }}
        />
      )}
    </div>
  )
}
