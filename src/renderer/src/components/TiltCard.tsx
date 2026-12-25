import React, { useRef } from 'react'

interface Props {
  enabled: boolean
  className?: string
  children: React.ReactNode
}

/**
 * High 档轻量 3D 倾斜与高光反光卡片：
 * 仅在鼠标移动时通过 DOM ref 写入 CSS 变量（零 React 重渲染），Mid/Low 档自动退化为普通平面容器。
 */
export const TiltCard: React.FC<Props> = ({ enabled, className = '', children }) => {
  const ref = useRef<HTMLDivElement | null>(null)

  if (!enabled) {
    return <div className={className}>{children}</div>
  }

  const onMove = (e: React.MouseEvent<HTMLDivElement>): void => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    const rx = (0.5 - py) * 7.5 // ±3.75deg
    const ry = (px - 0.5) * 7.5
    el.style.setProperty('--tilt-rx', `${rx.toFixed(2)}deg`)
    el.style.setProperty('--tilt-ry', `${ry.toFixed(2)}deg`)
    el.style.setProperty('--sheen-x', `${(px * 100).toFixed(1)}%`)
    el.style.setProperty('--sheen-y', `${(py * 100).toFixed(1)}%`)
  }

  const onLeave = (): void => {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--tilt-rx', '0deg')
    el.style.setProperty('--tilt-ry', '0deg')
  }

  return (
    <div
      ref={ref}
      className={`tilt-card ${className}`}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      {children}
    </div>
  )
}
