import { useRef, useEffect, useState, useCallback } from 'react'
import Icon from './Icon.jsx'

// 把图片旋转 rotation 度绘制到离屏 canvas，返回该 canvas
function makeRotatedCanvas(img, rotation) {
  const sw = img.naturalWidth, sh = img.naturalHeight
  const off = document.createElement('canvas')
  if (rotation === 90 || rotation === 270) { off.width = sh; off.height = sw }
  else { off.width = sw; off.height = sh }
  const ctx = off.getContext('2d')
  ctx.translate(off.width / 2, off.height / 2)
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.drawImage(img, -sw / 2, -sh / 2)
  return off
}

// 归一化裁剪矩形（处理反向拖拽）
function normalizeRect(x1, y1, x2, y2) {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }
}

export default function ImageEditor({ file, onConfirm, onCancel }) {
  const canvasRef = useRef(null)
  const imgRef = useRef(null)       // HTMLImageElement
  const rotCanvasRef = useRef(null) // 当前旋转后的离屏 canvas
  const scaleRef = useRef(1)        // 显示缩放比
  const [rotation, setRotation] = useState(0)
  const [crop, setCrop] = useState(null)   // {x,y,w,h} 显示坐标，null=全图
  const [dragStart, setDragStart] = useState(null)
  const [imgReady, setImgReady] = useState(false)

  // 加载文件
  useEffect(() => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { imgRef.current = img; setImgReady(true) }
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  // 渲染 canvas
  const draw = useCallback((curCrop) => {
    const canvas = canvasRef.current
    const img = imgRef.current
    if (!canvas || !img) return
    const rotC = makeRotatedCanvas(img, rotation)
    rotCanvasRef.current = rotC
    const maxW = Math.min(window.innerWidth - 32, 460)
    const maxH = Math.floor(window.innerHeight * 0.52)
    const scale = Math.min(maxW / rotC.width, maxH / rotC.height, 1)
    scaleRef.current = scale
    canvas.width = Math.round(rotC.width * scale)
    canvas.height = Math.round(rotC.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(rotC, 0, 0, canvas.width, canvas.height)
    const c = curCrop || { x: 0, y: 0, w: canvas.width, h: canvas.height }
    // 裁剪区外半透明暗色遮罩
    ctx.fillStyle = 'rgba(0,0,0,0.5)'
    ctx.fillRect(0, 0, canvas.width, c.y)
    ctx.fillRect(0, c.y, c.x, c.h)
    ctx.fillRect(c.x + c.w, c.y, canvas.width - c.x - c.w, c.h)
    ctx.fillRect(0, c.y + c.h, canvas.width, canvas.height - c.y - c.h)
    // 裁剪框边线
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2
    ctx.setLineDash([6, 4])
    ctx.strokeRect(c.x + 1, c.y + 1, c.w - 2, c.h - 2)
    // 四角把手
    const hs = 10
    ctx.fillStyle = '#fff'
    ctx.setLineDash([])
    for (const [hx, hy] of [[c.x, c.y], [c.x + c.w, c.y], [c.x, c.y + c.h], [c.x + c.w, c.y + c.h]]) {
      ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs)
    }
  }, [rotation])

  useEffect(() => { if (imgReady) draw(crop) }, [imgReady, rotation, draw])
  // 从事件中取相对 canvas 坐标
  function getPos(e) {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const src = e.touches ? e.touches[0] : e
    return {
      x: Math.max(0, Math.min(src.clientX - rect.left, canvas.width)),
      y: Math.max(0, Math.min(src.clientY - rect.top, canvas.height)),
    }
  }

  function handlePointerDown(e) {
    e.preventDefault()
    setDragStart(getPos(e))
  }

  function handlePointerMove(e) {
    e.preventDefault()
    if (!dragStart) return
    const pos = getPos(e)
    const r = normalizeRect(dragStart.x, dragStart.y, pos.x, pos.y)
    if (r.w > 5 || r.h > 5) { setCrop(r); draw(r) }
  }

  function handlePointerUp(e) {
    e.preventDefault()
    if (!dragStart) return
    const pos = getPos(e)
    const r = normalizeRect(dragStart.x, dragStart.y, pos.x, pos.y)
    const c = (r.w > 8 && r.h > 8) ? r : null
    setCrop(c); draw(c); setDragStart(null)
  }

  function rotate(dir) { setRotation((r) => (r + dir * 90 + 360) % 360); setCrop(null) }
  function resetCrop() { setCrop(null); draw(null) }

  async function handleConfirm() {
    const rotC = rotCanvasRef.current
    if (!rotC) return
    const scale = scaleRef.current
    const c = crop
      ? { x: Math.round(crop.x / scale), y: Math.round(crop.y / scale), w: Math.round(crop.w / scale), h: Math.round(crop.h / scale) }
      : { x: 0, y: 0, w: rotC.width, h: rotC.height }
    const out = document.createElement('canvas')
    out.width = c.w; out.height = c.h
    out.getContext('2d').drawImage(rotC, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h)
    out.toBlob((blob) => onConfirm(blob), 'image/jpeg', 0.92)
  }

  return (
    <div className="img-editor-overlay">
      <div className="img-editor-shell">
        <div className="img-editor-header">
          <span>拖拽选取 · 旋转后确认</span>
          <button className="img-editor-close" onClick={onCancel} aria-label="关闭"><Icon name="x" size={16} /></button>
        </div>

        <div className="img-editor-toolbar">
          <button className="btn btn-outline btn-small" onClick={() => rotate(-1)}>↺ 向左旋转</button>
          <button className="btn btn-outline btn-small" onClick={() => rotate(1)}>↻ 向右旋转</button>
          <button className="btn btn-outline btn-small" onClick={resetCrop}>⊡ 重置选区</button>
        </div>

        <div className="img-editor-canvas-wrap">
          <canvas
            ref={canvasRef}
            className="img-editor-canvas"
            onMouseDown={handlePointerDown}
            onMouseMove={handlePointerMove}
            onMouseUp={handlePointerUp}
            onMouseLeave={handlePointerUp}
            onTouchStart={handlePointerDown}
            onTouchMove={handlePointerMove}
            onTouchEnd={handlePointerUp}
          />
          {!imgReady && <div className="img-editor-loading">图片加载中…</div>}
        </div>

        <p className="img-editor-hint">
          {crop ? '已选取区域，可拖拽重画' : '在图片上拖拽选取要识别的区域（不选则识别整张图）'}
        </p>

        <div className="btn-row" style={{ padding: '0 16px 16px' }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleConfirm}>
            确认识别
          </button>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={onCancel}>
            重新选图
          </button>
        </div>
      </div>
    </div>
  )
}
