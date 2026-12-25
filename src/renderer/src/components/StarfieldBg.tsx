import React, { useEffect, useRef } from 'react'
import type { FxTier, ThemeId } from '@shared/types'

interface Props {
  theme: ThemeId
  tier: FxTier
  onLowFps: (low: boolean) => void
}

interface Star {
  x: number
  y: number
  z: number
  r: number
  phase: number
}

/**
 * 核显友好型主题背景：
 * - 半分辨率画布（像素量 1/4）+ 限帧 24fps（环境星尘无需 60fps）；
 * - 页面失焦或隐藏时自动暂停，彻底消除 3K 屏幕拖动/打字卡顿。
 */
export const StarfieldBg: React.FC<Props> = ({ theme, tier }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = (canvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5)))
    let h = (canvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5)))

    const count = tier === 'high' ? 68 : tier === 'mid' ? 36 : 0
    const stars: Star[] = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      z: 0.3 + Math.random() * 0.8,
      r: 0.5 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2
    }))

    const onResize = (): void => {
      w = canvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5))
      h = canvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5))
    }
    window.addEventListener('resize', onResize)

    if (tier === 'low') {
      ctx.clearRect(0, 0, w, h)
      return () => window.removeEventListener('resize', onResize)
    }

    let rafId = 0
    let lastDraw = 0
    let paused = false

    const draw = (now: number): void => {
      rafId = requestAnimationFrame(draw)
      if (paused || document.hidden || now - lastDraw < 42) return // ~24fps 上限
      lastDraw = now

      ctx.clearRect(0, 0, w, h)
      if (theme === 'holo-blueprint') {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)'
        ctx.lineWidth = 0.8
        for (let i = 0; i < stars.length; i += 2) {
          const s = stars[i]
          const sz = 2 + Math.sin(now * 0.002 + s.phase) * 1
          ctx.beginPath()
          ctx.moveTo(s.x - sz, s.y)
          ctx.lineTo(s.x + sz, s.y)
          ctx.moveTo(s.x, s.y - sz)
          ctx.lineTo(s.x, s.y + sz)
          ctx.stroke()
        }
      } else {
        const isMars = theme === 'mars-outpost'
        for (const s of stars) {
          if (isMars) {
            s.y -= 0.16 * s.z
            if (s.y < -2) s.y = h + 2
          }
          const alpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(now * 0.0018 + s.phase))
          ctx.fillStyle = isMars
            ? `rgba(251, 146, 60, ${alpha.toFixed(2)})`
            : `rgba(186, 230, 253, ${alpha.toFixed(2)})`
          ctx.beginPath()
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    const onBlur = (): void => {
      paused = true
    }
    const onFocus = (): void => {
      paused = false
    }
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)

    rafId = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
    }
  }, [theme, tier])

  return <canvas ref={canvasRef} className="starfield-canvas" />
}
