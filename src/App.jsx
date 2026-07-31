import { useState } from 'react'
import SearchTab from './components/SearchTab.jsx'
import WordUpload from './components/WordUpload.jsx'
import FeedbackTab from './components/FeedbackTab.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

const TABS = [
  { key: 'search', icon: '🔍', label: '搜题' },
  { key: 'plan', icon: '📄', label: '备课' },
  { key: 'feedback', icon: '✍️', label: '反馈' },
]

export default function App() {
  const [active, setActive] = useState('search')

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>家教助手</h1>
      </header>

      <main className="app-main">
        <ErrorBoundary>
          {active === 'search' && <SearchTab />}
          {active === 'plan' && <WordUpload />}
          {active === 'feedback' && <FeedbackTab />}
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
    </div>
  )
}
