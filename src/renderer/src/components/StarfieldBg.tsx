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

/** 轻量 2D Canvas 主题视差背景 + 被动帧率监测（连续掉帧自动通知主进程降级） */
export const StarfieldBg: React.FC<Props> = ({ theme, tier, onLowFps }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const mouseRef = useRef({ x: 0.5, y: 0.5 })

  useEffect(() => {
    const onMove = (e: MouseEvent): void => {
      mouseRef.current = {
        x: e.clientX / Math.max(1, window.innerWidth),
        y: e.clientY / Math.max(1, window.innerHeight)
      }
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let w = (canvas.width = window.innerWidth)
    let h = (canvas.height = window.innerHeight)

    const count = tier === 'high' ? 95 : tier === 'mid' ? 45 : 0
    const stars: Star[] = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      z: 0.3 + Math.random() * 0.9,
      r: 0.6 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2
    }))

    const onResize = (): void => {
      w = canvas.width = window.innerWidth
      h = canvas.height = window.innerHeight
    }
    window.addEventListener('resize', onResize)

    if (tier === 'low') {
      ctx.clearRect(0, 0, w, h)
      return () => window.removeEventListener('resize', onResize)
    }

    let frames = 0
    let lastSample = performance.now()
    let lowStreak = 0

    const draw = (now: number): void => {
      frames += 1
      if (now - lastSample >= 1500) {
        const fps = (frames * 1000) / (now - lastSample)
        frames = 0
        lastSample = now
        if (fps < 42) {
          lowStreak += 1
          if (lowStreak >= 2) onLowFps(true)
        } else {
          lowStreak = 0
        }
      }

      ctx.clearRect(0, 0, w, h)
      const ox = (mouseRef.current.x - 0.5) * 18
      const oy = (mouseRef.current.y - 0.5) * 14

      if (theme === 'holo-blueprint') {
        // 全息蓝图：精密十字准星与缓慢脉动坐标点
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)'
        ctx.lineWidth = 1
        for (let i = 0; i < stars.length; i += 2) {
          const s = stars[i]
          const px = (s.x + ox * s.z + w) % w
          const py = (s.y + oy * s.z + h) % h
          const sz = 3 + Math.sin(now * 0.002 + s.phase) * 1.5
          ctx.beginPath()
          ctx.moveTo(px - sz, py)
          ctx.lineTo(px + sz, py)
          ctx.moveTo(px, py - sz)
          ctx.lineTo(px, py + sz)
          ctx.stroke()
        }
      } else {
        // 深空舰桥（青白星尘） / 火星基地（琥珀微尘缓慢上升）
        const isMars = theme === 'mars-outpost'
        for (const s of stars) {
          if (isMars) {
            s.y -= 0.18 * s.z
            if (s.y < -4) s.y = h + 4
          }
          const px = (s.x + ox * s.z + w) % w
          const py = (s.y + oy * s.z + h) % h
          const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.0018 + s.phase))
          ctx.fillStyle = isMars
            ? `rgba(251, 146, 60, ${alpha.toFixed(2)})`
            : `rgba(186, 230, 253, ${alpha.toFixed(2)})`
          ctx.beginPath()
          ctx.arc(px, py, s.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
    }
  }, [theme, tier, onLowFps])

  return <canvas ref={canvasRef} className="starfield-canvas" />
}
