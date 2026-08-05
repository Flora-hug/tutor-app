import { useState, useEffect } from 'react'
import { getImage, loadImageMap, imageCdnUrl } from '../utils/imageStore.js'

// 单张图片：优先从本地 IndexedDB 取（同设备秒开/离线可用）；
// 本地没有（如手机端从未存过）则回退到 GitHub 的 jsDelivr CDN 地址。
function DBImage({ imgKey }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    let retries = 0
    const load = () => {
      if (!alive) return
      getImage(imgKey)
        .then((url) => {
          if (!alive) return
          if (url) { setSrc(url); return }
          // 本地无图 → 尝试从 CDN 加载（跨设备同步过来的图片）
          const ext = loadImageMap()[imgKey]
          if (!ext) {
            // 可能同步还没把映射写回本地，最多再试 3 次（约 6 秒）
            if (retries++ < 3) setTimeout(load, 2000)
            else if (alive) setFailed(true)
            return
          }
          const cdn = imageCdnUrl(imgKey, ext)
          const probe = new Image()
          probe.onload = () => { if (alive) setSrc(cdn) }
          probe.onerror = () => { if (alive) setFailed(true) }
          probe.src = cdn
        })
        .catch(() => { if (alive) setFailed(true) })
    }
    load()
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
