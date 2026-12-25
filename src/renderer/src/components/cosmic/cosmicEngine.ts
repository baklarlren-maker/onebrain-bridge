// 星桥 · OneBrain Bridge v4.4 纯 Canvas 2D 深空 6 级宇宙渲染内核（Intel Arc 2GB 核显双档护航）
import type { DeckId, FxTier, ThemeId } from '@shared/types'
import {
  COSMIC_MAX_S,
  COSMIC_MIN_S,
  COSMIC_PORTALS,
  DECK_COSMIC_TARGETS,
  PLANETS,
  REAL_NEARBY_STARS,
  THEME_OBSERVATORY_DEFAULT,
  clampScale,
  formatPhysicalSpan,
  getNearestPortal,
  layerWeight,
  proj3,
  type CosmicPortalDef,
  type CosmicScaleId,
  type PlanetDef
} from './cosmicData'

export interface CosmicHudSnapshot {
  s: number
  portal: CosmicPortalDef
  spanText: string
  meta: string
  selectedBody: string | null
  tourActive: boolean
  tourDir: 1 | -1
  showOrbits: boolean
  showLabels: boolean
  timeSpeed: number
  followDeck: boolean
  entryWarpActive: boolean
}

interface BgStar {
  x: number
  y: number
  z: number
  sz: number
  a: number
  c: string
}

interface BeltParticle {
  r: number
  a: number
  y: number
  spd: number
  sz: number
}

interface ClickableHit {
  key: string
  x: number
  y: number
  r: number
}

function createRng(seed = 20261225): { rand: () => number; randn: () => number } {
  let state = seed >>> 0
  const rand = (): number => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  const randn = (): number =>
    Math.sqrt(-2 * Math.log(Math.max(1e-6, rand()))) * Math.cos(2 * Math.PI * rand())
  return { rand, randn }
}

interface ParticleBank {
  bg: BgStar[]
  asteroids: BeltParticle[]
  kuiper: BeltParticle[]
  oort: Array<[number, number, number, number]>
  nearbyCloud: Array<[number, number, number, number, string]>
  milkyWay: Array<[number, number, number, number, string, number]>
}

let cachedBank: ParticleBank | null = null

function getParticleBank(): ParticleBank {
  if (cachedBank) return cachedBank
  const { rand, randn } = createRng(20261225)

  const bg: BgStar[] = Array.from({ length: 640 }, () => ({
    x: (rand() - 0.5) * 2,
    y: (rand() - 0.5) * 2,
    z: rand(),
    sz: 0.6 + rand() * 1.3,
    a: 0.22 + rand() * 0.62,
    c: rand() < 0.22 ? '#a9d1ff' : rand() < 0.38 ? '#ffe2b8' : '#ffffff'
  }))

  const asteroids: BeltParticle[] = Array.from({ length: 320 }, () => ({
    r: 2.02 + rand() * 0.42,
    a: rand() * Math.PI * 2,
    y: (rand() - 0.5) * 0.12,
    spd: 0.18 + rand() * 0.12,
    sz: 0.8 + rand() * 1.2
  }))

  const kuiper: BeltParticle[] = Array.from({ length: 260 }, () => ({
    r: 6.9 + rand() * 2.2,
    a: rand() * Math.PI * 2,
    y: (rand() - 0.5) * 0.52,
    spd: 0.003 + rand() * 0.003,
    sz: 0.8 + rand() * 1.3
  }))

  const oort: Array<[number, number, number, number]> = Array.from({ length: 280 }, () => {
    const u = rand() * 2 - 1
    const th = rand() * Math.PI * 2
    const rr = 1.45 + rand() * 1.05
    const s = Math.sqrt(Math.max(0, 1 - u * u))
    return [rr * s * Math.cos(th), rr * u, rr * s * Math.sin(th), 0.7 + rand() * 1.3]
  })

  // 近邻 150 光年球域程序化光谱星云（烘托 12 颗真实测距亮星地标）
  const spectralPalette = ['#9bc4ff', '#cfe3ff', '#fff4d8', '#ffe0a8', '#ffb578']
  const nearbyCloud: Array<[number, number, number, number, string]> = Array.from({ length: 420 }, () => {
    const u = rand() * 2 - 1
    const th = rand() * Math.PI * 2
    const rad = Math.cbrt(rand()) * 135
    const s = Math.sqrt(Math.max(0, 1 - u * u))
    const c = spectralPalette[Math.floor(rand() * spectralPalette.length)]
    return [rad * s * Math.cos(th), rad * u, rad * s * Math.sin(th), 0.7 + rand() * 1.4, c]
  })

  // 银河系 4 旋臂 + 中心棒状核球 + H-II 星云（2,600 精炼粒子）
  const milkyWay: Array<[number, number, number, number, string, number]> = []
  for (let i = 0; i < 2600; i++) {
    if (i < 480) {
      const bx = randn() * 0.26
      const bz = randn() * 0.12
      const by = randn() * 0.07
      const ang = 0.45
      const x = bx * Math.cos(ang) - bz * Math.sin(ang)
      const z = bx * Math.sin(ang) + bz * Math.cos(ang)
      milkyWay.push([x, by, z, 1.0 + rand() * 1.5, i % 4 === 0 ? '#fff7db' : '#ffcf7d', 0.84])
    } else {
      const arm = i % 4
      const t = Math.pow(rand(), 0.78)
      const r = 0.16 + t * 1.15
      const baseA = arm * (Math.PI / 2) + r * 3.55
      const spread = (0.14 + 0.24 * t) * randn()
      const ang = baseA + spread
      const x = r * Math.cos(ang)
      const z = r * Math.sin(ang)
      const y = randn() * (0.035 + 0.025 * (1 - t))
      const isHII = rand() < 0.055 && t > 0.22 && t < 0.85
      let col = '#cfe4ff'
      if (isHII) col = '#ff63b1'
      else if (r < 0.42) col = '#ffe0a3'
      else if (rand() < 0.35) col = '#7dc4ff'
      else if (rand() < 0.2) col = '#ffd29c'
      milkyWay.push([
        x,
        y,
        z,
        isHII ? 2.4 + rand() * 1.4 : 0.9 + rand() * 1.3,
        col,
        isHII ? 0.78 : 0.38 + 0.52 * (1 - t * 0.5)
      ])
    }
  }

  cachedBank = { bg, asteroids, kuiper, oort, nearbyCloud, milkyWay }
  return cachedBank
}

export class CosmicRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private bank: ParticleBank

  private W = 960
  private H = 540
  private resScale = 0.5

  private S = 5.85
  private targetS = 5.85
  private yaw = 0.38
  private pitch = 0.56
  private targetYaw = 0.38
  private targetPitch = 0.56
  private timeSec = 0
  private timeSpeed = 1.0

  private showOrbits = true
  private showLabels = true
  private tourActive = false
  private tourDir: 1 | -1 = -1
  private selectedBody: string | null = null
  private followDeck = true

  private theme: ThemeId = 'deep-space'
  private tier: FxTier = 'high'
  private interactive = true
  private rightInset = 0

  private entryWarp: {
    startMs: number
    durationMs: number
    fromS: number
    toS: number
    fromPitch: number
    toPitch: number
  } | null = null

  private drag = false
  private downX = 0
  private downY = 0
  private lastX = 0
  private lastY = 0
  private clickableHits: ClickableHit[] = []

  private rafId = 0
  private paused = false
  private lastFrameMs = 0
  private lastHudPushMs = 0
  private slowFrames = 0
  private lowReported = false

  private onHudUpdate?: (snap: CosmicHudSnapshot) => void
  private onLowFps?: (low: boolean) => void

  constructor(
    canvas: HTMLCanvasElement,
    opts: {
      onHudUpdate?: (snap: CosmicHudSnapshot) => void
      onLowFps?: (low: boolean) => void
    } = {}
  ) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    this.ctx = ctx
    this.bank = getParticleBank()
    this.onHudUpdate = opts.onHudUpdate
    this.onLowFps = opts.onLowFps
    this.resize()
  }

  resize(): void {
    const cssW = Math.max(320, window.innerWidth)
    const cssH = Math.max(240, window.innerHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    this.resScale = this.interactive ? dpr : 0.5
    this.W = cssW
    this.H = cssH
    this.canvas.width = Math.max(1, Math.round(cssW * this.resScale))
    this.canvas.height = Math.max(1, Math.round(cssH * this.resScale))
    this.ctx.setTransform(this.resScale, 0, 0, this.resScale, 0, 0)
  }

  configure(opts: { theme: ThemeId; tier: FxTier; interactive: boolean; rightInset?: number }): void {
    const wasInteractive = this.interactive
    const prevTheme = this.theme
    this.theme = opts.theme
    this.tier = opts.tier
    this.interactive = opts.interactive
    this.rightInset = Math.max(0, opts.rightInset ?? 0)

    if (wasInteractive !== opts.interactive) {
      this.resize()
      if (opts.interactive && opts.theme === 'mars-outpost' && !this.entryWarp) {
        const marsDef = THEME_OBSERVATORY_DEFAULT['mars-outpost']
        this.targetS = marsDef.s
        this.targetPitch = marsDef.pitch
        this.selectedBody = marsDef.body
      }
      if (!opts.interactive) {
        this.tourActive = false
        this.selectedBody = null
      }
    } else if (prevTheme !== opts.theme && opts.interactive && opts.theme === 'mars-outpost') {
      const marsDef = THEME_OBSERVATORY_DEFAULT['mars-outpost']
      this.targetS = marsDef.s
      this.targetPitch = marsDef.pitch
      this.selectedBody = marsDef.body
    }

    if (this.tier === 'low') {
      this.stopLoop()
      this.drawFrame(performance.now(), true)
      this.pushHud(true)
    } else {
      this.startLoop()
      this.pushHud(true)
    }
  }

  /** 开机 2.2s 电影级「银河系 → 太阳系 → 地月」跃迁降落入场 */
  playEntryWarp(fromS = 5.85, toS = 0.45, durationMs = 2200): void {
    this.tourActive = false
    this.S = clampScale(fromS)
    this.targetS = clampScale(toS)
    this.pitch = 0.62
    this.yaw = 0.35
    this.targetPitch = 0.30
    this.entryWarp = {
      startMs: performance.now(),
      durationMs,
      fromS: this.S,
      toS: this.targetS,
      fromPitch: 0.62,
      toPitch: 0.30
    }
    this.pushHud(true)
    if (this.tier === 'low') {
      this.entryWarp = null
      this.S = this.targetS
      this.pitch = 0.30
      this.drawFrame(performance.now(), true)
    } else {
      this.startLoop()
    }
  }

  applyDeckTarget(deck: DeckId): void {
    if (!this.followDeck || this.entryWarp || this.tourActive) return
    const t = DECK_COSMIC_TARGETS[deck]
    if (!t) return
    this.targetS = t.s
    this.targetPitch = t.pitch
    if (this.tier === 'low') {
      this.S = t.s
      this.pitch = t.pitch
      this.drawFrame(performance.now(), true)
    }
    this.pushHud(true)
  }

  setScale(s: number, lockManual = true): void {
    this.entryWarp = null
    this.tourActive = false
    if (lockManual) this.followDeck = false
    this.targetS = clampScale(s)
    if (this.tier === 'low') {
      this.S = this.targetS
      this.drawFrame(performance.now(), true)
    }
    this.pushHud(true)
  }

  zoomBy(delta: number): void {
    this.setScale(this.targetS + delta, true)
  }

  jumpToPortal(id: CosmicScaleId): void {
    const p = COSMIC_PORTALS.find((x) => x.id === id)
    if (!p) return
    this.entryWarp = null
    this.tourActive = false
    this.followDeck = false
    this.targetS = p.s
    this.targetPitch = p.pitch
    this.targetYaw = p.yaw
    if (this.tier === 'low') {
      this.S = p.s
      this.pitch = p.pitch
      this.yaw = p.yaw
      this.drawFrame(performance.now(), true)
    }
    this.pushHud(true)
  }

  selectBody(key: string | null, jump = false): void {
    this.selectedBody = key
    if (jump && key) {
      const targetMap: Record<string, number> = {
        earth: 0.45,
        moon: 0.45,
        sun: 1.45,
        mercury: 2.55,
        venus: 2.62,
        mars: 2.72,
        jupiter: 3.75,
        saturn: 3.92,
        uranus: 4.10,
        neptune: 4.22,
        nearby: 4.95,
        milkyway: 5.85
      }
      if (targetMap[key] !== undefined) {
        this.setScale(targetMap[key], true)
      }
    }
    this.pushHud(true)
  }

  toggleTour(dir: 1 | -1): void {
    this.entryWarp = null
    if (this.tourActive && this.tourDir === dir) {
      this.tourActive = false
      this.pushHud(true)
      return
    }
    this.tourDir = dir
    this.tourActive = true
    this.followDeck = false
    if (dir < 0 && this.S < 0.85) {
      this.S = 5.85
      this.targetS = 5.85
    } else if (dir > 0 && this.S > 5.5) {
      this.S = 0.45
      this.targetS = 0.45
    }
    this.startLoop()
    this.pushHud(true)
  }

  setShowOrbits(v: boolean): void {
    this.showOrbits = v
    if (this.tier === 'low') this.drawFrame(performance.now(), true)
    this.pushHud(true)
  }

  setShowLabels(v: boolean): void {
    this.showLabels = v
    if (this.tier === 'low') this.drawFrame(performance.now(), true)
    this.pushHud(true)
  }

  setTimeSpeed(spd: number): void {
    this.timeSpeed = Math.max(0, Math.min(20, spd))
    this.pushHud(true)
  }

  setFollowDeck(v: boolean, currentDeck: DeckId): void {
    this.followDeck = v
    if (v) this.applyDeckTarget(currentDeck)
    this.pushHud(true)
  }

  onPointerDown(clientX: number, clientY: number): void {
    this.entryWarp = null
    this.drag = true
    this.downX = clientX
    this.downY = clientY
    this.lastX = clientX
    this.lastY = clientY
  }

  onPointerMove(clientX: number, clientY: number): void {
    if (!this.drag) return
    this.targetYaw += (clientX - this.lastX) * 0.0065
    this.targetPitch = Math.max(-1.2, Math.min(1.38, this.targetPitch + (clientY - this.lastY) * 0.0065))
    this.lastX = clientX
    this.lastY = clientY
    if (this.tier === 'low') {
      this.yaw = this.targetYaw
      this.pitch = this.targetPitch
      this.drawFrame(performance.now(), true)
    }
  }

  onPointerUp(clientX: number, clientY: number): string | null {
    const wasClick = this.drag && Math.hypot(clientX - this.downX, clientY - this.downY) < 5
    this.drag = false
    if (!wasClick) return null
    const rect = this.canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    for (let i = this.clickableHits.length - 1; i >= 0; i--) {
      const hit = this.clickableHits[i]
      if (Math.hypot(mx - hit.x, my - hit.y) <= hit.r) {
        this.selectedBody = hit.key
        this.pushHud(true)
        return hit.key
      }
    }
    return null
  }

  setPaused(p: boolean): void {
    this.paused = p
    if (p) this.stopLoop()
    else if (this.tier !== 'low') this.startLoop()
  }

  getSnapshot(): CosmicHudSnapshot {
    const info = formatPhysicalSpan(this.S)
    return {
      s: this.S,
      portal: getNearestPortal(this.S),
      spanText: info.spanText,
      meta: info.meta,
      selectedBody: this.selectedBody,
      tourActive: this.tourActive,
      tourDir: this.tourDir,
      showOrbits: this.showOrbits,
      showLabels: this.showLabels,
      timeSpeed: this.timeSpeed,
      followDeck: this.followDeck,
      entryWarpActive: Boolean(this.entryWarp)
    }
  }

  startLoop(): void {
    if (this.paused || document.hidden || this.tier === 'low' || this.rafId) return
    this.lastFrameMs = 0
    this.rafId = requestAnimationFrame(this.loop)
  }

  stopLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId)
      this.rafId = 0
    }
  }

  destroy(): void {
    this.stopLoop()
  }

  private pushHud(force = false): void {
    if (!this.onHudUpdate) return
    const now = performance.now()
    if (!force && now - this.lastHudPushMs < 85) return
    this.lastHudPushMs = now
    this.onHudUpdate(this.getSnapshot())
  }

  private loop = (now: number): void => {
    this.rafId = 0
    if (this.paused || document.hidden || this.tier === 'low') return
    this.rafId = requestAnimationFrame(this.loop)

    const minFrameMs = this.interactive ? 25 : 50 // 观景态 40fps / 工作态 20fps
    const delta = this.lastFrameMs > 0 ? now - this.lastFrameMs : minFrameMs
    if (this.lastFrameMs > 0 && delta < minFrameMs) return

    if (this.lastFrameMs > 0 && delta > 160) {
      this.slowFrames += 1
      if (this.slowFrames > 36 && !this.lowReported) {
        this.lowReported = true
        this.onLowFps?.(true)
      }
    } else {
      this.slowFrames = Math.max(0, this.slowFrames - 1)
    }
    this.lastFrameMs = now

    this.drawFrame(now, false)
    if (this.interactive) this.pushHud(false)
  }

  private drawFrame(now: number, staticOnly: boolean): void {
    const ctx = this.ctx
    const W = this.W
    const H = this.H

    // 状态推进
    if (!staticOnly) {
      if (this.entryWarp) {
        const u = Math.min(1, (now - this.entryWarp.startMs) / this.entryWarp.durationMs)
        const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
        this.S = this.entryWarp.fromS + (this.entryWarp.toS - this.entryWarp.fromS) * ease
        this.targetS = this.S
        this.pitch = this.entryWarp.fromPitch + (this.entryWarp.toPitch - this.entryWarp.fromPitch) * ease
        this.targetPitch = this.pitch
        this.targetYaw += 0.0045
        if (u >= 1) {
          this.entryWarp = null
          this.pushHud(true)
        }
      } else {
        this.S += (this.targetS - this.S) * 0.11
        if (this.tourActive) {
          const slowZone = COSMIC_PORTALS.some((p) => Math.abs(p.s - this.targetS) < 0.24)
          const step = (slowZone ? 0.005 : 0.0115) * this.tourDir
          this.targetS = clampScale(this.targetS + step)
          if (this.tourDir < 0 && this.targetS <= 0.455) {
            this.tourActive = false
            this.pushHud(true)
          } else if (this.tourDir > 0 && this.targetS >= COSMIC_MAX_S - 0.05) {
            this.tourActive = false
            this.pushHud(true)
          }
        }
      }
      if (!this.drag) this.targetYaw += this.tourActive ? 0.0042 : this.interactive ? 0.0012 : 0.0005
      this.yaw += (this.targetYaw - this.yaw) * 0.12
      this.pitch += (this.targetPitch - this.pitch) * 0.12
      this.timeSec += (this.interactive ? 0.022 : 0.032) * this.timeSpeed
    }

    this.clickableHits = []

    // 非交互工作态下：全息蓝图保留 CAD 十字标、火星基地保留火星地平弧与余烬
    if (!this.interactive && this.theme === 'holo-blueprint') {
      ctx.clearRect(0, 0, W, H)
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)'
      ctx.lineWidth = 0.8
      for (let i = 0; i < 42; i++) {
        const s = this.bank.bg[i]
        const sx = (s.x * 0.5 + 0.5) * W
        const sy = (s.y * 0.5 + 0.5) * H
        const sz = 2.4 + Math.sin(now * 0.002 + i) * 0.8
        ctx.beginPath()
        ctx.moveTo(sx - sz, sy)
        ctx.lineTo(sx + sz, sy)
        ctx.moveTo(sx, sy - sz)
        ctx.lineTo(sx, sy + sz)
        ctx.stroke()
      }
      return
    }

    if (!this.interactive && this.theme === 'mars-outpost') {
      ctx.clearRect(0, 0, W, H)
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.15)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(W * 0.5, H * 1.52, W * 0.72, Math.PI * 1.15, Math.PI * 1.85)
      ctx.stroke()
      for (let i = 0; i < 48; i++) {
        const s = this.bank.bg[i]
        const sx = (s.x * 0.5 + 0.5) * W
        const sy = (((s.y * 0.5 + 0.5) * H - now * 0.012 * (0.4 + s.z)) % H + H) % H
        ctx.fillStyle = `rgba(251, 146, 60, ${(0.22 + 0.35 * s.z).toFixed(2)})`
        ctx.beginPath()
        ctx.arc(sx, sy, s.sz, 0, Math.PI * 2)
        ctx.fill()
      }
      return
    }

    // 宇宙背景底色（观景态纯邃深空，工作态微透明融入主题）
    const isHolo = this.theme === 'holo-blueprint'
    const isMars = this.theme === 'mars-outpost'
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.46, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.78)
    if (isHolo) {
      bg.addColorStop(0, '#072047')
      bg.addColorStop(0.6, '#051531')
      bg.addColorStop(1, '#030c1f')
    } else if (isMars) {
      bg.addColorStop(0, '#23100a')
      bg.addColorStop(0.58, '#130806')
      bg.addColorStop(1, '#080302')
    } else {
      bg.addColorStop(0, '#0a152e')
      bg.addColorStop(0.55, '#040915')
      bg.addColorStop(1, '#02040a')
    }
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const stride = this.interactive ? 1 : 2
    const ambientMul = this.interactive ? 1.0 : 0.72
    const drawLabels = this.interactive && this.showLabels
    const drawOrbits = this.interactive ? this.showOrbits : true

    // 视差背景恒星
    for (let i = 0; i < this.bank.bg.length; i += stride) {
      const st = this.bank.bg[i]
      const sx = (((st.x - this.yaw * 0.08 * (0.4 + st.z)) % 2) + 3) % 2 - 1
      const sy = (((st.y + this.pitch * 0.06 * (0.4 + st.z)) % 2) + 3) % 2 - 1
      ctx.globalAlpha = st.a * ambientMul
      ctx.fillStyle = isHolo ? '#7dd3fc' : isMars ? '#fed7aa' : st.c
      ctx.fillRect((sx * 0.5 + 0.5) * W, (sy * 0.5 + 0.5) * H, st.sz, st.sz)
    }
    ctx.globalAlpha = 1

    const usableW = Math.max(320, W - (this.interactive ? this.rightInset : 0))
    const baseScale = Math.min(usableW, H) * 0.31
    const p3 = (x: number, y: number, z: number, sc: number) =>
      proj3(x, y, z, sc, this.yaw, this.pitch, usableW, H)

    // LAYER 1: 地球与月球 (S: 0.0 ~ 1.55)
    const wEarth = layerWeight(this.S, -0.4, 0.0, 0.85, 1.55) * ambientMul
    if (wEarth > 0.01) {
      ctx.save()
      ctx.globalAlpha = wEarth
      const zoomF = Math.pow(3.1, 0.45 - this.S)
      const sc = baseScale * zoomF
      const earthR = Math.max(2, Math.min(W * 0.32, 74 * zoomF))

      if (drawOrbits) {
        this.drawOrbit3D(0.46, 0.88, sc, isHolo ? 'rgba(125,211,252,0.45)' : 'rgba(56,211,159,0.42)', [3, 3])
        this.drawOrbit3D(0.92, 0.04, sc, 'rgba(76,201,240,0.26)', [5, 5])
        this.drawOrbit3D(2.15, 0.09, sc, isHolo ? 'rgba(186,230,253,0.48)' : 'rgba(245,183,76,0.45)')
      }

      const mAng = this.timeSec * 0.42 + 0.8
      const mPos = p3(2.15 * Math.cos(mAng), 0.19 * Math.sin(mAng), 2.15 * Math.sin(mAng), sc)
      const ePos = p3(0, 0, 0, sc)
      const moonR = Math.max(2.5, earthR * 0.27)

      const drawMoon = (): void => {
        if (isHolo) {
          this.drawHoloSphere(mPos.x, mPos.y, moonR * mPos.f, '#bae6fd')
        } else {
          this.drawLitSphere(mPos.x, mPos.y, moonR * mPos.f, '#e3e6ee', '#7d8392')
          if (moonR > 8) {
            ctx.fillStyle = 'rgba(55,60,72,0.34)'
            ctx.beginPath()
            ctx.arc(mPos.x - moonR * 0.25, mPos.y - moonR * 0.12, moonR * 0.17, 0, Math.PI * 2)
            ctx.fill()
            ctx.beginPath()
            ctx.arc(mPos.x + moonR * 0.22, mPos.y + moonR * 0.24, moonR * 0.13, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        if (drawLabels) {
          ctx.fillStyle = isHolo ? '#bae6fd' : '#f5b74c'
          ctx.font = 'bold 12px "Microsoft YaHei"'
          ctx.textAlign = 'center'
          ctx.fillText('🌙 月球 (38.4万 km)', mPos.x, mPos.y - moonR * mPos.f - 10)
        }
        this.clickableHits.push({ key: 'moon', x: mPos.x, y: mPos.y, r: Math.max(18, moonR * 1.4) })
      }

      const drawEarth = (): void => {
        if (isHolo) this.drawHoloSphere(ePos.x, ePos.y, earthR, '#38bdf8')
        else this.drawEarthDetailed(ePos.x, ePos.y, earthR, this.timeSec * 0.35)

        const issA = this.timeSec * 1.8
        const issP = p3(0.46 * Math.cos(issA), 0.36 * Math.sin(issA), 0.46 * Math.sin(issA), sc)
        if (issP.z > -0.2 || earthR < 40) {
          ctx.fillStyle = '#38d39f'
          ctx.beginPath()
          ctx.arc(issP.x, issP.y, 2.8, 0, Math.PI * 2)
          ctx.fill()
          if (drawLabels && zoomF > 0.55) {
            ctx.fillStyle = '#38d39f'
            ctx.font = '11px "Microsoft YaHei"'
            ctx.textAlign = 'left'
            ctx.fillText('🛰️ 空间站轨道 (408km)', issP.x + 7, issP.y + 3)
          }
        }
        if (drawLabels) {
          ctx.fillStyle = '#4cc9f0'
          ctx.font = 'bold 12.5px "Microsoft YaHei"'
          ctx.textAlign = 'center'
          ctx.fillText('🌍 地球 (直径 12,742 km)', ePos.x, ePos.y + earthR + 18)
        }
        this.clickableHits.push({ key: 'earth', x: ePos.x, y: ePos.y, r: Math.max(24, earthR) })
      }

      if (mPos.z < ePos.z) {
        drawMoon()
        drawEarth()
      } else {
        drawEarth()
        drawMoon()
      }
      ctx.restore()
    }

    // LAYER 2: 太阳 & 八大行星太阳系 (S: 0.95 ~ 4.75)
    const wSolar = layerWeight(this.S, 0.95, 1.45, 4.15, 4.75) * ambientMul
    if (wSolar > 0.01) {
      ctx.save()
      ctx.globalAlpha = wSolar
      const zoomF = Math.pow(2.35, 2.65 - this.S)
      const sc = baseScale * 0.56 * zoomF
      const sunP = p3(0, 0, 0, sc)
      const sunR = Math.max(4, Math.min(W * 0.24, 22 * Math.pow(2.0, 2.15 - this.S)))

      if (this.S < 2.05 && drawLabels) {
        const eCompR = Math.max(1.8, sunR / 22)
        ctx.fillStyle = '#4cc9f0'
        ctx.beginPath()
        ctx.arc(sunP.x + sunR + 34, sunP.y + sunR * 0.45, eCompR, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#9fd8ff'
        ctx.font = '11px "Microsoft YaHei"'
        ctx.textAlign = 'left'
        ctx.fillText('← 地球真实尺寸仅太阳 1/109', sunP.x + sunR + 44, sunP.y + sunR * 0.45 + 4)
      }

      if (this.S > 1.85 && this.S < 4.55) {
        ctx.fillStyle = isHolo ? 'rgba(125,211,252,0.35)' : 'rgba(180,175,165,0.42)'
        for (let i = 0; i < this.bank.asteroids.length; i += stride) {
          const a = this.bank.asteroids[i]
          const ang = a.a + this.timeSec * a.spd * 0.18
          const p = p3(a.r * Math.cos(ang), a.y, a.r * Math.sin(ang), sc)
          if (p.x > -8 && p.x < W + 8 && p.y > -8 && p.y < H + 8) ctx.fillRect(p.x, p.y, a.sz, a.sz)
        }
        if (this.S > 3.1) {
          ctx.fillStyle = 'rgba(130,185,245,0.34)'
          for (let i = 0; i < this.bank.kuiper.length; i += stride) {
            const k = this.bank.kuiper[i]
            const ang = k.a + this.timeSec * k.spd
            const p = p3(k.r * Math.cos(ang), k.y, k.r * Math.sin(ang), sc)
            if (p.x > -8 && p.x < W + 8 && p.y > -8 && p.y < H + 8) ctx.fillRect(p.x, p.y, k.sz, k.sz)
          }
        }
      }

      if (drawOrbits && this.S > 1.65) {
        for (const pl of PLANETS) {
          const isSel = this.selectedBody === pl.key
          this.drawOrbit3D(
            pl.visR,
            pl.inc,
            sc,
            isSel
              ? 'rgba(245,183,76,0.82)'
              : isHolo
                ? 'rgba(125,211,252,0.32)'
                : 'rgba(110,165,245,0.24)'
          )
        }
      }

      const drawList: Array<{ z: number; draw: () => void }> = [
        {
          z: sunP.z,
          draw: () => {
            if (isHolo) this.drawHoloSphere(sunP.x, sunP.y, sunR, '#fde047')
            else this.drawSunDetailed(sunP.x, sunP.y, sunR, this.timeSec)
            if (drawLabels) {
              ctx.fillStyle = '#ffe58f'
              ctx.font = 'bold 12px "Microsoft YaHei"'
              ctx.textAlign = 'center'
              ctx.fillText('☀ 太阳', sunP.x, sunP.y - sunR - 9)
            }
            this.clickableHits.push({ key: 'sun', x: sunP.x, y: sunP.y, r: Math.max(16, sunR) })
          }
        }
      ]

      for (const pl of PLANETS) {
        const ang = pl.phase + this.timeSec * pl.speed * 0.35
        const x = pl.visR * Math.cos(ang)
        const z = pl.visR * Math.sin(ang)
        const y = Math.sin(ang) * pl.visR * Math.sin(pl.inc)
        const pp = p3(x, y, z, sc)
        const pr = Math.max(2.2, Math.min(32, pl.sz * Math.pow(zoomF, 0.35) * pp.f))
        drawList.push({
          z: pp.z,
          draw: () => {
            if (isHolo) this.drawHoloSphere(pp.x, pp.y, pr, pl.key === 'mars' ? '#fb923c' : '#7dd3fc')
            else this.drawPlanetBody(pl, pp.x, pp.y, pr, this.timeSec)
            if (this.selectedBody === pl.key) {
              ctx.strokeStyle = '#f5b74c'
              ctx.lineWidth = 1.6
              ctx.beginPath()
              ctx.arc(pp.x, pp.y, pr + 6, 0, Math.PI * 2)
              ctx.stroke()
            }
            if (pl.hasMoon && pr > 4) {
              const ma = this.timeSec * 2.4
              ctx.fillStyle = '#dfe5f2'
              ctx.beginPath()
              ctx.arc(pp.x + Math.cos(ma) * (pr + 8), pp.y + Math.sin(ma) * (pr + 4) * 0.5, Math.max(1.5, pr * 0.24), 0, Math.PI * 2)
              ctx.fill()
            }
            if (pl.moons && pr > 7) {
              for (let m = 0; m < pl.moons; m++) {
                const ma = this.timeSec * (1.4 - m * 0.22) + m * 1.6
                ctx.fillStyle = '#f5deb3'
                ctx.beginPath()
                ctx.arc(pp.x + Math.cos(ma) * (pr + 7 + m * 4), pp.y + Math.sin(ma) * (pr * 0.35 + m * 2), 1.6, 0, Math.PI * 2)
                ctx.fill()
              }
            }
            if (drawLabels && this.S > 1.75) {
              ctx.fillStyle = this.selectedBody === pl.key ? '#f5b74c' : '#d8e8ff'
              ctx.font = `${this.selectedBody === pl.key ? 'bold ' : ''}11.5px "Microsoft YaHei"`
              ctx.textAlign = 'center'
              ctx.fillText(pl.name, pp.x, pp.y - pr - 7)
            }
            this.clickableHits.push({ key: pl.key, x: pp.x, y: pp.y, r: Math.max(15, pr + 6) })
          }
        })
      }

      drawList.sort((a, b) => a.z - b.z).forEach((item) => item.draw())
      ctx.restore()
    }

    // LAYER 3: 奥尔特云 & 近邻真实恒星域 (S: 4.25 ~ 5.55)
    const wNear = layerWeight(this.S, 4.25, 4.65, 5.15, 5.55) * ambientMul
    if (wNear > 0.01) {
      ctx.save()
      ctx.globalAlpha = wNear
      const sc = baseScale * 1.15 * Math.pow(2.4, 4.95 - this.S)
      const norm = 1 / 110.0

      // 内圈日球层与旅行者 1 号
      if (this.S < 5.05) {
        const cP = p3(0, 0, 0, sc)
        const helioR = Math.max(5, Math.min(80, sc * 0.14))
        const hg = ctx.createRadialGradient(cP.x, cP.y, 1, cP.x, cP.y, helioR)
        hg.addColorStop(0, 'rgba(255,220,120,0.75)')
        hg.addColorStop(0.5, 'rgba(76,201,240,0.22)')
        hg.addColorStop(1, 'rgba(76,201,240,0)')
        ctx.fillStyle = hg
        ctx.beginPath()
        ctx.arc(cP.x, cP.y, helioR, 0, Math.PI * 2)
        ctx.fill()

        const v1 = p3(0.24, 0.13, 0.08, sc)
        ctx.strokeStyle = '#38d39f'
        ctx.lineWidth = 1.2
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.moveTo(cP.x, cP.y)
        ctx.lineTo(v1.x, v1.y)
        ctx.stroke()
        ctx.setLineDash([])
        if (drawLabels && this.S < 4.95) {
          ctx.fillStyle = '#38d39f'
          ctx.font = '10.5px "Microsoft YaHei"'
          ctx.textAlign = 'left'
          ctx.fillText('🛰️ 旅行者 1 号 (~165 AU)', v1.x + 6, v1.y + 3)
        }

        for (let i = 0; i < this.bank.oort.length; i += stride) {
          const pt = this.bank.oort[i]
          const p = p3(pt[0] * 0.25, pt[1] * 0.25, pt[2] * 0.25, sc)
          ctx.fillStyle = 'rgba(165,215,255,0.42)'
          ctx.fillRect(p.x, p.y, pt[3] * 0.85, pt[3] * 0.85)
        }
      }

      if (drawOrbits) {
        ;[25, 50, 100].forEach((ly) => {
          this.drawOrbit3D(ly * norm, 0, sc, 'rgba(76,201,240,0.2)', [4, 5])
          if (drawLabels) {
            const lp = p3(ly * norm, 0, 0, sc)
            ctx.fillStyle = 'rgba(76,201,240,0.7)'
            ctx.font = '10px "Microsoft YaHei"'
            ctx.textAlign = 'left'
            ctx.fillText(`${ly} 光年`, lp.x + 4, lp.y)
          }
        })
      }

      // 邻域恒星云
      for (let i = 0; i < this.bank.nearbyCloud.length; i += stride) {
        const st = this.bank.nearbyCloud[i]
        const p = p3(st[0] * norm, st[1] * norm, st[2] * norm, sc)
        if (p.x < -8 || p.x > W + 8 || p.y < -8 || p.y > H + 8) continue
        ctx.fillStyle = isHolo ? '#7dd3fc' : st[4]
        ctx.fillRect(p.x, p.y, st[3] * p.f, st[3] * p.f)
      }

      // 12 颗真实测距亮星地标
      for (const m of REAL_NEARBY_STARS) {
        const p = p3(m.x * norm, m.y * norm, m.z * norm, sc)
        ctx.fillStyle = m.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, m.r * 0.75 * p.f, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = m.color
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(p.x, p.y, m.r + 2.5, 0, Math.PI * 2)
        ctx.stroke()
        if (drawLabels) {
          ctx.fillStyle = m.color
          ctx.font = 'bold 11px "Microsoft YaHei"'
          ctx.textAlign = 'left'
          ctx.fillText(m.name, p.x + 8, p.y + 4)
        }
      }
      const centerP = p3(0, 0, 0, sc)
      this.clickableHits.push({ key: 'nearby', x: centerP.x, y: centerP.y, r: 28 })
      ctx.restore()
    }

    // LAYER 4: 银河系 4 旋臂 & 人马座 A* (S: 5.15 ~ 6.0)
    const wMW = layerWeight(this.S, 5.15, 5.55, 6.2, 6.6) * ambientMul
    if (wMW > 0.01) {
      ctx.save()
      ctx.globalAlpha = wMW
      const sc = baseScale * 1.48 * Math.pow(2.4, 5.85 - this.S)
      const mwRot = this.timeSec * 0.04
      const cr = Math.cos(mwRot)
      const sr = Math.sin(mwRot)

      const coreP = p3(0, 0, 0, sc)
      const coreRad = Math.max(24, sc * 0.45)
      const cg = ctx.createRadialGradient(coreP.x, coreP.y, 2, coreP.x, coreP.y, coreRad)
      if (isHolo) {
        cg.addColorStop(0, 'rgba(186,230,253,0.9)')
        cg.addColorStop(0.35, 'rgba(56,189,248,0.35)')
        cg.addColorStop(1, 'rgba(0,0,0,0)')
      } else {
        cg.addColorStop(0, 'rgba(255,248,215,0.95)')
        cg.addColorStop(0.28, 'rgba(255,195,110,0.46)')
        cg.addColorStop(0.65, 'rgba(130,165,255,0.12)')
        cg.addColorStop(1, 'rgba(0,0,0,0)')
      }
      ctx.fillStyle = cg
      ctx.beginPath()
      ctx.arc(coreP.x, coreP.y, coreRad, 0, Math.PI * 2)
      ctx.fill()

      for (let i = 0; i < this.bank.milkyWay.length; i += stride) {
        const s = this.bank.milkyWay[i]
        const rx = s[0] * cr - s[2] * sr
        const rz = s[0] * sr + s[2] * cr
        const p = p3(rx, s[1], rz, sc)
        if (p.x < -8 || p.x > W + 8 || p.y < -8 || p.y > H + 8) continue
        ctx.globalAlpha = wMW * s[5]
        ctx.fillStyle = isHolo ? '#7dd3fc' : s[4]
        const sz = s[3] * p.f
        ctx.fillRect(p.x - sz * 0.5, p.y - sz * 0.5, sz, sz)
      }
      ctx.globalAlpha = wMW

      // 太阳系在银河系中的真实位置（猎户臂 · 距银心 2.6 万光年）
      const sx0 = 0.52
      const sz0 = 0.14
      const sunGalP = p3(sx0 * cr - sz0 * sr, 0.02, sx0 * sr + sz0 * cr, sc)
      const pulse = 7 + Math.sin(this.timeSec * 4.5) * 2.8
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(sunGalP.x, sunGalP.y, pulse, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#38bdf8'
      ctx.beginPath()
      ctx.arc(sunGalP.x, sunGalP.y, 3.2, 0, Math.PI * 2)
      ctx.fill()

      if (drawOrbits) {
        this.drawOrbit3D(1.0, 0, sc, 'rgba(176,132,255,0.22)', [6, 6])
      }
      if (drawLabels) {
        ctx.fillStyle = '#4cc9f0'
        ctx.font = 'bold 11.5px "Microsoft YaHei"'
        ctx.textAlign = 'left'
        ctx.fillText('📍 太阳系 (猎户臂 · 距银心 2.6万光年)', sunGalP.x + 12, sunGalP.y + 4)
        ctx.fillStyle = '#f5b74c'
        ctx.textAlign = 'center'
        ctx.fillText('⚫ 银心 · 人马座 A* (430万太阳质量)', coreP.x, coreP.y - 22)
      }
      this.clickableHits.push({ key: 'milkyway', x: coreP.x, y: coreP.y, r: 32 })
      ctx.restore()
    }
  }

  private drawOrbit3D(radius: number, inc: number, scalePx: number, color: string, dash?: number[]): void {
    const ctx = this.ctx
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = 1
    if (dash) ctx.setLineDash(dash)
    ctx.beginPath()
    const seg = 72
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const p = proj3(
        radius * Math.cos(a),
        Math.sin(a) * radius * Math.sin(inc),
        radius * Math.sin(a),
        scalePx,
        this.yaw,
        this.pitch,
        this.W,
        this.H
      )
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.stroke()
    ctx.restore()
  }

  private drawHoloSphere(px: number, py: number, r: number, color: string): void {
    if (r < 1) return
    const ctx = this.ctx
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = 1.1
    ctx.fillStyle = 'rgba(14, 165, 233, 0.12)'
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    if (r > 10) {
      ctx.globalAlpha = 0.55
      ctx.beginPath()
      ctx.ellipse(px, py, r, r * 0.34, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(px, py, r * 0.42, r, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }

  private drawLitSphere(px: number, py: number, r: number, cLight: string, cDark: string): void {
    if (r < 0.8) return
    const ctx = this.ctx
    const gr = ctx.createRadialGradient(px - r * 0.3, py - r * 0.24, r * 0.12, px, py, r)
    gr.addColorStop(0, cLight)
    gr.addColorStop(0.7, cDark)
    gr.addColorStop(1, '#050811')
    ctx.fillStyle = gr
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.fill()
  }

  private drawEarthDetailed(px: number, py: number, r: number, rot: number): void {
    if (r < 1.2) return
    const ctx = this.ctx
    const atm = ctx.createRadialGradient(px, py, r * 0.85, px, py, r * 1.38)
    atm.addColorStop(0, 'rgba(76,201,240,0.48)')
    atm.addColorStop(0.55, 'rgba(56,145,255,0.16)')
    atm.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = atm
    ctx.beginPath()
    ctx.arc(px, py, r * 1.38, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.clip()

    const ocean = ctx.createRadialGradient(px - r * 0.35, py - r * 0.28, r * 0.1, px, py, r * 1.1)
    ocean.addColorStop(0, '#3aa3ff')
    ocean.addColorStop(0.6, '#1353a8')
    ocean.addColorStop(1, '#06193a')
    ctx.fillStyle = ocean
    ctx.fillRect(px - r, py - r, r * 2, r * 2)

    if (r > 8) {
      const blobs = [
        { lon: 0.3, lat: 0.32, rx: 0.42, ry: 0.25, c: '#2d9e64' },
        { lon: 0.22, lat: -0.12, rx: 0.22, ry: 0.28, c: '#c9a75c' },
        { lon: 2.4, lat: 0.25, rx: 0.26, ry: 0.26, c: '#339d69' },
        { lon: 2.85, lat: -0.32, rx: 0.17, ry: 0.24, c: '#2f8c59' },
        { lon: 1.15, lat: -0.42, rx: 0.16, ry: 0.12, c: '#c48a52' }
      ]
      for (const b of blobs) {
        const ang = b.lon + rot
        const sx = Math.sin(ang)
        const cz = Math.cos(ang)
        if (cz > -0.25) {
          const cx = px + sx * r * 0.82 * Math.cos(b.lat)
          const cy = py - Math.sin(b.lat) * r * 0.85
          ctx.fillStyle = b.c
          ctx.globalAlpha = Math.min(0.92, cz + 0.35)
          ctx.beginPath()
          ctx.ellipse(cx, cy, r * b.rx * Math.max(0.25, Math.abs(cz)), r * b.ry, 0.15, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = 'rgba(235,248,255,0.84)'
      ctx.beginPath()
      ctx.ellipse(px, py - r * 0.92, r * 0.55, r * 0.16, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(px, py + r * 0.93, r * 0.48, r * 0.14, 0, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = 'rgba(255,255,255,0.32)'
      ctx.lineWidth = Math.max(1.1, r * 0.048)
      for (let k = -2; k <= 2; k++) {
        const offset = ((rot * 1.3 + k * 1.1) % (Math.PI * 2)) - Math.PI
        ctx.beginPath()
        ctx.arc(px + offset * r * 0.22, py + k * r * 0.28, r * 0.42, 0.2, 1.3)
        ctx.stroke()
      }
    }

    const sh = ctx.createRadialGradient(px - r * 0.42, py - r * 0.32, r * 0.2, px + r * 0.15, py + r * 0.1, r * 1.15)
    sh.addColorStop(0, 'rgba(255,255,255,0.08)')
    sh.addColorStop(0.58, 'rgba(0,0,0,0)')
    sh.addColorStop(0.84, 'rgba(3,9,24,0.62)')
    sh.addColorStop(1, 'rgba(1,4,12,0.92)')
    ctx.fillStyle = sh
    ctx.fillRect(px - r, py - r, r * 2, r * 2)
    ctx.restore()
  }

  private drawSunDetailed(px: number, py: number, r: number, t: number): void {
    if (r < 1.2) return
    const ctx = this.ctx
    const gOuter = ctx.createRadialGradient(px, py, r * 0.5, px, py, r * 3.6)
    gOuter.addColorStop(0, 'rgba(255,245,190,0.95)')
    gOuter.addColorStop(0.25, 'rgba(255,180,60,0.5)')
    gOuter.addColorStop(0.55, 'rgba(255,105,30,0.16)')
    gOuter.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = gOuter
    ctx.beginPath()
    ctx.arc(px, py, r * 3.6, 0, Math.PI * 2)
    ctx.fill()

    const core = ctx.createRadialGradient(px - r * 0.2, py - r * 0.2, r * 0.1, px, py, r)
    core.addColorStop(0, '#ffffff')
    core.addColorStop(0.45, '#ffe885')
    core.addColorStop(0.82, '#ff982b')
    core.addColorStop(1, '#d9480f')
    ctx.fillStyle = core
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.fill()

    if (r > 22) {
      ctx.save()
      ctx.strokeStyle = 'rgba(255,160,60,0.45)'
      ctx.lineWidth = Math.max(1.4, r * 0.032)
      for (let k = 0; k < 5; k++) {
        const a = k * 1.25 + t * 0.22
        ctx.beginPath()
        ctx.arc(px + Math.cos(a) * r * 0.98, py + Math.sin(a) * r * 0.98, r * 0.17 * (0.7 + 0.3 * Math.sin(t * 1.8 + k)), a - 1.1, a + 1.1)
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  private drawPlanetBody(p: PlanetDef, px: number, py: number, r: number, t: number): void {
    if (r < 0.8) return
    if (p.key === 'earth') {
      this.drawEarthDetailed(px, py, r, t * 0.45)
      return
    }
    const ctx = this.ctx
    if (p.rings && r > 2.5) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(-0.36)
      ctx.strokeStyle = 'rgba(225,200,152,0.58)'
      ctx.lineWidth = Math.max(1.4, r * 0.32)
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 2.15, r * 0.62, 0, Math.PI, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    this.drawLitSphere(px, py, r, p.col, p.col2)

    if (p.banded && r > 6) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(px, py, r, 0, Math.PI * 2)
      ctx.clip()
      ;[-0.55, -0.28, 0.02, 0.32, 0.58].forEach((b, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(165,92,48,0.42)' : 'rgba(255,235,205,0.28)'
        ctx.fillRect(px - r, py + b * r, r * 2, r * 0.18)
      })
      ctx.fillStyle = 'rgba(218,78,42,0.75)'
      ctx.beginPath()
      ctx.ellipse(px + Math.sin(t * 0.7) * r * 0.45, py + r * 0.26, r * 0.26, r * 0.15, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    if (p.urRing && r > 4) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(1.38)
      ctx.strokeStyle = 'rgba(155,235,245,0.4)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    if (p.rings && r > 2.5) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(-0.36)
      ctx.strokeStyle = 'rgba(238,215,168,0.78)'
      ctx.lineWidth = Math.max(1.4, r * 0.32)
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 2.15, r * 0.62, 0, 0, Math.PI)
      ctx.stroke()
      ctx.restore()
    }
  }
}
