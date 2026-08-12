// 通用图标库 — 镂空（outline）线性
// 全部 stroke="currentColor" + fill="none"（个别点状装饰用 fill="currentColor" stroke="none"）：
// 颜色自动跟随父级 color，比如父级 color: var(--primary) 即蓝、color: var(--muted) 即灰。
// size 决定 SVG 元素实际宽高，strokeWidth 跟随 size 微调，保持视觉粗细舒适。
//
// name 可选值：key camera plus x close file-doc upload palette wand cloud bot
//              eye shield image sad check check-circle

export default function Icon({ name, size = 18, strokeWidth, className, style }) {
  const sw = strokeWidth || (size <= 14 ? 1.5 : size <= 18 ? 1.6 : 1.7)
  const c = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: sw,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className,
    style,
  }
  switch (name) {
    case 'key':
      return (
        <svg {...c}>
          <circle cx="8" cy="14" r="3.5" />
          <path d="M10.8 12.5 L20 3.5" />
          <path d="M17 6.5 L20 3.5" />
          <path d="M14.5 9 L17 6.5" />
        </svg>
      )
    case 'camera':
      return (
        <svg {...c}>
          <path d="M3 8.5A2 2 0 0 1 5 6.5h2.2l1.3-2h7l1.3 2H19a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      )
    case 'plus':
      return (
        <svg {...c}>
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      )
    case 'x':
    case 'close':
      return (
        <svg {...c}>
          <line x1="6" y1="6" x2="18" y2="18" />
          <line x1="18" y1="6" x2="6" y2="18" />
        </svg>
      )
    case 'file-doc':
      return (
        <svg {...c}>
          <path d="M6 3h9l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
          <path d="M14 3v5h5" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      )
    case 'upload':
      // 文档 + 向下箭头（适合"上传资料 / Word 导入"）
      return (
        <svg {...c}>
          <path d="M6 3h9l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
          <path d="M14 3v5h5" />
          <line x1="12" y1="11" x2="12" y2="18" />
          <polyline points="9 14 12 11 15 14" />
        </svg>
      )
    case 'palette':
      return (
        <svg {...c}>
          <path d="M12 3a9 9 0 1 0 0 18 2.2 2.2 0 0 0 1.6-3.7l-.6-.6a2 2 0 0 1 1.5-3.4h2a4 4 0 0 0 4-4A9 9 0 0 0 12 3z" />
          <circle cx="7.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="11" cy="7" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="17" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'wand':
      // 魔法棒 + 闪烁（适合"AI 生成"）
      return (
        <svg {...c}>
          <line x1="4" y1="20" x2="14" y2="10" />
          <path d="M14 4l1.1 2.9 2.9 1.1-2.9 1.1L14 12l-1.1-2.9L10 8l2.9-1.1L14 4z" fill="currentColor" stroke="none" opacity="0.18" />
          <path d="M14 4l1.1 2.9 2.9 1.1-2.9 1.1L14 12l-1.1-2.9L10 8l2.9-1.1L14 4z" />
          <path d="M19 14l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4z" />
        </svg>
      )
    case 'cloud':
      return (
        <svg {...c}>
          <path d="M7 18a4.5 4.5 0 0 1-.7-8.95A5.5 5.5 0 0 1 16.5 8 4.5 4.5 0 0 1 17 18H7z" />
        </svg>
      )
    case 'bot':
      return (
        <svg {...c}>
          <rect x="4" y="7" width="16" height="13" rx="2.5" />
          <line x1="12" y1="3" x2="12" y2="7" />
          <circle cx="9" cy="13" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="13" r="1" fill="currentColor" stroke="none" />
          <line x1="9" y1="17" x2="15" y2="17" />
          <line x1="3" y1="12" x2="4" y2="12" />
          <line x1="20" y1="12" x2="21" y2="12" />
        </svg>
      )
    case 'eye':
      return (
        <svg {...c}>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )
    case 'shield':
    case 'admin':
      return (
        <svg {...c}>
          <path d="M12 3l8 3v6c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V6l8-3z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      )
    case 'image':
      return (
        <svg {...c}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="9" cy="10" r="1.6" />
          <path d="M21 16l-5-5-7 7" />
        </svg>
      )
    case 'sad':
      return (
        <svg {...c}>
          <circle cx="12" cy="12" r="9" />
          <line x1="9" y1="9" x2="9.01" y2="9" />
          <line x1="15" y1="9" x2="15.01" y2="9" />
          <path d="M9 16c1-.6 2-.6 3 0s2 .6 3 0" />
        </svg>
      )
    case 'check':
      return (
        <svg {...c}>
          <polyline points="5 12 10 17 19 7" />
        </svg>
      )
    case 'check-circle':
      return (
        <svg {...c}>
          <circle cx="12" cy="12" r="9" />
          <polyline points="8 12 11 15 16 9" />
        </svg>
      )
    default:
      return null
  }
}
