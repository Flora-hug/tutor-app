// 底部 TabBar 图标（镂空 / outline 风格）
// 全部用 stroke="currentColor" — 颜色继承父级 color，
// 父级 `color: var(--muted)` 时是灰，激活时 `color: var(--primary)` 自动变蓝。
// 视觉上比 emoji 干净、统一，也跟现有卡片/按钮的线性风格一致。

const STROKE = 1.6

export default function TabIcon({ name }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: STROKE,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  switch (name) {
    case 'search':
      // 搜题：放大镜 + 短柄
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <line x1="15.8" y1="15.8" x2="20" y2="20" />
        </svg>
      )

    case 'plan':
      // 备课：带折角的文档
      return (
        <svg {...common}>
          <path d="M6 3h9l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
          <path d="M14 3v5h5" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      )

    case 'feedback':
      // 反馈：对话气泡 + 两行文字
      return (
        <svg {...common}>
          <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3.5V17H6a2 2 0 0 1-2-2V7z" />
          <line x1="8" y1="9" x2="14" y2="9" />
          <line x1="8" y1="12" x2="12" y2="12" />
        </svg>
      )

    case 'bank':
      // 题库：堆叠的卡片（前面小一本 + 后面大一本）
      return (
        <svg {...common}>
          <rect x="3" y="6" width="13" height="14" rx="1.5" />
          <path d="M6 6V4.5A1.5 1.5 0 0 1 7.5 3H19.5A1.5 1.5 0 0 1 21 4.5v13A1.5 1.5 0 0 1 19.5 19H17" />
          <line x1="6" y1="11" x2="13" y2="11" />
          <line x1="6" y1="15" x2="11" y2="15" />
        </svg>
      )

    default:
      return null
  }
}
