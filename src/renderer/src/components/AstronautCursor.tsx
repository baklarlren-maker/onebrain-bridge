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

const MAX_PARTICLES = 120

/**
 * 宇航员光标（失重惯性漂浮）+ 悬停按钮变形成「探测准星」+ 快速划动/拖拽切换为「宇宙飞船 + 粒子尾焰」。
 * 仅在星桥外壳区域生效；进入原生窗口后由系统自动恢复标准光标，零打字干扰。
 */
export const AstronautCursor: React.FC<Props> = ({ theme, tier }) => {
  const cursorRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [mode, setMode] = useState<'astronaut' | 'reticle' | 'ship'>('astronaut')

  useEffect(() => {
    if (tier === 'low') {
      document.body.classList.remove('custom-cursor-active')
      return
    }
    document.body.classList.add('custom-cursor-active')

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d') ?? null
    if (canvas) {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }

    let targetX = -100
    let targetY = -100
    let curX = -100
    let curY = -100
    let angle = 0
    let dragging = false
    let hoveringInteractive = false
    let fastTimer = 0
    const particles: Particle[] = []

    const accentColor =
      theme === 'mars-outpost' ? '251, 146, 60' : theme === 'holo-blueprint' ? '125, 211, 252' : '56, 189, 248'

    const onResize = (): void => {
      if (!canvas) return
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }

    const onMove = (e: MouseEvent): void => {
      const dx = e.clientX - targetX
      const dy = e.clientY - targetY
      const speed = Math.hypot(dx, dy)
      targetX = e.clientX
      targetY = e.clientY
      setVisible(true)

      const el = e.target as HTMLElement | null
      hoveringInteractive = Boolean(el?.closest('button, a, input, select, [data-interactive="true"]'))

      if (speed > 2) {
        angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90
      }

      if (dragging || speed > 16) {
        fastTimer = performance.now() + 260
        if (tier === 'high' && particles.length < MAX_PARTICLES) {
          for (let i = 0; i < 2; i++) {
            particles.push({
              x: targetX + (Math.random() - 0.5) * 4,
              y: targetY + (Math.random() - 0.5) * 4,
              vx: -dx * 0.08 + (Math.random() - 0.5) * 0.8,
              vy: -dy * 0.08 + (Math.random() - 0.5) * 0.8,
              life: 1,
              size: 1.5 + Math.random() * 2.2
            })
          }
        }
      }
    }

    const onDown = (): void => {
      dragging = true
    }
    const onUp = (): void => {
      dragging = false
    }
    const onLeave = (): void => {
      setVisible(false)
    }

    window.addEventListener('resize', onResize)
    window.addEventListener('mousemove', onMove, { passive: true })
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup', onUp)
    document.addEventListener('mouseleave', onLeave)

    let rafId = 0
    let lastMode: 'astronaut' | 'reticle' | 'ship' = 'astronaut'

    const loop = (now: number): void => {
      // 失重弹簧惯性跟随
      curX += (targetX - curX) * 0.24
      curY += (targetY - curY) * 0.24

      const nextMode: 'astronaut' | 'reticle' | 'ship' =
        dragging || now < fastTimer ? 'ship' : hoveringInteractive ? 'reticle' : 'astronaut'
      if (nextMode !== lastMode) {
        lastMode = nextMode
        setMode(nextMode)
      }

      if (cursorRef.current) {
        const bob = nextMode === 'astronaut' ? Math.sin(now * 0.005) * 2.5 : 0
        const rot = nextMode === 'ship' ? angle : nextMode === 'astronaut' ? Math.sin(now * 0.003) * 8 : 0
        cursorRef.current.style.transform = `translate3d(${curX}px, ${curY + bob}px, 0) rotate(${rot}deg)`
      }

      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]
          p.x += p.vx
          p.y += p.vy
          p.life -= 0.045
          if (p.life <= 0) {
            particles.splice(i, 1)
            continue
          }
          ctx.fillStyle = `rgba(${accentColor}, ${(p.life * 0.75).toFixed(2)})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      rafId = requestAnimationFrame(loop)
    }

    rafId = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(rafId)
      document.body.classList.remove('custom-cursor-active')
      window.removeEventListener('resize', onResize)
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
        ref={cursorRef}
        className={`astro-cursor ${visible ? 'show' : ''} mode-${mode}`}
        aria-hidden="true"
      >
        {mode === 'astronaut' && (
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
            <circle cx="14" cy="10" r="6" fill="#e2f1ff" stroke="var(--accent)" strokeWidth="1.5" />
            <rect x="10" y="7.5" width="8" height="5" rx="2.5" fill="#0b1e3b" stroke="var(--accent)" strokeWidth="1" />
            <circle cx="12.5" cy="9.5" r="0.9" fill="#7dd3fc" />
            <rect x="9.5" y="16" width="9" height="8" rx="3" fill="#cbd5e1" stroke="var(--accent)" strokeWidth="1.2" />
            <rect x="6.5" y="16.5" width="3" height="5.5" rx="1.5" fill="#94a3b8" />
            <rect x="18.5" y="16.5" width="3" height="5.5" rx="1.5" fill="#94a3b8" />
            <circle cx="14" cy="19.5" r="1.4" fill="var(--accent)" />
          </svg>
        )}
        {mode === 'reticle' && (
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" className="spin-slow">
            <circle cx="14" cy="14" r="9" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="5 3" />
            <circle cx="14" cy="14" r="2.2" fill="var(--accent)" />
            <line x1="14" y1="1" x2="14" y2="6" stroke="var(--accent)" strokeWidth="1.5" />
            <line x1="14" y1="22" x2="14" y2="27" stroke="var(--accent)" strokeWidth="1.5" />
            <line x1="1" y1="14" x2="6" y2="14" stroke="var(--accent)" strokeWidth="1.5" />
            <line x1="22" y1="14" x2="27" y2="14" stroke="var(--accent)" strokeWidth="1.5" />
          </svg>
        )}
        {mode === 'ship' && (
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <path d="M14 2L21 20L14 16.5L7 20L14 2Z" fill="#e2f1ff" stroke="var(--accent)" strokeWidth="1.5" />
            <circle cx="14" cy="11.5" r="2" fill="var(--accent)" />
            <path d="M11.5 19.5L14 26L16.5 19.5" fill="var(--warn)" opacity="0.9" />
          </svg>
        )}
      </div>
    </>
  )
}
