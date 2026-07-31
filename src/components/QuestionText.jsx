import { useState, useEffect } from 'react'
import { getImage } from '../utils/imageStore.js'

// 单张图片：按 key 从 IndexedDB 异步取出 dataUrl 后显示
function DBImage({ imgKey }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    getImage(imgKey)
      .then((url) => { if (alive) url ? setSrc(url) : setFailed(true) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [imgKey])

  if (failed) return <span className="img-missing">［图片缺失］</span>
  if (!src) return <span className="img-loading">［图片加载中…］</span>
  return <img className="q-image" src={src} alt="题目附图" />
}

/**
 * 渲染题干：把 [[IMG:key]] 占位符替换成实际图片，其余按文本显示（保留换行）。
 * text —— 含占位符的题干字符串
 */
export default function QuestionText({ text }) {
  const parts = String(text || '').split(/(\[\[IMG:[^\]]+\]\])/g)
  return (
    <div className="q-text">
      {parts.map((part, i) => {
        const m = part.match(/^\[\[IMG:([^\]]+)\]\]$/)
        if (m) return <DBImage key={i} imgKey={m[1]} />
        // 普通文本：保留换行
        return part.split('\n').map((line, j, arr) => (
          <span key={`${i}-${j}`}>
            {line}
            {j < arr.length - 1 && <br />}
          </span>
        ))
      })}
    </div>
  )
}
