import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  NATIVE_SLOTS,
  type DockInfo,
  type FxEvent,
  type LayoutResult,
  type NativeSlotId,
  type Rect,
  type ShellState,
  type SlotId,
  type ThemeId,
  type TintShieldLevel
} from '@shared/types'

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

interface OverlaySyncSlice {
  layout: LayoutResult | null
  dock: Partial<Record<NativeSlotId, DockInfo>>
  theme: ThemeId
  tintShield: TintShieldLevel
  observatoryMode: boolean
  hasMaximizedApp: boolean
}

const SLOT_HEADER_INSET = 27

/**
 * 全透明穿透特效与全域融色滤光层（?overlay=1）：
 * 1. 按需唤醒 rAF 动画 —— 无光束/跃迁播放时 0 帧循环（0% 显卡占用）；
 * 2. 静态 DOM/CSS「全域主题融色滤光罩」—— 在外部原生实窗（反重力/飞书/豆包/Gemini/Obsidian）上方叠加
 *    0.0ms 完全鼠标穿透（setIgnoreMouseEvents(true)）的主题色调融合玻璃罩，彻底消除刺眼纯白与突兀黑框割裂！
 */
export const FxOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stateRef = useRef<Partial<ShellState> | null>(null)
  const beamsRef = useRef<ActiveBeam[]>([])
  const warpsRef = useRef<ActiveWarp[]>([])
  const portalsRef = useRef<ActivePortal[]>([])
  const handoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [handoff, setHandoff] = useState<{ x: number; y: number; label: string } | null>(null)
  const [overlaySlice, setOverlaySlice] = useState<OverlaySyncSlice>({
    layout: null,
    dock: {},
    theme: 'deep-space',
    tintShield: 'off',
    observatoryMode: false,
    hasMaximizedApp: false
  })

  useEffect(() => {
    document.documentElement.classList.add('fx-overlay-mode')
    document.body.classList.add('fx-overlay-mode')

    const applySlice = (s: Partial<ShellState> | null): void => {
      if (!s) return
      stateRef.current = s
      const nextTheme = s.theme ?? 'deep-space'
      document.documentElement.setAttribute('data-theme', nextTheme)
      setOverlaySlice({
        layout: s.layout ?? null,
        dock: s.dock ?? {},
        theme: nextTheme,
        tintShield: s.tintShield ?? 'off',
        observatoryMode: Boolean(s.observatoryMode),
        hasMaximizedApp: Boolean(s.hasMaximizedApp)
      })
    }

    void window.starbridge.getState().then((s) => applySlice(s))
    const offState = window.starbridge.onState((s) => applySlice(s))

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
      const r: Rect | undefined = slot ? s?.layout?.slots[slot] : undefined
      if (r) return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
      return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 }
    }

    const themeColor = (): string => {
      const t = stateRef.current?.theme
      if (t === 'mars-outpost') return '#fb923c'
      if (t === 'cyber-mech') return '#00f5a0'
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

  // 计算当前在屏幕上真实露出的外部原生实窗区域（最大化任意应用或观景态时 0ms 清空，绝不残留透明浮框）
  const tintedNativeRects = useMemo(() => {
    if (
      overlaySlice.observatoryMode ||
      overlaySlice.hasMaximizedApp ||
      overlaySlice.tintShield === 'off' ||
      !overlaySlice.layout
    ) {
      return []
    }
    const out: Array<{ slot: NativeSlotId; rect: Rect }> = []
    for (const slot of NATIVE_SLOTS) {
      const r = overlaySlice.layout.slots[slot]
      const st = overlaySlice.dock[slot]?.status
      if (!r || st !== 'docked') continue
      if (r.h <= SLOT_HEADER_INSET + 32) continue
      out.push({
        slot,
        rect: {
          x: r.x + 1,
          y: r.y + SLOT_HEADER_INSET,
          w: Math.max(40, r.w - 2),
          h: Math.max(30, r.h - SLOT_HEADER_INSET - 1)
        }
      })
    }
    return out
  }, [overlaySlice])

  return (
    <div className="fx-overlay-root" data-theme={overlaySlice.theme}>
      {tintedNativeRects.map(({ slot, rect }) => (
        <div
          key={slot}
          className={`tint-shield-pane level-${overlaySlice.tintShield}`}
          style={{
            left: rect.x,
            top: rect.y,
            width: rect.w,
            height: rect.h
          }}
        />
      ))}
      <canvas ref={canvasRef} className="fx-overlay-canvas" />
      {handoff && (
        <div className="handoff-toast" style={{ left: handoff.x, top: handoff.y }}>
          <span className="handoff-icons">🧑‍🚀 🤝 🤖</span>
          <span className="handoff-text">{handoff.label}</span>
        </div>
      )}
    </div>
  )
}
