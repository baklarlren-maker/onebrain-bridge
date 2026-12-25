import React, { useEffect, useRef } from 'react'
import type { EffectiveCompanion, FxTier, ThemeId } from '@shared/types'

interface Props {
  theme: ThemeId
  tier: FxTier
  companion: EffectiveCompanion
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
 * 核显友好型主题宇宙背景：
 * - 半分辨率画布（3K 屏像素量 1/4）+ 限帧 24fps + 失焦/隐藏自动暂停；
 * - 深空舰桥 + 宇航员伴飞模式下额外绘制低饱和远景星环行星、冷月与淡雅星轨弧，呼应太空步宇宙氛围；
 * - 全息蓝图绘制精密十字校准标；火星基地绘制缓升铁锈余烬与地平弧。
 */
export const StarfieldBg: React.FC<Props> = ({ theme, tier, companion, onLowFps }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = (canvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5)))
    let h = (canvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5)))

    const count = tier === 'high' ? 72 : tier === 'mid' ? 38 : 0
    const stars: Star[] = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      z: 0.3 + Math.random() * 0.85,
      r: 0.45 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2
    }))

    const onResize = (): void => {
      const prevW = w
      const prevH = h
      w = canvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5))
      h = canvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5))
      if (prevW > 0 && prevH > 0) {
        for (const s of stars) {
          s.x = (s.x / prevW) * w
          s.y = (s.y / prevH) * h
        }
      }
    }
    window.addEventListener('resize', onResize)

    if (tier === 'low') {
      ctx.clearRect(0, 0, w, h)
      return () => window.removeEventListener('resize', onResize)
    }

    let rafId = 0
    let lastDraw = 0
    let paused = !document.hasFocus() || document.hidden
    let slowFrames = 0
    let lowReported = false

    const stopLoop = (): void => {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const startLoop = (): void => {
      if (paused || document.hidden || rafId) return
      lastDraw = 0
      rafId = requestAnimationFrame(draw)
    }

    const drawCelestialPlanets = (now: number): void => {
      const t = now * 0.00025
      // 1. 右上远景冰青环状行星（低饱和度，绝不干扰前景字）
      const px = w * 0.81 + Math.sin(t) * 4
      const py = h * 0.21 + Math.cos(t * 0.8) * 3
      const pr = Math.min(w, h) * 0.055

      ctx.save()
      // 淡星轨弧
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)'
      ctx.lineWidth = 0.8
      ctx.setLineDash([4, 6])
      ctx.beginPath()
      ctx.ellipse(w * 0.52, h * 0.55, w * 0.44, h * 0.36, -0.18, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])

      // 行星后环
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.ellipse(px, py, pr * 2.1, pr * 0.52, -0.34, Math.PI, Math.PI * 2)
      ctx.stroke()

      // 行星球体 + 晨昏线渐变
      const grad = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.15, px, py, pr)
      grad.addColorStop(0, 'rgba(125, 211, 252, 0.32)')
      grad.addColorStop(0.65, 'rgba(30, 64, 135, 0.22)')
      grad.addColorStop(1, 'rgba(5, 11, 26, 0.08)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(px, py, pr, 0, Math.PI * 2)
      ctx.fill()

      // 行星前环 + 绕行小卫星
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.ellipse(px, py, pr * 2.1, pr * 0.52, -0.34, 0, Math.PI)
      ctx.stroke()

      const moonAng = now * 0.0007
      const mx = px + Math.cos(moonAng) * pr * 2.25
      const my = py + Math.sin(moonAng) * pr * 0.62
      ctx.fillStyle = 'rgba(251, 191, 36, 0.55)'
      ctx.beginPath()
      ctx.arc(mx, my, 1.8, 0, Math.PI * 2)
      ctx.fill()

      // 2. 左下远景微光行星
      if (companion === 'astronaut') {
        const bx = w * 0.14
        const by = h * 0.84
        const br = Math.min(w, h) * 0.032
        const g2 = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 1, bx, by, br)
        g2.addColorStop(0, 'rgba(167, 139, 250, 0.25)')
        g2.addColorStop(1, 'rgba(15, 23, 42, 0.04)')
        ctx.fillStyle = g2
        ctx.beginPath()
        ctx.arc(bx, by, br, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }

    const draw = (now: number): void => {
      rafId = 0
      if (paused || document.hidden) return
      rafId = requestAnimationFrame(draw)
      const delta = now - lastDraw
      if (lastDraw > 0 && delta < 42) return // ~24fps 上限
      if (lastDraw > 0 && delta > 140) {
        slowFrames += 1
        if (slowFrames > 35 && !lowReported) {
          lowReported = true
          onLowFps(true)
        }
      } else {
        slowFrames = Math.max(0, slowFrames - 1)
      }
      lastDraw = now

      ctx.clearRect(0, 0, w, h)

      if (theme === 'holo-blueprint') {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)'
        ctx.lineWidth = 0.8
        for (let i = 0; i < stars.length; i += 2) {
          const s = stars[i]
          const sz = 2.2 + Math.sin(now * 0.002 + s.phase) * 0.9
          ctx.beginPath()
          ctx.moveTo(s.x - sz, s.y)
          ctx.lineTo(s.x + sz, s.y)
          ctx.moveTo(s.x, s.y - sz)
          ctx.lineTo(s.x, s.y + sz)
          ctx.stroke()
        }
      } else {
        if (theme === 'deep-space') {
          drawCelestialPlanets(now)
        } else if (theme === 'mars-outpost') {
          // 火星远景红色地平弧
          ctx.save()
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.14)'
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.arc(w * 0.5, h * 1.52, w * 0.72, Math.PI * 1.15, Math.PI * 1.85)
          ctx.stroke()
          ctx.restore()
        }

        const isMars = theme === 'mars-outpost'
        for (const s of stars) {
          if (isMars) {
            s.y -= 0.18 * s.z
            if (s.y < -2) s.y = h + 2
          }
          const alpha = 0.22 + 0.52 * (0.5 + 0.5 * Math.sin(now * 0.0018 + s.phase))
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
      stopLoop()
    }
    const onFocus = (): void => {
      paused = false
      startLoop()
    }
    const onVisibility = (): void => {
      if (document.hidden) {
        paused = true
        stopLoop()
      } else {
        paused = false
        startLoop()
      }
    }
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)

    // 初次挂载绘一帧静态宇宙背景，获焦时按需循环
    if (!paused) startLoop()
    else {
      draw(performance.now())
      stopLoop()
    }

    return () => {
      stopLoop()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [theme, tier, companion, onLowFps])

  return <canvas ref={canvasRef} className="starfield-canvas" />
}
