import React, { useEffect, useRef, useState } from 'react'
import type { EffectiveCompanion, FxTier, ThemeId } from '@shared/types'

interface Props {
  theme: ThemeId
  tier: FxTier
  companion: EffectiveCompanion
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  size: number
  gold?: boolean
}

const MAX_PARTICLES = 64

/**
 * 零延迟双风格关节伴随系统：
 * - 始终保留 Windows 0.0ms 原生硬件指针（严禁 cursor: none）；
 * - 风格 A (astronaut)：分体多关节 EVA 舱外宇航员（圆弧头盔 + 金色反光面罩 + PLSS 生命维持背包 + 独立四肢关节），
 *   根据鼠标位移累计步态相位驱动低重力「太空步 (Moonwalk)」、左右转身镜像与快移喷气飞翔，悬停按钮切换星轨仪准星；
 * - 风格 B (mech-bot)：悬浮战术侦察机器人（斜切护甲机身 + 随速度矢量追踪的光学主眼 + 摆动扫描臂 + 双离子推进器），
 *   悬停按钮切换六边形战术锁定框；
 * - 按需唤醒 rAF：静止 260ms 且粒子消散后自动彻底停帧（0% 空闲 CPU/GPU）。
 */
export const AstronautCursor: React.FC<Props> = ({ theme, tier, companion }) => {
  const companionRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  // 宇航员分体关节 refs（直接 DOM 驱动，0 React 重渲染）
  const astroFlipRef = useRef<SVGGElement | null>(null)
  const astroTorsoRef = useRef<SVGGElement | null>(null)
  const astroArmLRef = useRef<SVGGElement | null>(null)
  const astroArmRRef = useRef<SVGGElement | null>(null)
  const astroLegLRef = useRef<SVGGElement | null>(null)
  const astroLegRRef = useRef<SVGGElement | null>(null)
  const astroJetRef = useRef<SVGPathElement | null>(null)

  // 战术机器人分体关节 refs
  const botBodyRef = useRef<SVGGElement | null>(null)
  const botEyeRef = useRef<SVGGElement | null>(null)
  const botArmLRef = useRef<SVGGElement | null>(null)
  const botArmRRef = useRef<SVGGElement | null>(null)

  const [visible, setVisible] = useState(false)
  const [mode, setMode] = useState<'idle' | 'reticle' | 'boost'>('idle')

  useEffect(() => {
    if (tier === 'low' || companion === 'off') return

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d') ?? null
    const resize = (): void => {
      if (!canvas) return
      canvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5))
      canvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5))
    }
    resize()

    let targetX = -100
    let targetY = -100
    let curX = -100
    let curY = -100
    let velX = 0
    let velY = 0
    let stridePhase = 0
    let strideAmp = 0
    let facing = 1
    let angle = 0
    let dragging = false
    let hoveringInteractive = false
    let fastUntil = 0
    let lastMoveAt = 0
    let rafId = 0
    let lastMode: 'idle' | 'reticle' | 'boost' = 'idle'
    let canvasDirty = false
    const particles: Particle[] = []

    const accentRgb =
      theme === 'mars-outpost' ? '251, 146, 60' : theme === 'holo-blueprint' ? '125, 211, 252' : '56, 189, 248'
    const goldRgb = '251, 191, 36'

    const startLoop = (): void => {
      if (rafId) return
      rafId = requestAnimationFrame(loop)
    }

    const loop = (now: number): void => {
      rafId = 0
      const prevX = curX
      const prevY = curY
      curX += (targetX - curX) * 0.32
      curY += (targetY - curY) * 0.32
      velX = curX - prevX
      velY = curY - prevY
      const stepDist = Math.hypot(velX, velY)

      if (Math.abs(velX) > 0.35) {
        facing = velX >= 0 ? 1 : -1
      }

      if (stepDist > 0.3) {
        stridePhase += Math.min(0.65, stepDist * 0.16)
        strideAmp = Math.min(1, strideAmp + 0.18)
      } else {
        strideAmp *= 0.82
        if (strideAmp < 0.02) strideAmp = 0
      }

      const nextMode: 'idle' | 'reticle' | 'boost' =
        dragging || now < fastUntil ? 'boost' : hoveringInteractive ? 'reticle' : 'idle'
      if (nextMode !== lastMode) {
        lastMode = nextMode
        setMode(nextMode)
      }

      if (companionRef.current) {
        const ox = nextMode === 'reticle' ? 0 : 20
        const oy = nextMode === 'reticle' ? 0 : 18
        const rot = nextMode === 'boost' && companion === 'mech-bot' ? angle : 0
        companionRef.current.style.transform = `translate3d(${(curX + ox).toFixed(1)}px, ${(curY + oy).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`
      }

      // 宇航员太空步关节运动学
      if (companion === 'astronaut' && nextMode !== 'reticle') {
        const s = Math.sin(stridePhase) * strideAmp
        const bob = (Math.abs(Math.cos(stridePhase)) * -2.6) * strideAmp + Math.sin(now * 0.004) * 1.1
        const lean = nextMode === 'boost' ? 18 : 7 * strideAmp
        const legSwing = nextMode === 'boost' ? 20 : s * 30
        const armSwing = nextMode === 'boost' ? -24 : -s * 24

        if (astroFlipRef.current) {
          astroFlipRef.current.setAttribute(
            'transform',
            `translate(24 24) scale(${facing} 1) translate(-24 -24)`
          )
        }
        if (astroTorsoRef.current) {
          astroTorsoRef.current.setAttribute(
            'transform',
            `translate(0 ${bob.toFixed(2)}) rotate(${lean.toFixed(1)} 24 24)`
          )
        }
        if (astroLegLRef.current) {
          astroLegLRef.current.setAttribute('transform', `rotate(${legSwing.toFixed(1)} 22 31)`)
        }
        if (astroLegRRef.current) {
          astroLegRRef.current.setAttribute('transform', `rotate(${(-legSwing).toFixed(1)} 26 31)`)
        }
        if (astroArmLRef.current) {
          astroArmLRef.current.setAttribute('transform', `rotate(${armSwing.toFixed(1)} 19 21)`)
        }
        if (astroArmRRef.current) {
          astroArmRRef.current.setAttribute('transform', `rotate(${(-armSwing).toFixed(1)} 29 21)`)
        }
        if (astroJetRef.current) {
          const jetOp = nextMode === 'boost' ? 0.95 : strideAmp > 0.35 ? 0.45 : 0.1
          astroJetRef.current.setAttribute('opacity', jetOp.toFixed(2))
        }
      }

      // 战术机器人关节与光学眼追踪
      if (companion === 'mech-bot' && nextMode === 'idle') {
        const bank = Math.max(-14, Math.min(14, velX * 1.1))
        const eyeX = Math.max(-3, Math.min(3, velX * 0.45))
        const eyeY = Math.max(-2, Math.min(2, velY * 0.45))
        const armSweep = Math.sin(stridePhase) * 14 * strideAmp

        if (botBodyRef.current) {
          botBodyRef.current.setAttribute('transform', `rotate(${bank.toFixed(1)} 22 22)`)
        }
        if (botEyeRef.current) {
          botEyeRef.current.setAttribute('transform', `translate(${eyeX.toFixed(2)} ${eyeY.toFixed(2)})`)
        }
        if (botArmLRef.current) {
          botArmLRef.current.setAttribute('transform', `rotate(${armSweep.toFixed(1)} 12 22)`)
        }
        if (botArmRRef.current) {
          botArmRRef.current.setAttribute('transform', `rotate(${(-armSweep).toFixed(1)} 32 22)`)
        }
      }

      // 半分辨率微粒子尾迹（仅 High 档且画布有内容时清空重绘，Mid 档零画布填充消耗）
      if (tier === 'high' && ctx && canvas && (particles.length > 0 || canvasDirty)) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]
          p.x += p.vx
          p.y += p.vy
          p.life -= 0.055
          if (p.life <= 0) {
            particles.splice(i, 1)
            continue
          }
          ctx.fillStyle = `rgba(${p.gold ? goldRgb : accentRgb}, ${(p.life * 0.72).toFixed(2)})`
          ctx.beginPath()
          ctx.arc(p.x * 0.5, p.y * 0.5, Math.max(0.4, p.size * 0.5 * p.life), 0, Math.PI * 2)
          ctx.fill()
        }
        canvasDirty = particles.length > 0
      }

      const settled = Math.hypot(targetX - curX, targetY - curY) < 0.7 && strideAmp < 0.03
      const idle = now - lastMoveAt > 260 && particles.length === 0 && settled && now >= fastUntil
      if (!idle) {
        rafId = requestAnimationFrame(loop)
      }
    }

    const onMove = (e: MouseEvent): void => {
      if ((e.buttons & 1) === 0) dragging = false
      const dx = e.clientX - targetX
      const dy = e.clientY - targetY
      const speed = Math.hypot(dx, dy)
      targetX = e.clientX
      targetY = e.clientY
      lastMoveAt = performance.now()
      setVisible(true)

      const el = e.target
      hoveringInteractive = Boolean(
        el instanceof Element && el.closest('button, a, input, select, textarea, [data-interactive="true"]')
      )

      if (speed > 2) {
        angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90
      }

      const emitThreshold = companion === 'astronaut' ? 11 : 16
      if (dragging || speed > emitThreshold) {
        if (dragging || speed > 22) fastUntil = lastMoveAt + 240
        if (tier === 'high' && particles.length < MAX_PARTICLES) {
          particles.push({
            x: targetX + (companion === 'astronaut' ? 14 : 16),
            y: targetY + 22,
            vx: -dx * 0.05 + (Math.random() - 0.5) * 0.7,
            vy: -dy * 0.05 + (Math.random() - 0.5) * 0.7,
            life: 1,
            size: 1.8 + Math.random() * 2.2,
            gold: companion === 'astronaut' && Math.random() > 0.55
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
      dragging = false
      setVisible(false)
    }
    const onBlur = (): void => {
      dragging = false
    }

    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMove, { passive: true })
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('blur', onBlur)
    document.addEventListener('mouseleave', onLeave)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('mouseleave', onLeave)
    }
  }, [theme, tier, companion])

  if (tier === 'low' || companion === 'off') return null

  return (
    <>
      {tier === 'high' && <canvas ref={canvasRef} className="cursor-trail-canvas" />}
      <div
        ref={companionRef}
        className={`astro-cursor ${visible ? 'show' : ''} style-${companion} mode-${mode}`}
        aria-hidden="true"
      >
        {/* 风格 A：分体关节太空步 EVA 宇航员 + 星轨仪悬停环 */}
        {companion === 'astronaut' && mode === 'reticle' && (
          <svg width="30" height="30" viewBox="0 0 36 36" fill="none" className="spin-slow">
            <ellipse
              cx="18"
              cy="18"
              rx="14"
              ry="7"
              transform="rotate(-24 18 18)"
              stroke="var(--accent)"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            <circle cx="18" cy="18" r="10" stroke="var(--accent)" strokeWidth="1" opacity="0.55" />
            <circle cx="29" cy="12" r="2.2" fill="#fbbf24" />
            <circle cx="18" cy="18" r="2" fill="var(--accent)" />
          </svg>
        )}

        {companion === 'astronaut' && mode !== 'reticle' && (
          <svg width="38" height="42" viewBox="0 0 48 52" fill="none">
            <defs>
              <linearGradient id="evaVisor" x1="18" y1="8" x2="32" y2="18" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="48%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#78350f" />
              </linearGradient>
              <linearGradient id="evaSuit" x1="16" y1="18" x2="32" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#f8fafc" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
            </defs>
            <g ref={astroFlipRef}>
              <g ref={astroTorsoRef}>
                {/* PLSS 生命维持背包 + 通讯天线 + RCS 微喷气 */}
                <line x1="16" y1="15" x2="14" y2="6" stroke="#94a3b8" strokeWidth="1.3" strokeLinecap="round" />
                <circle cx="14" cy="5.5" r="1.4" fill="var(--accent)" />
                <rect x="12.5" y="18" width="6.5" height="12.5" rx="2.2" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
                <path
                  ref={astroJetRef}
                  d="M15.5 31 L11.5 39 L16.8 34.5 L15.5 31 Z"
                  fill="#fbbf24"
                  opacity="0.15"
                />

                {/* 后臂（左臂关节） */}
                <g ref={astroArmLRef}>
                  <path
                    d="M20 21 C17 24, 16.5 27, 17.5 30"
                    stroke="#cbd5e1"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                  <circle cx="17.5" cy="30.5" r="2.2" fill="#64748b" />
                </g>

                {/* 后腿（左腿关节 + 登月靴） */}
                <g ref={astroLegLRef}>
                  <path d="M22 31 L20.5 41.5" stroke="#cbd5e1" strokeWidth="4.8" strokeLinecap="round" />
                  <rect x="18" y="40.5" width="7" height="3.6" rx="1.6" fill="#475569" stroke="#e2e8f0" strokeWidth="0.7" />
                </g>

                {/* 航天服躯干 + 胸口生命控制模块 */}
                <rect x="18.5" y="18.5" width="11.5" height="14" rx="4.5" fill="url(#evaSuit)" stroke="#94a3b8" strokeWidth="1" />
                <rect x="21.5" y="21.5" width="6" height="4.8" rx="1.2" fill="#1e293b" stroke="var(--accent)" strokeWidth="0.8" />
                <circle cx="23.5" cy="23.9" r="0.9" fill="#34d399" />
                <circle cx="26" cy="23.9" r="0.9" fill="#38bdf8" />
                {/* 红色任务肩带环 */}
                <line x1="19" y1="28.5" x2="29.5" y2="28.5" stroke="#ef4444" strokeWidth="1.5" />

                {/* 前腿（右腿关节 + 登月靴） */}
                <g ref={astroLegRRef}>
                  <path d="M26 31 L27.5 41.5" stroke="#f1f5f9" strokeWidth="4.8" strokeLinecap="round" />
                  <rect x="25" y="40.5" width="7.2" height="3.6" rx="1.6" fill="#334155" stroke="#f8fafc" strokeWidth="0.8" />
                </g>

                {/* 前臂（右臂关节） */}
                <g ref={astroArmRRef}>
                  <path
                    d="M28.5 21 C31.5 24, 32 27.5, 30.5 30"
                    stroke="#f8fafc"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                  <circle cx="30.5" cy="30.5" r="2.2" fill="#475569" />
                </g>

                {/* 圆弧 EVA 头盔 + 金色反光曲面面罩 + 高光弧 */}
                <circle cx="24.5" cy="12.5" r="7.5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.1" />
                <path
                  d="M21 9 C26 7.8, 31 9.8, 30.8 14 C30.5 16.8, 25.5 17.5, 21 16 C19.5 15.2, 19.5 9.8, 21 9 Z"
                  fill="url(#evaVisor)"
                  stroke="#334155"
                  strokeWidth="0.8"
                />
                <path
                  d="M22.5 10.2 C25.2 9.5, 27.8 10.3, 28.6 11.8"
                  stroke="#fffbeb"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  opacity="0.9"
                />
              </g>
            </g>
          </svg>
        )}

        {/* 风格 B：悬浮战术侦察机器人（斜切护甲 + 矢量光学眼 + 双离子推进） */}
        {companion === 'mech-bot' && mode === 'reticle' && (
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" className="spin-slow">
            <polygon
              points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5"
              stroke="var(--accent)"
              strokeWidth="1.3"
              strokeDasharray="6 3"
            />
            <circle cx="16" cy="16" r="2.2" fill="var(--accent)" />
          </svg>
        )}

        {companion === 'mech-bot' && mode === 'boost' && (
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
            <path d="M16 2 L25 22 L16 17.5 L7 22 Z" fill="#e2f1ff" stroke="var(--accent)" strokeWidth="1.5" />
            <circle cx="16" cy="12.5" r="2.2" fill="var(--accent)" />
            <path d="M13 21 L16 30 L19 21 Z" fill="var(--warn)" opacity="0.92" />
          </svg>
        )}

        {companion === 'mech-bot' && mode === 'idle' && (
          <svg width="34" height="36" viewBox="0 0 44 46" fill="none">
            <g ref={botBodyRef}>
              {/* 顶部战术天线 */}
              <line x1="22" y1="9" x2="22" y2="4" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="22" cy="3.5" r="1.6" fill="var(--accent)" />

              {/* 左侧扫描臂 */}
              <g ref={botArmLRef}>
                <path d="M12 20 L6.5 24 L8.5 28" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="8.5" cy="28.5" r="1.6" fill="var(--accent)" />
              </g>
              {/* 右侧扫描臂 */}
              <g ref={botArmRRef}>
                <path d="M32 20 L37.5 24 L35.5 28" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="35.5" cy="28.5" r="1.6" fill="var(--accent)" />
              </g>

              {/* 斜切护甲头身一体化机壳 */}
              <path
                d="M14 10 L30 10 L34 16 L32 29 L26 33 L18 33 L12 29 L10 16 Z"
                fill="#1e293b"
                stroke="var(--accent)"
                strokeWidth="1.5"
              />
              {/* 光学目镜槽 */}
              <rect x="14" y="14.5" width="16" height="8.5" rx="3" fill="#040b18" stroke="var(--border-strong)" strokeWidth="1" />
              {/* 随速度矢量移动的光学主眼 */}
              <g ref={botEyeRef}>
                <circle cx="22" cy="18.8" r="2.7" fill="var(--accent)" />
                <circle cx="22.8" cy="18" r="0.9" fill="#ffffff" />
              </g>
              {/* 底部双离子悬停喷口 */}
              <path d="M16 33 L18 41 L20 33 Z" fill="var(--accent)" opacity="0.75" />
              <path d="M24 33 L26 41 L28 33 Z" fill="var(--accent)" opacity="0.75" />
            </g>
          </svg>
        )}
      </div>
    </>
  )
}
