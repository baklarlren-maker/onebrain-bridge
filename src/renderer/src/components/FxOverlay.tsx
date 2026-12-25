import React, { useEffect, useRef, useState } from 'react'
import type { FxEvent, Rect, ShellState, SlotId } from '@shared/types'

interface ActiveBeam {
  x1: number
  y1: number
  x2: number
  y2: number
  cx: number
  cy: number
  start: number
  duration: number
  color: string
}

interface ActiveWarp {
  start: number
  duration: number
  color: string
}

interface ActivePortal {
  x: number
  y: number
  start: number
  duration: number
  color: string
}

/**
 * 全透明穿透特效层（?overlay=1）：
 * 按需唤醒 rAF —— 无动画播放时零循环、窗口隐藏（0% 核显消耗）。
 */
export const FxOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stateRef = useRef<ShellState | null>(null)
  const beamsRef = useRef<ActiveBeam[]>([])
  const warpsRef = useRef<ActiveWarp[]>([])
  const portalsRef = useRef<ActivePortal[]>([])
  const handoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [handoff, setHandoff] = useState<{ x: number; y: number; label: string } | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('fx-overlay-mode')
    document.body.classList.add('fx-overlay-mode')

    void window.starbridge.getState().then((s) => {
      if (s) stateRef.current = s
    })
    const offState = window.starbridge.onState((s) => {
      stateRef.current = s
    })

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    let rafId = 0

    const resize = (): void => {
      if (!canvas) return
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    const quadPt = (t: number, x1: number, y1: number, cx: number, cy: number, x2: number, y2: number) => {
      const mt = 1 - t
      return {
        x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
        y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2
      }
    }

    const render = (now: number): void => {
      rafId = 0
      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        for (let i = warpsRef.current.length - 1; i >= 0; i--) {
          const w = warpsRef.current[i]
          const t = (now - w.start) / w.duration
          if (t >= 1) {
            warpsRef.current.splice(i, 1)
            continue
          }
          const cx = canvas.width / 2
          const cy = canvas.height / 2
          ctx.strokeStyle = w.color
          ctx.globalAlpha = Math.sin(t * Math.PI) * 0.62
          ctx.lineWidth = 1.5
          for (let k = 0; k < 36; k++) {
            const ang = (k / 36) * Math.PI * 2 + 0.13
            const r1 = 40 + t * 260
            const r2 = r1 + 85 + t * 300
            ctx.beginPath()
            ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1)
            ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2)
            ctx.stroke()
          }
          ctx.globalAlpha = 1
        }

        for (let i = beamsRef.current.length - 1; i >= 0; i--) {
          const b = beamsRef.current[i]
          const t = (now - b.start) / b.duration
          if (t >= 1) {
            beamsRef.current.splice(i, 1)
            continue
          }
          ctx.save()
          ctx.strokeStyle = b.color
          ctx.shadowColor = b.color
          ctx.shadowBlur = 12
          ctx.lineWidth = 2.5
          ctx.globalAlpha = 1 - t * 0.55
          ctx.beginPath()
          const steps = 22
          const headT = Math.min(1, t * 1.25)
          const tailT = Math.max(0, headT - 0.35)
          for (let s = 0; s <= steps; s++) {
            const u = tailT + (headT - tailT) * (s / steps)
            const p = quadPt(u, b.x1, b.y1, b.cx, b.cy, b.x2, b.y2)
            if (s === 0) ctx.moveTo(p.x, p.y)
            else ctx.lineTo(p.x, p.y)
          }
          ctx.stroke()

          const head = quadPt(headT, b.x1, b.y1, b.cx, b.cy, b.x2, b.y2)
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2)
          ctx.fill()

          if (t > 0.65) {
            const rt = (t - 0.65) / 0.35
            ctx.globalAlpha = 1 - rt
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.arc(b.x2, b.y2, 12 + rt * 56, 0, Math.PI * 2)
            ctx.stroke()
          }
          ctx.restore()
        }

        for (let i = portalsRef.current.length - 1; i >= 0; i--) {
          const p = portalsRef.current[i]
          const t = (now - p.start) / p.duration
          if (t >= 1) {
            portalsRef.current.splice(i, 1)
            continue
          }
          ctx.save()
          ctx.strokeStyle = p.color
          ctx.globalAlpha = Math.sin(t * Math.PI)
          ctx.lineWidth = 2.2
          ctx.setLineDash([7, 5])
          ctx.beginPath()
          ctx.arc(p.x, p.y, 18 + t * 50, t * 4, t * 4 + Math.PI * 2)
          ctx.stroke()
          ctx.restore()
        }
      }

      if (beamsRef.current.length > 0 || warpsRef.current.length > 0 || portalsRef.current.length > 0) {
        rafId = requestAnimationFrame(render)
      }
    }

    const ensureLoop = (): void => {
      if (!rafId) rafId = requestAnimationFrame(render)
    }

    const slotCenter = (slot?: SlotId): { x: number; y: number } => {
      const s = stateRef.current
      const r: Rect | undefined = slot ? s?.layout.slots[slot] : undefined
      if (r) return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
      return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 }
    }

    const themeColor = (): string => {
      const t = stateRef.current?.theme
      if (t === 'mars-outpost') return '#fb923c'
      if (t === 'holo-blueprint') return '#7dd3fc'
      return '#38bdf8'
    }

    const offFx = window.starbridge.onFx((fx: FxEvent) => {
      const color = themeColor()
      const now = performance.now()
      resize()

      if (fx.type === 'beam') {
        const p1 = slotCenter(fx.fromSlot ?? 'command')
        const p2 = slotCenter(fx.toSlot ?? 'doubao')
        beamsRef.current.push({
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          cx: (p1.x + p2.x) / 2,
          cy: Math.min(p1.y, p2.y) - 96,
          start: now,
          duration: 520,
          color
        })
        ensureLoop()
      } else if (fx.type === 'warp') {
        warpsRef.current.push({ start: now, duration: 280, color })
        ensureLoop()
      } else if (fx.type === 'teleport') {
        if (fx.fromSlot) {
          const p = slotCenter(fx.fromSlot)
          portalsRef.current.push({ x: p.x, y: p.y, start: now, duration: 380, color })
        }
        if (fx.toSlot) {
          const p = slotCenter(fx.toSlot)
          portalsRef.current.push({ x: p.x, y: p.y, start: now, duration: 380, color })
        }
        if (fx.fromSlot || fx.toSlot) ensureLoop()
      } else if (fx.type === 'handoff') {
        const p = slotCenter(fx.toSlot ?? 'command')
        setHandoff({ x: p.x, y: Math.max(90, p.y - 36), label: fx.label ?? '任务交接完成' })
        if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current)
        handoffTimerRef.current = setTimeout(() => {
          handoffTimerRef.current = null
          setHandoff(null)
        }, 950)
      }
    })

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current)
      window.removeEventListener('resize', resize)
      offState()
      offFx()
    }
  }, [])

  return (
    <div className="fx-overlay-root">
      <canvas ref={canvasRef} className="fx-overlay-canvas" />
      {handoff && (
        <div className="handoff-toast" style={{ left: handoff.x, top: handoff.y }}>
          <span className="handoff-icons">🧑‍🚀 🤝 👽</span>
          <span className="handoff-text">{handoff.label}</span>
        </div>
      )}
    </div>
  )
}
