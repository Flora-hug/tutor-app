import { useState } from 'react'
import SearchTab from './components/SearchTab.jsx'
import WordUpload from './components/WordUpload.jsx'
import FeedbackTab from './components/FeedbackTab.jsx'
import BankTab from './components/BankTab.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import SettingsModal from './components/SettingsModal.jsx'

const TABS = [
  { key: 'search', icon: '🔍', label: '搜题' },
  { key: 'plan', icon: '📄', label: '备课' },
  { key: 'feedback', icon: '✍️', label: '反馈' },
  { key: 'bank', icon: '📚', label: '题库' },
]

export default function App() {
  const [active, setActive] = useState('search')
  const [showSettings, setShowSettings] = useState(false)
  const [keyOk, setKeyOk] = useState(
    () => !!localStorage.getItem('deepseek_key') || !!import.meta.env.VITE_DEEPSEEK_KEY,
  )

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>家教助手</h1>
        <button
          className={`settings-btn ${keyOk ? 'set' : ''}`}
          onClick={() => setShowSettings(true)}
          title="API Key 设置"
        >
          🔑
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
            <span className="tab-icon">{t.icon}</span>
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
