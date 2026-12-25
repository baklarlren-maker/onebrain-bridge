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
  label?: string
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
 * 全透明穿透特效层（?overlay=1）：浮在所有原生窗口上方但不拦截鼠标点击。
 * 绘制跨窗口的「派单光束」「曲率跃迁」「传送门互换」与「外星人握手微动效」。
 */
export const FxOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stateRef = useRef<ShellState | null>(null)
  const beamsRef = useRef<ActiveBeam[]>([])
  const warpsRef = useRef<ActiveWarp[]>([])
  const portalsRef = useRef<ActivePortal[]>([])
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

      if (fx.type === 'beam') {
        const p1 = slotCenter(fx.fromSlot ?? 'command')
        const p2 = slotCenter(fx.toSlot ?? 'doubao')
        beamsRef.current.push({
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          cx: (p1.x + p2.x) / 2,
          cy: Math.min(p1.y, p2.y) - 110,
          start: now,
          duration: 560,
          color,
          label: fx.label
        })
      } else if (fx.type === 'warp') {
        warpsRef.current.push({ start: now, duration: 320, color })
      } else if (fx.type === 'teleport') {
        if (fx.fromSlot) {
          const p = slotCenter(fx.fromSlot)
          portalsRef.current.push({ x: p.x, y: p.y, start: now, duration: 420, color })
        }
        if (fx.toSlot) {
          const p = slotCenter(fx.toSlot)
          portalsRef.current.push({ x: p.x, y: p.y, start: now, duration: 420, color })
        }
      } else if (fx.type === 'handoff') {
        const p = slotCenter(fx.toSlot ?? 'command')
        setHandoff({ x: p.x, y: Math.max(90, p.y - 40), label: fx.label ?? '任务交接完成' })
        setTimeout(() => setHandoff(null), 950)
      }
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
      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        // 1. 曲率跃迁星线拉伸
        for (let i = warpsRef.current.length - 1; i >= 0; i--) {
          const w = warpsRef.current[i]
          const t = (now - w.start) / w.duration
          if (t >= 1) {
            warpsRef.current.splice(i, 1)
            continue
          }
          const cx = canvas.width / 2
          const cy = canvas.height / 2
          const alpha = Math.sin(t * Math.PI) * 0.65
          ctx.strokeStyle = w.color
          ctx.globalAlpha = alpha
          ctx.lineWidth = 1.6
          for (let k = 0; k < 44; k++) {
            const ang = (k / 44) * Math.PI * 2 + 0.13
            const r1 = 40 + t * 280
            const r2 = r1 + 90 + t * 340
            ctx.beginPath()
            ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1)
            ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2)
            ctx.stroke()
          }
          ctx.globalAlpha = 1
        }

        // 2. 派单贝塞尔光束 + 命中冲击波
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
          ctx.shadowBlur = 14
          ctx.lineWidth = 2.6
          ctx.globalAlpha = 1 - t * 0.55
          ctx.beginPath()
          const steps = 28
          const headT = Math.min(1, t * 1.25)
          const tailT = Math.max(0, headT - 0.35)
          for (let s = 0; s <= steps; s++) {
            const u = tailT + (headT - tailT) * (s / steps)
            const p = quadPt(u, b.x1, b.y1, b.cx, b.cy, b.x2, b.y2)
            if (s === 0) ctx.moveTo(p.x, p.y)
            else ctx.lineTo(p.x, p.y)
          }
          ctx.stroke()

          // 光弹头部
          const head = quadPt(headT, b.x1, b.y1, b.cx, b.cy, b.x2, b.y2)
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.arc(head.x, head.y, 5, 0, Math.PI * 2)
          ctx.fill()

          // 命中后脉冲环
          if (t > 0.65) {
            const rt = (t - 0.65) / 0.35
            ctx.globalAlpha = 1 - rt
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.arc(b.x2, b.y2, 14 + rt * 64, 0, Math.PI * 2)
            ctx.stroke()
          }
          ctx.restore()
        }

        // 3. 传送门互换光环
        for (let i = portalsRef.current.length - 1; i >= 0; i--) {
          const p = portalsRef.current[i]
          const t = (now - p.start) / p.duration
          if (t >= 1) {
            portalsRef.current.splice(i, 1)
            continue
          }
          ctx.save()
          ctx.strokeStyle = p.color
          ctx.shadowColor = p.color
          ctx.shadowBlur = 16
          ctx.globalAlpha = Math.sin(t * Math.PI)
          ctx.lineWidth = 2.4
          ctx.setLineDash([8, 5])
          ctx.beginPath()
          ctx.arc(p.x, p.y, 20 + t * 55, t * 4, t * 4 + Math.PI * 2)
          ctx.stroke()
          ctx.restore()
        }
      }
      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(rafId)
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
