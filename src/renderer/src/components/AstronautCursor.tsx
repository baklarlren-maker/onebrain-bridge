import React, { useEffect, useRef, useState } from 'react'
import type { FxTier, ThemeId } from '@shared/types'

interface Props {
  theme: ThemeId
  tier: FxTier
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  size: number
}

const MAX_PARTICLES = 64

/**
 * 零延迟光标伴飞系统：
 * - 保留 Windows 原生硬件指针（0.0ms 延迟，彻底消除跟手滞后感）；
 * - 宇航员/探测准星/宇宙飞船以轻盈失重惯性伴飞在指针右下方（+16, +16）；
 * - 按需启动 rAF：鼠标静止 220ms 且粒子消散后彻底停帧，平时 0% CPU/GPU 占用。
 */
export const AstronautCursor: React.FC<Props> = ({ theme, tier }) => {
  const companionRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [mode, setMode] = useState<'astronaut' | 'reticle' | 'ship'>('astronaut')

  useEffect(() => {
    if (tier === 'low') return

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d') ?? null
    const resize = (): void => {
      if (!canvas) return
      // 半分辨率粒子画布：视觉几乎无损，3K 屏像素填充量降为 1/4
      canvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5))
      canvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5))
    }
    resize()

    let targetX = -100
    let targetY = -100
    let curX = -100
    let curY = -100
    let angle = 0
    let dragging = false
    let hoveringInteractive = false
    let fastUntil = 0
    let lastMoveAt = 0
    let rafId = 0
    let lastMode: 'astronaut' | 'reticle' | 'ship' = 'astronaut'
    const particles: Particle[] = []

    const accentColor =
      theme === 'mars-outpost' ? '251, 146, 60' : theme === 'holo-blueprint' ? '125, 211, 252' : '56, 189, 248'

    const startLoop = (): void => {
      if (rafId) return
      rafId = requestAnimationFrame(loop)
    }

    const loop = (now: number): void => {
      rafId = 0
      curX += (targetX - curX) * 0.34
      curY += (targetY - curY) * 0.34

      const nextMode: 'astronaut' | 'reticle' | 'ship' =
        dragging || now < fastUntil ? 'ship' : hoveringInteractive ? 'reticle' : 'astronaut'
      if (nextMode !== lastMode) {
        lastMode = nextMode
        setMode(nextMode)
      }

      if (companionRef.current) {
        const ox = nextMode === 'reticle' ? 0 : 18
        const oy = nextMode === 'reticle' ? 0 : 18
        const rot = nextMode === 'ship' ? angle : 0
        companionRef.current.style.transform = `translate3d(${(curX + ox).toFixed(1)}px, ${(curY + oy).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`
      }

      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]
          p.x += p.vx
          p.y += p.vy
          p.life -= 0.06
          if (p.life <= 0) {
            particles.splice(i, 1)
            continue
          }
          ctx.fillStyle = `rgba(${accentColor}, ${(p.life * 0.72).toFixed(2)})`
          ctx.beginPath()
          ctx.arc(p.x * 0.5, p.y * 0.5, p.size * 0.5 * p.life, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      const settled = Math.hypot(targetX - curX, targetY - curY) < 0.8
      const idle = now - lastMoveAt > 240 && particles.length === 0 && settled && now >= fastUntil
      if (!idle) {
        rafId = requestAnimationFrame(loop)
      }
    }

    const onMove = (e: MouseEvent): void => {
      const dx = e.clientX - targetX
      const dy = e.clientY - targetY
      const speed = Math.hypot(dx, dy)
      targetX = e.clientX
      targetY = e.clientY
      lastMoveAt = performance.now()
      setVisible(true)

      const el = e.target as HTMLElement | null
      hoveringInteractive = Boolean(el?.closest('button, a, input, select, [data-interactive="true"]'))

      if (speed > 2) {
        angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90
      }

      if (dragging || speed > 18) {
        fastUntil = lastMoveAt + 220
        if (tier === 'high' && particles.length < MAX_PARTICLES) {
          particles.push({
            x: targetX + 12,
            y: targetY + 12,
            vx: -dx * 0.06 + (Math.random() - 0.5) * 0.6,
            vy: -dy * 0.06 + (Math.random() - 0.5) * 0.6,
            life: 1,
            size: 2 + Math.random() * 2
          })
        }
      }
      startLoop()
    }

    const onDown = (): void => {
      dragging = true
      startLoop()
    }
    const onUp = (): void => {
      dragging = false
    }
    const onLeave = (): void => {
      setVisible(false)
    }

    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMove, { passive: true })
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup', onUp)
    document.addEventListener('mouseleave', onLeave)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup', onUp)
      document.removeEventListener('mouseleave', onLeave)
    }
  }, [theme, tier])

  if (tier === 'low') return null

  return (
    <>
      <canvas ref={canvasRef} className="cursor-trail-canvas" />
      <div
        ref={companionRef}
        className={`astro-cursor ${visible ? 'show' : ''} mode-${mode}`}
        aria-hidden="true"
      >
        {mode === 'astronaut' && (
          <svg width="22" height="22" viewBox="0 0 28 28" fill="none">
            <circle cx="14" cy="10" r="6" fill="#e2f1ff" stroke="var(--accent)" strokeWidth="1.5" />
            <rect x="10" y="7.5" width="8" height="5" rx="2.5" fill="#0b1e3b" stroke="var(--accent)" strokeWidth="1" />
            <circle cx="12.5" cy="9.5" r="0.9" fill="#7dd3fc" />
            <rect x="9.5" y="16" width="9" height="8" rx="3" fill="#cbd5e1" stroke="var(--accent)" strokeWidth="1.2" />
            <circle cx="14" cy="19.5" r="1.4" fill="var(--accent)" />
          </svg>
        )}
        {mode === 'reticle' && (
          <svg width="24" height="24" viewBox="0 0 28 28" fill="none" className="spin-slow">
            <circle cx="14" cy="14" r="9" stroke="var(--accent)" strokeWidth="1.4" strokeDasharray="5 3" />
            <line x1="14" y1="2" x2="14" y2="6" stroke="var(--accent)" strokeWidth="1.4" />
            <line x1="14" y1="22" x2="14" y2="26" stroke="var(--accent)" strokeWidth="1.4" />
            <line x1="2" y1="14" x2="6" y2="14" stroke="var(--accent)" strokeWidth="1.4" />
            <line x1="22" y1="14" x2="26" y2="14" stroke="var(--accent)" strokeWidth="1.4" />
          </svg>
        )}
        {mode === 'ship' && (
          <svg width="24" height="24" viewBox="0 0 28 28" fill="none">
            <path d="M14 2L21 20L14 16.5L7 20L14 2Z" fill="#e2f1ff" stroke="var(--accent)" strokeWidth="1.5" />
            <circle cx="14" cy="11.5" r="2" fill="var(--accent)" />
            <path d="M11.5 19.5L14 26L16.5 19.5" fill="var(--warn)" opacity="0.9" />
          </svg>
        )}
      </div>
    </>
  )
}
