// 星桥 · OneBrain Bridge v4.7 纯 Canvas 2D 写实级 12 尺度深空宇宙 + 黑洞引力透镜/虫洞穿越 + 星桥号曲速星舰引擎
// 严格遵循零 WebGL、零外网图源原则：轻薄本 2GB 核显与台式机 4K 独显双档丝滑自适应（工作态 0.5× 20fps / 观景态 40fps）
import type { DeckId, FxTier, ThemeId, WorldNamedBeacon } from '@shared/types'
import {
  COSMIC_MAX_S,
  COSMIC_MIN_S,
  COSMIC_PORTALS,
  DECK_COSMIC_TARGETS,
  LOCAL_GROUP_GALAXIES,
  PLANETS,
  REAL_NEARBY_STARS,
  THEME_OBSERVATORY_DEFAULT,
  applyEinsteinLensing,
  clampScale,
  computeTimeDilation,
  formatPhysicalSpan,
  getNearestPortal,
  layerWeight,
  proj3,
  type CosmicPortalDef,
  type CosmicScaleId,
  type PlanetDef
} from './cosmicData'
import { GAIA_DR3_STARS } from './gaiaStars'
import { drawPhotorealPlanet, preloadRealPlanetTextures, type TexturedPlanetKey } from './planetTextures'
import { StarBridgeCarrierFleet, type CarrierControlMode, type ManualFlightKey } from './carrierFleet'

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
  showCarrier: boolean
  hasWaypoint: boolean
  followMouse: boolean
  controlMode: CarrierControlMode
  timeSpeed: number
  followDeck: boolean
  entryWarpActive: boolean
  wormholeActive: boolean
  wormholePhaseText: string | null
  wormholeCount: number
  anomaliesCollected: number
  timeDilation: number
  shipSpeedKms: number
}

export type CosmicPlayEvent = 'anomaly-hit' | 'wormhole-enter' | 'wormhole-exit' | 'pulse-fire'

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

interface AccretionSpark {
  rNorm: number
  angle: number
  omega: number
  yJitter: number
  sz: number
  hot: number
}

interface SpaceAnomaly {
  id: number
  nx: number
  ny: number
  vx: number
  vy: number
  phase: number
  hue: 'cyan' | 'gold' | 'violet'
}

interface SparkBurst {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
}

interface ClickableHit {
  key: string
  x: number
  y: number
  r: number
}

interface LabelBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

const GREAT_ATTRACTOR: [number, number, number] = [0.45, -0.08, -0.18]

const WORMHOLE_DEST_CYCLE: CosmicScaleId[] = [
  'cosmic-web',
  'leo-aurora',
  'local-group',
  'nearby-stars',
  'laniakea',
  'outer-solar'
]

function createRng(seed = 20261226): { rand: () => number; randn: () => number } {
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
  milkyWay: Array<[number, number, number, number, string, number]>
  accretionSparks: AccretionSpark[]
  laniakeaStreams: Array<Array<[number, number, number]>>
  webNodes: Array<[number, number, number, number]>
  webEdges: Array<[number, number, number]>
}

let cachedBank: ParticleBank | null = null

function getParticleBank(): ParticleBank {
  if (cachedBank) return cachedBank
  const { rand, randn } = createRng(20261226)

  const bg: BgStar[] = Array.from({ length: 720 }, () => ({
    x: (rand() - 0.5) * 2,
    y: (rand() - 0.5) * 2,
    z: rand(),
    sz: 0.6 + rand() * 1.35,
    a: 0.22 + rand() * 0.64,
    c: rand() < 0.24 ? '#a9d1ff' : rand() < 0.4 ? '#ffe2b8' : '#ffffff'
  }))

  const asteroids: BeltParticle[] = Array.from({ length: 340 }, () => ({
    r: 2.02 + rand() * 0.42,
    a: rand() * Math.PI * 2,
    y: (rand() - 0.5) * 0.12,
    spd: 0.18 + rand() * 0.12,
    sz: 0.8 + rand() * 1.2
  }))

  const kuiper: BeltParticle[] = Array.from({ length: 280 }, () => ({
    r: 6.9 + rand() * 2.25,
    a: rand() * Math.PI * 2,
    y: (rand() - 0.5) * 0.52,
    spd: 0.003 + rand() * 0.003,
    sz: 0.8 + rand() * 1.3
  }))

  const oort: Array<[number, number, number, number]> = Array.from({ length: 440 }, () => {
    const u = rand() * 2 - 1
    const th = rand() * Math.PI * 2
    const rr = 1.45 + rand() * 1.15
    const s = Math.sqrt(Math.max(0, 1 - u * u))
    return [rr * s * Math.cos(th), rr * u, rr * s * Math.sin(th), 0.7 + rand() * 1.35]
  })

  // 银河系 4 旋臂 + 中心棒状核球 + H-II 电离氢星云（4,000 精炼粒子）
  const milkyWay: Array<[number, number, number, number, string, number]> = []
  for (let i = 0; i < 4000; i++) {
    if (i < 740) {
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
      const spread = (0.13 + 0.23 * t) * randn()
      const ang = baseA + spread
      const x = r * Math.cos(ang)
      const z = r * Math.sin(ang)
      const y = randn() * (0.035 + 0.025 * (1 - t))
      const isHII = rand() < 0.058 && t > 0.2 && t < 0.86
      let col = '#cfe4ff'
      if (isHII) col = '#ff63b1'
      else if (r < 0.42) col = '#ffe0a3'
      else if (rand() < 0.36) col = '#7dc4ff'
      else if (rand() < 0.22) col = '#ffd29c'
      milkyWay.push([
        x,
        y,
        z,
        isHII ? 2.4 + rand() * 1.5 : 0.85 + rand() * 1.35,
        col,
        isHII ? 0.8 : 0.36 + 0.54 * (1 - t * 0.5)
      ])
    }
  }

  // 黑洞吸积盘开普勒差速旋转等离子体簇
  const accretionSparks: AccretionSpark[] = Array.from({ length: 240 }, () => {
    const rNorm = 1.32 + Math.pow(rand(), 1.35) * 3.35
    return {
      rNorm,
      angle: rand() * Math.PI * 2,
      omega: 1.85 / Math.pow(rNorm, 1.45),
      yJitter: (rand() - 0.5) * 0.05,
      sz: 0.9 + rand() * 1.8,
      hot: rand()
    }
  })

  // 拉尼亚凯亚超星系团 54 条流向巨引源的引力本动速度流线
  const laniakeaStreams: Array<Array<[number, number, number]>> = []
  for (let s = 0; s < 54; s++) {
    const th = rand() * Math.PI * 2
    const ph = Math.acos(2 * rand() - 1)
    const rad = 0.86 + rand() * 0.78
    const px = rad * Math.sin(ph) * Math.cos(th)
    const py = rad * Math.cos(ph) * 0.56
    const pz = rad * Math.sin(ph) * Math.sin(th)
    const pts: Array<[number, number, number]> = []
    for (let k = 0; k <= 14; k++) {
      const u = k / 14
      const curl = Math.sin(u * Math.PI) * 0.25
      pts.push([
        px * (1 - u) + GREAT_ATTRACTOR[0] * u + curl * Math.cos(th + 1.2),
        py * (1 - u) + GREAT_ATTRACTOR[1] * u + curl * 0.4 * Math.sin(ph),
        pz * (1 - u) + GREAT_ATTRACTOR[2] * u + curl * Math.sin(th + 1.2)
      ])
    }
    laniakeaStreams.push(pts)
  }

  // 930 亿光年可观测宇宙大尺度暗物质纤维网（115 超星系团节点 + 暗物质纤维连接）
  const webNodes: Array<[number, number, number, number]> = []
  for (let i = 0; i < 115; i++) {
    let x = 0
    let y = 0
    let z = 0
    do {
      x = rand() * 2 - 1
      y = rand() * 2 - 1
      z = rand() * 2 - 1
    } while (x * x + y * y + z * z > 0.92)
    webNodes.push([x * 1.12, y * 1.12, z * 1.12, 1.5 + rand() * 2.8])
  }
  const webEdges: Array<[number, number, number]> = []
  for (let i = 0; i < webNodes.length; i++) {
    for (let j = i + 1; j < webNodes.length; j++) {
      const dx = webNodes[i][0] - webNodes[j][0]
      const dy = webNodes[i][1] - webNodes[j][1]
      const dz = webNodes[i][2] - webNodes[j][2]
      const d = Math.hypot(dx, dy, dz)
      if (d < 0.43) webEdges.push([i, j, 1 - d / 0.43])
    }
  }

  cachedBank = {
    bg,
    asteroids,
    kuiper,
    oort,
    milkyWay,
    accretionSparks,
    laniakeaStreams,
    webNodes,
    webEdges
  }
  return cachedBank
}

export class CosmicRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private bank: ParticleBank

  private W = 960
  private H = 540
  private resScale = 0.5

  private S = 7.90
  private targetS = 0.55
  private yaw = 0.38
  private pitch = 0.56
  private targetYaw = 0.38
  private targetPitch = 0.56
  private timeSec = 0
  private timeSpeed = 1.0

  private showOrbits = true
  private showLabels = true
  private showCarrier = true
  private tourActive = false
  private tourDir: 1 | -1 = -1
  private selectedBody: string | null = null
  private followDeck = true

  private carrier = new StarBridgeCarrierFleet()
  private onlineSlots = new Set<string>()
  private namedBeacons: WorldNamedBeacon[] = []
  private warpIntensity = 0
  private timeDilation = 1.0

  // 可玩深空探索：量子奇点晶簇 + 粒子爆裂 + 虫洞穿越状态机
  private anomalies: SpaceAnomaly[] = []
  private nextAnomalyId = 1
  private anomaliesCollected = 0
  private sparkBursts: SparkBurst[] = []

  private wormholeDive: {
    startMs: number
    durationMs: number
    fromS: number
    destPortal: CosmicPortalDef
    emittedExit: boolean
  } | null = null
  private wormholeCount = 0
  private wormholeDestCursor = 0
  private lastWormholeEndMs = 0

  private ripples: Array<{ x: number; y: number; startMs: number; color: string }> = []
  private meteors: Array<{ x: number; y: number; vx: number; vy: number; life: number; maxLife: number }> = []
  private lastMeteorMs = 0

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
  private placedLabels: LabelBox[] = []

  private rafId = 0
  private paused = false
  private lastFrameMs = 0
  private lastHudPushMs = 0
  private slowFrames = 0
  private lowReported = false

  private onHudUpdate?: (snap: CosmicHudSnapshot) => void
  private onLowFps?: (low: boolean) => void
  private onPlayEvent?: (evt: CosmicPlayEvent, detail?: string) => void

  constructor(
    canvas: HTMLCanvasElement,
    opts: {
      onHudUpdate?: (snap: CosmicHudSnapshot) => void
      onLowFps?: (low: boolean) => void
      onPlayEvent?: (evt: CosmicPlayEvent, detail?: string) => void
    } = {}
  ) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    this.ctx = ctx
    this.bank = getParticleBank()
    this.onHudUpdate = opts.onHudUpdate
    this.onLowFps = opts.onLowFps
    this.onPlayEvent = opts.onPlayEvent
    preloadRealPlanetTextures()
    this.initAnomalies()
    this.resize()
  }

  private initAnomalies(): void {
    const hues: Array<'cyan' | 'gold' | 'violet'> = ['cyan', 'gold', 'violet', 'cyan']
    this.anomalies = hues.map((hue, i) => ({
      id: this.nextAnomalyId++,
      nx: 0.18 + ((i * 0.21) % 0.66),
      ny: 0.22 + ((i * 0.27 + 0.11) % 0.52),
      vx: (i % 2 === 0 ? 1 : -1) * (0.00018 + i * 0.00004),
      vy: (i < 2 ? 1 : -1) * 0.00014,
      phase: i * 1.5,
      hue
    }))
  }

  private respawnAnomaly(idx: number): void {
    const hues: Array<'cyan' | 'gold' | 'violet'> = ['cyan', 'gold', 'violet']
    const seed = this.nextAnomalyId++
    this.anomalies[idx] = {
      id: seed,
      nx: 0.14 + ((seed * 0.37) % 0.72),
      ny: 0.18 + ((seed * 0.29) % 0.56),
      vx: (seed % 2 === 0 ? 1 : -1) * 0.00022,
      vy: (seed % 3 === 0 ? 1 : -1) * 0.00016,
      phase: seed * 1.3,
      hue: hues[seed % hues.length]
    }
  }

  private spawnBurst(x: number, y: number, color: string, count = 16): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.18
      const spd = 1.6 + (i % 4) * 1.25
      this.sparkBursts.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 24 + (i % 8),
        color
      })
    }
  }

  setNamedBeacons(beacons: WorldNamedBeacon[]): void {
    this.namedBeacons = beacons.slice(0, 18)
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
        this.carrier.clearManualKeys()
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
  playEntryWarp(fromS = 7.90, toS = 0.55, durationMs = 2200): void {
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
    if (!this.followDeck || this.entryWarp || this.tourActive || this.wormholeDive) return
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
    this.wormholeDive = null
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
    this.wormholeDive = null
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
        iss: 0.08,
        earth: 0.55,
        moon: 0.55,
        sun: 1.45,
        mercury: 2.55,
        venus: 2.62,
        mars: 2.72,
        comet: 2.68,
        jupiter: 3.75,
        saturn: 3.92,
        uranus: 4.10,
        neptune: 4.22,
        voyager: 5.05,
        nearby: 6.10,
        blackhole: 7.05,
        milkyway: 7.90,
        andromeda: 8.68,
        laniakea: 9.42,
        cosmicweb: 10.10,
        carrier: 0.55
      }
      if (targetMap[key] !== undefined) {
        this.setScale(targetMap[key], true)
      }
    }
    this.pushHud(true)
  }

  setOnlineSlots(slots: string[]): void {
    this.onlineSlots = new Set(slots)
  }

  setShowCarrier(v: boolean): void {
    this.showCarrier = v
    if (!v && this.selectedBody === 'carrier') this.selectedBody = null
    if (this.tier === 'low') this.drawFrame(performance.now(), true)
    this.pushHud(true)
  }

  /** WASD / 方向键 / Shift 键盘直接驾驶曲速星舰 */
  setManualFlightKey(key: ManualFlightKey, pressed: boolean): void {
    if (pressed) this.showCarrier = true
    this.carrier.setManualKey(key, pressed)
    this.startLoop()
    this.pushHud(false)
  }

  /** Space 键 / 脉冲按钮：发射超光速脉冲光束并探测/击碎深空奇点晶簇 */
  fireCarrierPulse(): void {
    this.showCarrier = true
    this.carrier.firePulseWeapon()
    const pos = this.carrier.getPosition()
    this.ripples.push({ x: pos.x, y: pos.y, startMs: performance.now(), color: '#38bdf8' })
    this.onPlayEvent?.('pulse-fire')
    this.startLoop()
    this.pushHud(true)
  }

  /**
   * 穿越黑洞 / 爱因斯坦-罗森虫洞跃迁：
   * 第一阶段冲入卡冈图雅黑洞事件视界（光线极端弯折 + 时间膨胀），
   * 第二阶段在可操控的五维虫洞时空喉道内穿梭，
   * 第三阶段从白洞喷发跃出至全新宇宙尺度（930亿光年纤维网 / 近地极光 / 仙女座等）！
   */
  triggerBlackHoleDive(fromHorizonCapture = false): void {
    if (this.wormholeDive) return
    this.entryWarp = null
    this.tourActive = false
    this.followDeck = false
    this.showCarrier = true

    const destId = WORMHOLE_DEST_CYCLE[this.wormholeDestCursor % WORMHOLE_DEST_CYCLE.length]
    this.wormholeDestCursor += 1
    const destPortal = COSMIC_PORTALS.find((p) => p.id === destId) ?? COSMIC_PORTALS[COSMIC_PORTALS.length - 1]

    const usableW = Math.max(320, this.W - (this.interactive ? this.rightInset : 0))
    if (!fromHorizonCapture) {
      this.carrier.setWaypoint(usableW * 0.5, this.H * 0.48, false)
    }
    this.carrier.triggerAfterburner()

    this.wormholeDive = {
      startMs: performance.now(),
      durationMs: 3300,
      fromS: this.S,
      destPortal,
      emittedExit: false
    }
    this.selectedBody = 'blackhole'
    this.onPlayEvent?.('wormhole-enter', destPortal.name)
    this.startLoop()
    this.pushHud(true)
  }

  setCarrierWaypoint(clientX: number, clientY: number, isScan = true): void {
    const rect = this.canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    this.showCarrier = true
    this.carrier.setFollowMouse(false)
    this.carrier.setWaypoint(mx, my, isScan)
    this.ripples.push({ x: mx, y: my, startMs: performance.now(), color: isScan ? '#fbbf24' : '#38bdf8' })
    this.startLoop()
    this.pushHud(true)
  }

  setCarrierFollowMouse(enabled: boolean): void {
    this.showCarrier = true
    this.carrier.setFollowMouse(enabled)
    const pos = this.carrier.getPosition()
    this.ripples.push({ x: pos.x, y: pos.y, startMs: performance.now(), color: '#38bdf8' })
    this.startLoop()
    this.pushHud(true)
  }

  dispatchCarrierToBody(key: string): void {
    const hit = this.clickableHits.find((h) => h.key === key)
    if (!hit) return
    this.showCarrier = true
    this.carrier.setFollowMouse(false)
    if (key === 'blackhole') {
      // 派遣冲向黑洞中心即可直接触发视界捕获穿越！
      this.carrier.setWaypoint(hit.x, hit.y, false)
    } else {
      const tx = Math.max(80, hit.x - Math.max(46, hit.r + 36))
      const ty = Math.max(90, hit.y - Math.min(72, hit.r * 0.6 + 24))
      this.carrier.setWaypoint(tx, ty, false)
    }
    this.ripples.push({ x: hit.x, y: hit.y, startMs: performance.now(), color: '#38bdf8' })
    this.startLoop()
    this.pushHud(true)
  }

  launchCarrierSquadron(): void {
    this.showCarrier = true
    this.carrier.triggerCatapultLaunch()
    const pos = this.carrier.getPosition()
    this.ripples.push({ x: pos.x, y: pos.y, startMs: performance.now(), color: '#38bdf8' })
    this.startLoop()
    this.pushHud(true)
  }

  /** 曲速跃迁巡航：在核心代表尺度间高速跳跃 */
  triggerWarpJump(): void {
    this.entryWarp = null
    this.wormholeDive = null
    this.tourActive = false
    this.followDeck = false
    this.warpIntensity = 1.0
    const cycle: CosmicScaleId[] = [
      'leo-aurora',
      'earth-moon',
      'outer-solar',
      'nearby-stars',
      'black-hole',
      'milky-way',
      'laniakea',
      'cosmic-web'
    ]
    const cur = getNearestPortal(this.S).id
    const idx = cycle.indexOf(cur)
    const nextId = cycle[(idx + 1) % cycle.length]
    const nextPortal = COSMIC_PORTALS.find((p) => p.id === nextId)
    if (nextPortal) {
      this.targetS = nextPortal.s
      this.targetPitch = nextPortal.pitch
      this.targetYaw = nextPortal.yaw
    }
    this.startLoop()
    this.pushHud(true)
  }

  onDoubleClick(clientX: number, clientY: number): string {
    const rect = this.canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    this.ripples.push({ x: mx, y: my, startMs: performance.now(), color: '#38bdf8' })
    for (let i = this.clickableHits.length - 1; i >= 0; i--) {
      const hit = this.clickableHits[i]
      if (Math.hypot(mx - hit.x, my - hit.y) <= hit.r) {
        if (hit.key === 'blackhole' && Math.abs(this.S - 7.05) < 0.5) {
          this.triggerBlackHoleDive(false)
          return 'wormhole'
        }
        this.warpIntensity = 0.85
        this.selectBody(hit.key, true)
        return hit.key
      }
    }
    this.warpIntensity = 0.92
    if (this.S <= 0.35) {
      this.setScale(7.05, true)
    } else {
      this.setScale(Math.max(0.08, this.S - 1.35), true)
    }
    return 'warp'
  }

  toggleTour(dir: 1 | -1): void {
    this.entryWarp = null
    this.wormholeDive = null
    if (this.tourActive && this.tourDir === dir) {
      this.tourActive = false
      this.pushHud(true)
      return
    }
    this.tourDir = dir
    this.tourActive = true
    this.followDeck = false
    if (dir < 0 && this.S < 0.5) {
      this.S = 10.10
      this.targetS = 10.10
    } else if (dir > 0 && this.S > 9.7) {
      this.S = 0.08
      this.targetS = 0.08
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
    const rect = this.canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    if (this.interactive && this.showCarrier) {
      this.carrier.updatePointer(mx, my)
    }

    if (this.drag) {
      this.targetYaw += (clientX - this.lastX) * 0.0065
      this.targetPitch = Math.max(-1.22, Math.min(1.38, this.targetPitch + (clientY - this.lastY) * 0.0065))
      this.lastX = clientX
      this.lastY = clientY
      this.canvas.style.cursor = 'grabbing'
      if (this.tier === 'low') {
        this.yaw = this.targetYaw
        this.pitch = this.targetPitch
        this.drawFrame(performance.now(), true)
      }
      return
    }

    if (this.interactive) {
      const overCarrier = this.showCarrier && this.carrier.isHovered()
      const overBody = !overCarrier && this.clickableHits.some((h) => Math.hypot(mx - h.x, my - h.y) <= h.r)
      this.canvas.style.cursor =
        overCarrier || overBody ? 'pointer' : this.carrier.isFollowMouse() ? 'crosshair' : 'default'
    }
  }

  onPointerUp(clientX: number, clientY: number): string | null {
    const wasClick = this.drag && Math.hypot(clientX - this.downX, clientY - this.downY) < 6
    this.drag = false
    if (!wasClick) return null
    const rect = this.canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    if (this.showCarrier && this.carrier.hitTest(mx, my)) {
      this.selectedBody = 'carrier'
      this.pushHud(true)
      return 'carrier'
    }
    for (let i = this.clickableHits.length - 1; i >= 0; i--) {
      const hit = this.clickableHits[i]
      if (Math.hypot(mx - hit.x, my - hit.y) <= hit.r) {
        this.selectedBody = hit.key
        this.pushHud(true)
        return hit.key
      }
    }
    if (this.interactive && this.showCarrier) {
      if (this.carrier.isFollowMouse()) {
        this.carrier.triggerAfterburner()
      } else {
        this.carrier.setWaypoint(mx, my, false)
      }
      this.ripples.push({ x: mx, y: my, startMs: performance.now(), color: '#38bdf8' })
      this.startLoop()
      this.pushHud(true)
      return 'waypoint'
    }
    return null
  }

  setPaused(p: boolean): void {
    this.paused = p
    if (p) {
      this.carrier.clearManualKeys()
      this.stopLoop()
    } else if (this.tier !== 'low') {
      this.startLoop()
    }
  }

  getSnapshot(): CosmicHudSnapshot {
    const info = formatPhysicalSpan(this.S)
    const tel = this.carrier.getTelemetry()
    let wormholePhaseText: string | null = null
    if (this.wormholeDive) {
      const u = Math.min(1, (performance.now() - this.wormholeDive.startMs) / this.wormholeDive.durationMs)
      if (u < 0.26) wormholePhaseText = '🕳️ 阶段 1/3：跨越卡冈图雅事件视界 · 引力红移捕获...'
      else if (u < 0.84) wormholePhaseText = `🌀 阶段 2/3：爱因斯坦-罗森虫洞穿梭 → ${this.wormholeDive.destPortal.shortLabel}`
      else wormholePhaseText = `✦ 阶段 3/3：白洞视界喷发跃出 · 抵达 ${this.wormholeDive.destPortal.name}`
    }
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
      showCarrier: this.showCarrier,
      hasWaypoint: this.carrier.hasWaypoint(),
      followMouse: this.carrier.isFollowMouse(),
      controlMode: tel.mode,
      timeSpeed: this.timeSpeed,
      followDeck: this.followDeck,
      entryWarpActive: Boolean(this.entryWarp),
      wormholeActive: Boolean(this.wormholeDive),
      wormholePhaseText,
      wormholeCount: this.wormholeCount,
      anomaliesCollected: this.anomaliesCollected,
      timeDilation: this.timeDilation,
      shipSpeedKms: tel.speedKms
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

  /** Stellarium 级屏幕空间包围盒防重叠智能标注（彻底根治恒星/星系标签堆叠乱码） */
  private drawSmartLabel(
    text: string,
    ax: number,
    ay: number,
    offsetR: number,
    color: string,
    font = 'bold 11.5px "Microsoft YaHei"',
    preferCenter = false,
    force = false
  ): boolean {
    const ctx = this.ctx
    ctx.save()
    ctx.font = font
    const tw = ctx.measureText(text).width
    const th = 14
    const usableW = Math.max(320, this.W - (this.interactive ? this.rightInset : 0))

    const candidates: Array<{ x: number; y: number }> = preferCenter
      ? [
          { x: ax - tw * 0.5, y: ay - offsetR - 7 },
          { x: ax - tw * 0.5, y: ay + offsetR + 14 },
          { x: ax + offsetR + 6, y: ay + 4 }
        ]
      : [
          { x: ax + offsetR + 6, y: ay + 4 },
          { x: ax - tw * 0.5, y: ay - offsetR - 6 },
          { x: ax - offsetR - tw - 6, y: ay + 4 },
          { x: ax - tw * 0.5, y: ay + offsetR + 13 }
        ]

    let chosen: { x: number; y: number; box: LabelBox } | null = null
    for (const c of candidates) {
      if (c.x < 8 || c.x + tw > usableW - 8 || c.y - th < 38 || c.y > this.H - 118) {
        if (!force) continue
      }
      const box: LabelBox = { x0: c.x - 3, y0: c.y - th, x1: c.x + tw + 3, y1: c.y + 3 }
      const hit = this.placedLabels.some(
        (b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1)
      )
      if (!hit || force) {
        chosen = { x: c.x, y: c.y, box }
        break
      }
    }

    if (!chosen) {
      ctx.restore()
      return false
    }

    this.placedLabels.push(chosen.box)
    ctx.textAlign = 'left'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 2.8
    ctx.strokeStyle = 'rgba(3, 8, 20, 0.88)'
    ctx.strokeText(text, chosen.x, chosen.y)
    ctx.fillStyle = color
    ctx.fillText(text, chosen.x, chosen.y)
    ctx.restore()
    return true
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
    const usableW = Math.max(320, W - (this.interactive ? this.rightInset : 0))

    // 状态推进与虫洞跃迁时间线
    let wormholeTunnelAlpha = 0
    let wormholeU = 0
    if (!staticOnly) {
      if (this.wormholeDive) {
        wormholeU = Math.min(1, (now - this.wormholeDive.startMs) / this.wormholeDive.durationMs)
        if (wormholeU < 0.28) {
          // 阶段 1：迅速拉向卡冈图雅黑洞视界
          const k = wormholeU / 0.28
          this.S = this.wormholeDive.fromS + (7.05 - this.wormholeDive.fromS) * Math.min(1, k * 1.35)
          this.targetS = 7.05
          this.timeDilation = Math.max(0.08, 1 - k * 0.92)
          wormholeTunnelAlpha = Math.max(0, (k - 0.55) / 0.45)
        } else if (wormholeU < 0.84) {
          // 阶段 2：五维爱因斯坦-罗森桥虫洞时空隧道
          wormholeTunnelAlpha = 1.0
          this.timeDilation = 0.08
          const mid = (wormholeU - 0.28) / 0.56
          if (mid > 0.65) {
            this.S = this.wormholeDive.destPortal.s
            this.targetS = this.wormholeDive.destPortal.s
            this.targetPitch = this.wormholeDive.destPortal.pitch
            this.targetYaw = this.wormholeDive.destPortal.yaw
          }
        } else {
          // 阶段 3：白洞喷发跨尺度跃出
          const outK = (wormholeU - 0.84) / 0.16
          wormholeTunnelAlpha = 1 - outK
          this.S = this.wormholeDive.destPortal.s
          this.targetS = this.wormholeDive.destPortal.s
          this.timeDilation = 0.08 + outK * 0.92
          if (!this.wormholeDive.emittedExit) {
            this.wormholeDive.emittedExit = true
            this.wormholeCount += 1
            this.selectedBody = this.wormholeDive.destPortal.body
            this.ripples.push({ x: usableW * 0.5, y: H * 0.48, startMs: now, color: '#fde047' })
            this.spawnBurst(usableW * 0.5, H * 0.48, '#7dd3fc', 22)
            this.onPlayEvent?.('wormhole-exit', this.wormholeDive.destPortal.name)
          }
        }
        if (wormholeU >= 1) {
          this.wormholeDive = null
          this.lastWormholeEndMs = now
          this.timeDilation = 1.0
          this.pushHud(true)
        }
      } else if (this.entryWarp) {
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
        if (this.tourActive && this.timeSpeed > 0) {
          const slowZone = COSMIC_PORTALS.some((p) => Math.abs(p.s - this.targetS) < 0.22)
          const tourMul = Math.max(0.75, this.timeSpeed)
          const step = (slowZone ? 0.0068 : 0.0155) * tourMul * this.tourDir
          this.targetS = clampScale(this.targetS + step)
          if (this.tourDir < 0 && this.targetS <= 0.085) {
            this.tourActive = false
            this.pushHud(true)
          } else if (this.tourDir > 0 && this.targetS >= COSMIC_MAX_S - 0.12) {
            this.tourActive = false
            this.pushHud(true)
          }
        }
      }
      if (!this.drag) {
        const yawSpd = this.timeSpeed === 0 ? 0 : Math.min(2.2, 0.55 + this.timeSpeed * 0.45)
        this.targetYaw += (this.tourActive ? 0.0042 : this.interactive ? 0.0011 : 0.0005) * yawSpd
      }
      this.yaw += (this.targetYaw - this.yaw) * 0.12
      this.pitch += (this.targetPitch - this.pitch) * 0.12
      this.timeSec += (this.interactive ? 0.022 : 0.032) * this.timeSpeed
      this.warpIntensity = Math.max(0, this.warpIntensity * 0.93 - 0.004)
    }

    this.clickableHits = []
    this.placedLabels = [
      { x0: 0, y0: 0, x1: 318, y1: 146 },
      { x0: 0, y0: H - 122, x1: usableW, y1: H }
    ]
    if (this.interactive && this.showCarrier) {
      const sp = this.carrier.getPosition()
      this.placedLabels.push({
        x0: sp.x - 128,
        y0: sp.y - 82,
        x1: sp.x + 128,
        y1: sp.y + 56
      })
    }

    // 非交互工作态机甲纪元微网格背景保护
    if (!this.interactive && this.theme === 'cyber-mech') {
      ctx.clearRect(0, 0, W, H)
      ctx.strokeStyle = 'rgba(0, 245, 160, 0.18)'
      ctx.lineWidth = 0.9
      for (let i = 0; i < 42; i++) {
        const s = this.bank.bg[i]
        const sx = (s.x * 0.5 + 0.5) * W
        const sy = (s.y * 0.5 + 0.5) * H
        const sz = 2.6 + Math.sin(now * 0.002 + i) * 0.9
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

    // 宇宙背景底色
    const isHolo = this.theme === 'cyber-mech'
    const isMars = this.theme === 'mars-outpost'
    const bg = ctx.createRadialGradient(usableW * 0.5, H * 0.46, 20, usableW * 0.5, H * 0.5, Math.max(W, H) * 0.78)
    if (isHolo) {
      bg.addColorStop(0, '#08221b')
      bg.addColorStop(0.6, '#051311')
      bg.addColorStop(1, '#030809')
    } else if (isMars) {
      bg.addColorStop(0, '#23100a')
      bg.addColorStop(0.58, '#130806')
      bg.addColorStop(1, '#080302')
    } else {
      bg.addColorStop(0, '#09142b')
      bg.addColorStop(0.55, '#040814')
      bg.addColorStop(1, '#02040a')
    }
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const stride = this.interactive ? 1 : 2
    const ambientMul = this.interactive ? 1.0 : 0.72
    const drawLabels = this.interactive && this.showLabels
    const drawOrbits = this.interactive ? this.showOrbits : true

    const baseScale = Math.min(usableW, H) * 0.31
    const p3 = (x: number, y: number, z: number, sc: number) =>
      proj3(x, y, z, sc, this.yaw, this.pitch, usableW, H)

    // 计算当前黑洞引力透镜场强度（供背景星光实时弯曲成爱因斯坦环！）
    const wBH = layerWeight(this.S, 6.45, 6.82, 7.28, 7.66) * ambientMul
    const bhCenter = p3(0, 0, 0, baseScale)
    const bhRsPx =
      wBH > 0.02
        ? Math.max(16, Math.min(Math.min(usableW, H) * 0.18, 62 * Math.pow(1.95, 7.05 - this.S))) * wBH
        : 0
    const bhRePx = bhRsPx * 1.72
    if (!this.wormholeDive && wBH <= 0.1) {
      this.timeDilation = 1.0
    }

    // 视差背景恒星（叠加广义相对论爱因斯坦环引力透镜实时偏折与增亮！）
    for (let i = 0; i < this.bank.bg.length; i += stride) {
      const st = this.bank.bg[i]
      const sxNorm = (((st.x - this.yaw * 0.08 * (0.4 + st.z)) % 2) + 3) % 2 - 1
      const syNorm = (((st.y + this.pitch * 0.06 * (0.4 + st.z)) % 2) + 3) % 2 - 1
      let px = (sxNorm * 0.5 + 0.5) * W
      let py = (syNorm * 0.5 + 0.5) * H
      let sz = st.sz
      let alpha = st.a * ambientMul

      if (bhRePx > 4) {
        const lensed = applyEinsteinLensing(px, py, bhCenter.x, bhCenter.y, bhRsPx, bhRePx)
        if (lensed.occluded) continue
        px = lensed.x
        py = lensed.y
        alpha = Math.min(1, alpha * lensed.magnification)
        if (lensed.magnification > 1.35) sz *= Math.min(1.9, lensed.magnification * 0.85)
      }

      ctx.globalAlpha = alpha
      ctx.fillStyle = isHolo ? '#7dd3fc' : isMars ? '#fed7aa' : st.c
      ctx.fillRect(px, py, sz, sz)
    }
    ctx.globalAlpha = 1

    // ==================== LAYER 1: ① 近地极光与空间站 (0.08) & ② 地球与月球 (0.55) ====================
    const wEarth = layerWeight(this.S, -0.4, 0.0, 0.92, 1.55) * ambientMul
    if (wEarth > 0.01) {
      ctx.save()
      ctx.globalAlpha = wEarth
      const zoomF = Math.pow(3.05, 0.55 - this.S)
      const sc = baseScale * zoomF
      const earthR = Math.max(2, Math.min(usableW * 0.44, 102 * zoomF))

      if (drawOrbits) {
        this.drawOrbit3D(0.58, 0.88, sc, isHolo ? 'rgba(125,211,252,0.45)' : 'rgba(52,211,153,0.48)', [3, 3])
        this.drawOrbit3D(1.06, 0.04, sc, 'rgba(76,201,240,0.26)', [5, 5])
        this.drawOrbit3D(2.15, 0.09, sc, isHolo ? 'rgba(186,230,253,0.48)' : 'rgba(245,183,76,0.45)')
      }

      const mAng = this.timeSec * 0.42 + 0.8
      const mPos = p3(2.15 * Math.cos(mAng), 0.19 * Math.sin(mAng), 2.15 * Math.sin(mAng), sc)
      const ePos = p3(0, 0, 0, sc)
      const moonR = Math.max(4, earthR * 0.275)

      const drawMoon = (): void => {
        if (mPos.x < -moonR * 2 || mPos.x > W + moonR * 2 || mPos.y < -moonR * 2 || mPos.y > H + moonR * 2) return
        const mr = moonR * mPos.f
        if (isHolo) {
          this.drawHoloSphere(mPos.x, mPos.y, mr, '#bae6fd')
        } else if (!drawPhotorealPlanet(ctx, 'moon', mPos.x, mPos.y, mr, this.timeSec * 0.14 + this.yaw * 0.35, 0.11)) {
          this.drawLitSphere(mPos.x, mPos.y, mr, '#e3e6ee', '#7d8392')
        }
        if (drawLabels) {
          this.drawSmartLabel('🌙 月球 (38.44万 km)', mPos.x, mPos.y, mr, isHolo ? '#bae6fd' : '#f5b74c', 'bold 12px "Microsoft YaHei"', true)
        }
        this.clickableHits.push({ key: 'moon', x: mPos.x, y: mPos.y, r: Math.max(18, mr * 1.35) })
      }

      const drawEarth = (): void => {
        if (isHolo) {
          this.drawHoloSphere(ePos.x, ePos.y, earthR, '#38bdf8')
        } else if (!drawPhotorealPlanet(ctx, 'earth', ePos.x, ePos.y, earthR, this.timeSec * 0.18 + this.yaw * 0.72 + 0.35, 0.408)) {
          this.drawLitSphere(ePos.x, ePos.y, earthR, '#3aa3ff', '#1353a8')
        }

        // 近地极光磁层椭圆帷幕（在 S < 0.48 特写档绚丽浮现！）
        if (!isHolo && earthR > 78) {
          const auroraAlpha = Math.min(0.85, (earthR - 78) / 140) * wEarth
          ctx.save()
          ctx.translate(ePos.x, ePos.y)
          ctx.rotate(0.408)
          for (const pole of [-1, 1]) {
            const pyPole = pole * earthR * 0.76
            const ag = ctx.createRadialGradient(0, pyPole, earthR * 0.05, 0, pyPole, earthR * 0.46)
            ag.addColorStop(0, `rgba(52, 211, 153, ${(auroraAlpha * 0.58).toFixed(2)})`)
            ag.addColorStop(0.55, `rgba(168, 85, 247, ${(auroraAlpha * 0.34).toFixed(2)})`)
            ag.addColorStop(1, 'rgba(16, 185, 129, 0)')
            ctx.fillStyle = ag
            ctx.beginPath()
            ctx.ellipse(0, pyPole, earthR * 0.46, earthR * 0.15, 0, 0, Math.PI * 2)
            ctx.fill()

            // 动态磁力线极光光柱波纹
            ctx.strokeStyle = `rgba(110, 231, 183, ${(auroraAlpha * 0.62).toFixed(2)})`
            ctx.lineWidth = 1.4
            ctx.beginPath()
            for (let k = -6; k <= 6; k++) {
              const ax0 = k * earthR * 0.055
              const wave = Math.sin(this.timeSec * 2.6 + k * 0.9) * earthR * 0.025
              const ay0 = pyPole + wave
              ctx.moveTo(ax0, ay0)
              ctx.lineTo(ax0 * 1.08, ay0 + pole * earthR * (0.08 + 0.03 * Math.sin(this.timeSec * 3.1 + k)))
            }
            ctx.stroke()
          }
          ctx.restore()
        }

        // 近地空间站（408 km 低轨，特写时展现 H 型双太阳能翼桁架精细结构）
        const issA = this.timeSec * 1.65
        const issP = p3(0.58 * Math.cos(issA), 0.42 * Math.sin(issA), 0.58 * Math.sin(issA), sc)
        if (issP.z > -0.22 || earthR < 45) {
          this.drawSpaceStation(issP.x, issP.y, Math.max(1, Math.min(2.6, earthR / 95)), issA)
          if (drawLabels && zoomF > 0.55) {
            this.drawSmartLabel(
              this.S < 0.25 ? '🛰️ 空间站 (408km · 7.66km/s) & 极光层' : '🛰️ 空间站轨道 (408km)',
              issP.x,
              issP.y,
              10,
              '#34d399',
              'bold 11px "Microsoft YaHei"'
            )
          }
          this.clickableHits.push({ key: 'iss', x: issP.x, y: issP.y, r: 22 })
        }

        // 低轨卫星星座微光点（近地极光特写态可见）
        if (earthR > 120) {
          for (let sat = 0; sat < 4; sat++) {
            const sa = -this.timeSec * (1.2 + sat * 0.25) + sat * 1.7
            const sp = p3(0.64 * Math.cos(sa), 0.28 * Math.cos(sa + sat), 0.64 * Math.sin(sa), sc)
            if (sp.z > -0.1) {
              ctx.fillStyle = '#bae6fd'
              ctx.fillRect(sp.x - 1.2, sp.y - 1.2, 2.4, 2.4)
            }
          }
        }

        if (drawLabels && earthR < usableW * 0.38) {
          this.drawSmartLabel('🌍 地球 (直径 12,742 km)', ePos.x, ePos.y, earthR + 4, '#4cc9f0', 'bold 12.5px "Microsoft YaHei"', true)
        }
        this.clickableHits.push({ key: 'earth', x: ePos.x, y: ePos.y, r: Math.max(24, Math.min(earthR, 140)) })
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

    // ==================== LAYER 2: ③ 太阳 & ④ 内太阳系 & ⑤ 外太阳系 (0.95 ~ 4.75) ====================
    const wSolar = layerWeight(this.S, 0.95, 1.45, 4.25, 4.82) * ambientMul
    if (wSolar > 0.01) {
      ctx.save()
      ctx.globalAlpha = wSolar
      const zoomF = Math.pow(2.35, 2.65 - this.S)
      const sc = baseScale * 0.56 * zoomF
      const sunP = p3(0, 0, 0, sc)
      const sunR = Math.max(4, Math.min(usableW * 0.24, 22 * Math.pow(2.0, 2.15 - this.S)))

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

      if (this.S > 1.85 && this.S < 4.65) {
        ctx.fillStyle = isHolo ? 'rgba(125,211,252,0.35)' : 'rgba(180,175,165,0.44)'
        for (let i = 0; i < this.bank.asteroids.length; i += stride) {
          const a = this.bank.asteroids[i]
          const ang = a.a + this.timeSec * a.spd * 0.18
          const p = p3(a.r * Math.cos(ang), a.y, a.r * Math.sin(ang), sc)
          if (p.x > -8 && p.x < W + 8 && p.y > -8 && p.y < H + 8) ctx.fillRect(p.x, p.y, a.sz, a.sz)
        }
        if (this.S > 3.1) {
          ctx.fillStyle = 'rgba(130,185,245,0.36)'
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

      // 高偏心率长周期双尾彗星（蓝色背日离子尾 + 金白弧形尘埃尾）
      if (this.S > 1.85 && this.S < 4.35) {
        const cAng = this.timeSec * 0.24 + 1.15
        const cx3 = 1.95 * Math.cos(cAng) - 0.85
        const cz3 = 1.18 * Math.sin(cAng)
        const cy3 = 0.42 * Math.sin(cAng + 0.4)
        const cp = p3(cx3, cy3, cz3, sc)
        const awayAngle = Math.atan2(cp.y - sunP.y, cp.x - sunP.x)
        const tailLen = Math.min(86, Math.max(24, 38 * zoomF * 0.6))
        this.drawDualTailComet(cp.x, cp.y, awayAngle, tailLen)
        if (drawLabels && this.S > 2.15 && this.S < 3.45) {
          this.drawSmartLabel('☄️ 双尾彗星', cp.x, cp.y, 7, '#7dd3fc', '11px "Microsoft YaHei"')
        }
        this.clickableHits.push({ key: 'comet', x: cp.x, y: cp.y, r: 18 })
      }

      const drawList: Array<{ z: number; draw: () => void }> = [
        {
          z: sunP.z,
          draw: () => {
            if (isHolo) this.drawHoloSphere(sunP.x, sunP.y, sunR, '#fde047')
            else this.drawSunDetailed(sunP.x, sunP.y, sunR, this.timeSec)
            if (drawLabels) {
              this.drawSmartLabel('☀ 太阳', sunP.x, sunP.y, sunR + 3, '#ffe58f', 'bold 12px "Microsoft YaHei"', true)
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
        const pr = Math.max(2.4, Math.min(36, pl.sz * Math.pow(zoomF, 0.35) * pp.f))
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
              this.drawSmartLabel(
                pl.name,
                pp.x,
                pp.y,
                pr + 2,
                this.selectedBody === pl.key ? '#f5b74c' : '#d8e8ff',
                `${this.selectedBody === pl.key ? 'bold ' : ''}11.5px "Microsoft YaHei"`,
                true,
                this.selectedBody === pl.key
              )
            }
            this.clickableHits.push({ key: pl.key, x: pp.x, y: pp.y, r: Math.max(15, pr + 6) })
          }
        })
      }

      drawList.sort((a, b) => a.z - b.z).forEach((item) => item.draw())
      ctx.restore()
    }

    // ==================== LAYER 3: ⑥ 日球层顶与奥尔特彗星云 (4.35 ~ 5.72) ====================
    const wOort = layerWeight(this.S, 4.35, 4.78, 5.28, 5.72) * ambientMul
    if (wOort > 0.01) {
      ctx.save()
      ctx.globalAlpha = wOort
      const sc = baseScale * 0.85 * Math.pow(2.3, 5.05 - this.S)
      const cP = p3(0, 0, 0, sc)
      const helioR = Math.max(10, Math.min(130, sc * 0.28))

      // 日球层顶气泡 + 星际风弓形激波弧（Heliopause Bow Shock）
      const hg = ctx.createRadialGradient(cP.x, cP.y, 2, cP.x, cP.y, helioR)
      hg.addColorStop(0, 'rgba(255, 232, 145, 0.9)')
      hg.addColorStop(0.35, 'rgba(56, 189, 248, 0.28)')
      hg.addColorStop(0.85, 'rgba(139, 92, 246, 0.14)')
      hg.addColorStop(1, 'rgba(56, 189, 248, 0)')
      ctx.fillStyle = hg
      ctx.beginPath()
      ctx.arc(cP.x, cP.y, helioR, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.52)'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(cP.x - helioR * 0.18, cP.y, helioR * 1.18, -0.95, 0.95)
      ctx.stroke()

      // 旅行者 1 号 (~166 AU) & 旅行者 2 号 (~139 AU) 真实逃逸轨迹
      const v1 = p3(0.46, 0.26, 0.16, sc)
      const v2 = p3(0.34, -0.28, 0.22, sc)
      ctx.strokeStyle = '#34d399'
      ctx.lineWidth = 1.3
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(cP.x, cP.y)
      ctx.lineTo(v1.x, v1.y)
      ctx.moveTo(cP.x, cP.y)
      ctx.lineTo(v2.x, v2.y)
      ctx.stroke()
      ctx.setLineDash([])

      ctx.fillStyle = '#34d399'
      ctx.beginPath()
      ctx.arc(v1.x, v1.y, 3.2, 0, Math.PI * 2)
      ctx.arc(v2.x, v2.y, 2.6, 0, Math.PI * 2)
      ctx.fill()

      if (drawLabels) {
        this.drawSmartLabel('🛰️ 旅行者 1 号 (~166 AU · 已入星际空间)', v1.x, v1.y, 6, '#34d399', 'bold 11px "Microsoft YaHei"')
        this.drawSmartLabel('🛰️ 旅行者 2 号 (~139 AU)', v2.x, v2.y, 6, '#6ee7b7', '10.5px "Microsoft YaHei"')
        this.drawSmartLabel('☀ 日球层激波边界 (~120 AU)', cP.x, cP.y, helioR * 0.6, '#fde68a', '11px "Microsoft YaHei"', true)
      }
      this.clickableHits.push({ key: 'voyager', x: v1.x, y: v1.y, r: 24 })

      // 奥尔特球壳数万亿彗星核粒子云
      for (let i = 0; i < this.bank.oort.length; i += stride) {
        const pt = this.bank.oort[i]
        const p = p3(pt[0] * 0.62, pt[1] * 0.62, pt[2] * 0.62, sc)
        if (p.x < -8 || p.x > W + 8 || p.y < -8 || p.y > H + 8) continue
        ctx.fillStyle = 'rgba(186, 230, 253, 0.52)'
        ctx.fillRect(p.x, p.y, pt[3] * p.f, pt[3] * p.f)
      }
      if (drawOrbits) {
        this.drawOrbit3D(1.35, 0, sc, 'rgba(125, 211, 252, 0.22)', [5, 6])
      }
      ctx.restore()
    }

    // ==================== LAYER 4: ⑦ ESA Gaia DR3 3,500 颗真实恒星邻域 (5.38 ~ 6.72) ====================
    const wGaia = layerWeight(this.S, 5.38, 5.76, 6.38, 6.75) * ambientMul
    if (wGaia > 0.01) {
      ctx.save()
      ctx.globalAlpha = wGaia
      const sc = baseScale * 1.16 * Math.pow(2.35, 6.10 - this.S)
      const norm = 1 / 115.0

      if (drawOrbits) {
        for (const ly of [25, 50, 100, 150]) {
          this.drawOrbit3D(ly * norm, 0, sc, ly === 50 ? 'rgba(56,189,248,0.28)' : 'rgba(56,189,248,0.14)', [4, 5])
          if (drawLabels) {
            const lp = p3(ly * norm, 0, 0, sc)
            if (lp.x > 20 && lp.x < usableW - 60) {
              ctx.fillStyle = 'rgba(125, 211, 252, 0.68)'
              ctx.font = '10px Consolas, monospace'
              ctx.textAlign = 'left'
              ctx.fillText(`${ly} ly`, lp.x + 4, lp.y - 2)
            }
          }
        }
      }

      // 渲染 3,500 颗真实 ESA Gaia DR3 视差恒星（按 BP-RP 光谱黑体色温着色）
      const gaiaStride = this.interactive ? 1 : 3
      for (let i = 0; i < GAIA_DR3_STARS.length; i += gaiaStride) {
        const st = GAIA_DR3_STARS[i]
        const p = p3(st[0] * norm, st[1] * norm, st[2] * norm, sc)
        if (p.x < -8 || p.x > W + 8 || p.y < -8 || p.y > H + 8) continue
        const r = Math.max(0.65, Math.min(4.6, st[3] * 0.42 * p.f))
        ctx.fillStyle = isHolo ? '#7dd3fc' : st[4]
        if (r <= 1.35) {
          ctx.fillRect(p.x - r * 0.5, p.y - r * 0.5, r, r)
        } else {
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
          if (r > 2.3 && !isHolo) {
            ctx.globalAlpha = wGaia * 0.22
            ctx.beginPath()
            ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2)
            ctx.fill()
            ctx.globalAlpha = wGaia
          }
        }
      }

      // 14 颗著名近距恒星地标：按重要度排序 + 屏幕空间 AABB 防重叠碰撞剔除！
      const projectedLandmarks = REAL_NEARBY_STARS.map((m) => ({
        m,
        p: p3(m.x * norm, m.y * norm, m.z * norm, sc)
      })).sort((a, b) => b.m.priority - a.m.priority)

      for (const { m, p } of projectedLandmarks) {
        if (p.x < -20 || p.x > usableW + 20 || p.y < -20 || p.y > H + 20) continue
        const sr = Math.max(2.0, m.r * 0.78 * p.f)
        ctx.fillStyle = m.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, sr, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = m.color
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(p.x, p.y, sr + 3.0, 0, Math.PI * 2)
        ctx.stroke()

        if (drawLabels) {
          this.drawSmartLabel(m.name, p.x, p.y, sr + 3, m.color, 'bold 11px "Microsoft YaHei"')
        }
      }
      const centerP = p3(0, 0, 0, sc)
      this.clickableHits.push({ key: 'nearby', x: centerP.x, y: centerP.y, r: 30 })
      ctx.restore()
    }

    // ==================== LAYER 5: ⑧ 超大质量黑洞视界 · 卡冈图雅 (6.45 ~ 7.66) ====================
    if (wBH > 0.01) {
      ctx.save()
      ctx.globalAlpha = wBH
      const rs = Math.max(18, bhRsPx / Math.max(0.15, wBH))
      this.drawRelativisticBlackHole(bhCenter.x, bhCenter.y, rs, this.timeSec, isHolo, drawLabels)
      this.clickableHits.push({ key: 'blackhole', x: bhCenter.x, y: bhCenter.y, r: Math.max(38, rs * 1.9) })

      // 星舰靠近黑洞时的潮汐引力牵引、时间膨胀解算与视界自动捕获穿越！
      if (this.interactive && !staticOnly && this.showCarrier && !this.wormholeDive && wBH > 0.45) {
        const shipPos = this.carrier.getPosition()
        const dx = bhCenter.x - shipPos.x
        const dy = bhCenter.y - shipPos.y
        const dist = Math.hypot(dx, dy)
        this.timeDilation = computeTimeDilation(dist, rs)

        if (dist < rs * 4.8 && dist > 6) {
          const pull = Math.min(0.42, (rs * rs * 0.22) / Math.max(160, dist * dist))
          this.carrier.applyGravitationalPull((dx / dist) * pull, (dy / dist) * pull)
        }
        if (dist < rs * 0.96 && now - this.lastWormholeEndMs > 2800) {
          this.triggerBlackHoleDive(true)
        }
      }
      ctx.restore()
    }

    // ==================== LAYER 6: ⑨ 银河系 4 旋臂全景 (7.35 ~ 8.38) ====================
    const wMW = layerWeight(this.S, 7.35, 7.68, 8.12, 8.42) * ambientMul
    if (wMW > 0.01) {
      ctx.save()
      ctx.globalAlpha = wMW
      const sc = baseScale * 1.48 * Math.pow(2.35, 7.90 - this.S)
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
        cg.addColorStop(0, 'rgba(255,248,215,0.96)')
        cg.addColorStop(0.28, 'rgba(255,195,110,0.48)')
        cg.addColorStop(0.65, 'rgba(130,165,255,0.13)')
        cg.addColorStop(1, 'rgba(0,0,0,0)')
      }
      ctx.fillStyle = cg
      ctx.beginPath()
      ctx.arc(coreP.x, coreP.y, coreRad, 0, Math.PI * 2)
      ctx.fill()

      const mwStride = this.interactive ? 1 : 3
      for (let i = 0; i < this.bank.milkyWay.length; i += mwStride) {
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
        this.drawSmartLabel('📍 太阳系 (猎户臂 · 距银心 2.6万光年)', sunGalP.x, sunGalP.y, 10, '#4cc9f0', 'bold 11.5px "Microsoft YaHei"')
        this.drawSmartLabel('⚫ 银心 · 人马座 A* (双击潜入视界)', coreP.x, coreP.y, 18, '#fbbf24', 'bold 11.5px "Microsoft YaHei"', true)
      }
      this.clickableHits.push({ key: 'milkyway', x: coreP.x, y: coreP.y, r: 32 })
      ctx.restore()
    }

    // ==================== LAYER 7: ⑩ 本星系群 · 银河×仙女座 M31 引力交汇 (8.18 ~ 9.15) ====================
    const wLG = layerWeight(this.S, 8.18, 8.48, 8.88, 9.16) * ambientMul
    if (wLG > 0.01) {
      ctx.save()
      ctx.globalAlpha = wLG
      const sc = baseScale * 1.04 * Math.pow(2.35, 8.68 - this.S)
      const mwP = p3(0, 0, 0, sc)
      const m31 = LOCAL_GROUP_GALAXIES[1]
      const m31P = p3(m31.x, m31.y, m31.z, sc)

      // 银河系 <-> 仙女座 M31 引力蓝移潮汐桥
      if (drawOrbits) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)'
        ctx.lineWidth = 1.6
        ctx.setLineDash([6, 5])
        ctx.beginPath()
        ctx.moveTo(mwP.x, mwP.y)
        ctx.lineTo(m31P.x, m31P.y)
        ctx.stroke()
        ctx.setLineDash([])
      }
      if (drawLabels) {
        this.drawSmartLabel(
          '← 254 万光年 · 正以 110 km/s 相向靠近 →',
          (mwP.x + m31P.x) * 0.5,
          (mwP.y + m31P.y) * 0.5,
          4,
          '#fbbf24',
          'bold 11px "Microsoft YaHei"',
          true
        )
      }

      for (const g of LOCAL_GROUP_GALAXIES) {
        const gp = p3(g.x, g.y, g.z, sc)
        if (gp.x < -60 || gp.x > W + 60 || gp.y < -60 || gp.y > H + 60) continue
        const rad = Math.max(5, g.sz * 25 * gp.f)
        this.drawMiniGalaxy(gp.x, gp.y, rad, g.tilt, g.col, Boolean(g.spiral), this.timeSec)
        if (drawLabels) {
          this.drawSmartLabel(
            g.name,
            gp.x,
            gp.y,
            rad * 0.65 + 4,
            g.col,
            `${g.spiral ? 'bold ' : ''}11px "Microsoft YaHei"`,
            true
          )
        }
      }
      this.clickableHits.push({ key: 'andromeda', x: m31P.x, y: m31P.y, r: 38 })
      this.clickableHits.push({ key: 'milkyway', x: mwP.x, y: mwP.y, r: 30 })
      ctx.restore()
    }

    // ==================== LAYER 8: ⑪ 拉尼亚凯亚超星系团 · 巨引源星流 (8.92 ~ 9.80) ====================
    const wLan = layerWeight(this.S, 8.92, 9.20, 9.60, 9.85) * ambientMul
    if (wLan > 0.01) {
      ctx.save()
      ctx.globalAlpha = wLan
      const sc = baseScale * 1.15 * Math.pow(2.4, 9.42 - this.S)

      for (let idx = 0; idx < this.bank.laniakeaStreams.length; idx++) {
        const st = this.bank.laniakeaStreams[idx]
        ctx.strokeStyle =
          idx % 3 === 0
            ? 'rgba(56, 189, 248, 0.48)'
            : idx % 3 === 1
              ? 'rgba(167, 139, 250, 0.38)'
              : 'rgba(251, 191, 36, 0.32)'
        ctx.lineWidth = 1.25
        ctx.beginPath()
        for (let k = 0; k < st.length; k++) {
          const p = p3(st[k][0], st[k][1], st[k][2], sc)
          if (k === 0) ctx.moveTo(p.x, p.y)
          else ctx.lineTo(p.x, p.y)
        }
        ctx.stroke()

        // 沿引力流线缓慢漂移的超星系团光点
        const uFloat = (this.timeSec * 0.85 + idx * 0.41) % (st.length - 1)
        const k0 = Math.floor(uFloat)
        const kf = uFloat - k0
        const mx3 = st[k0][0] + (st[k0 + 1][0] - st[k0][0]) * kf
        const my3 = st[k0][1] + (st[k0 + 1][1] - st[k0][1]) * kf
        const mz3 = st[k0][2] + (st[k0 + 1][2] - st[k0][2]) * kf
        const mp = p3(mx3, my3, mz3, sc)
        ctx.fillStyle = '#f8fafc'
        ctx.fillRect(mp.x - 1.2, mp.y - 1.2, 2.4, 2.4)
      }

      const gaP = p3(GREAT_ATTRACTOR[0], GREAT_ATTRACTOR[1], GREAT_ATTRACTOR[2], sc)
      const gg = ctx.createRadialGradient(gaP.x, gaP.y, 2, gaP.x, gaP.y, 48)
      gg.addColorStop(0, '#ffffff')
      gg.addColorStop(0.28, 'rgba(251, 191, 36, 0.88)')
      gg.addColorStop(0.62, 'rgba(244, 63, 94, 0.32)')
      gg.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = gg
      ctx.beginPath()
      ctx.arc(gaP.x, gaP.y, 48, 0, Math.PI * 2)
      ctx.fill()

      // 标记本星系群在拉尼亚凯亚羽毛末梢的位置
      const ourStreamEnd = this.bank.laniakeaStreams[0][2]
      const ourP = p3(ourStreamEnd[0], ourStreamEnd[1], ourStreamEnd[2], sc)
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(ourP.x, ourP.y, 6 + Math.sin(this.timeSec * 4) * 2, 0, Math.PI * 2)
      ctx.stroke()

      if (drawLabels) {
        this.drawSmartLabel('🧲 巨引源 Great Attractor (十万星系引力汇聚谷底)', gaP.x, gaP.y, 18, '#fde047', 'bold 12px "Microsoft YaHei"', true)
        this.drawSmartLabel('📍 本星系群 / 银河系所在末梢', ourP.x, ourP.y, 9, '#38bdf8', 'bold 11px "Microsoft YaHei"')
      }
      this.clickableHits.push({ key: 'laniakea', x: gaP.x, y: gaP.y, r: 42 })
      ctx.restore()
    }

    // ==================== LAYER 9: ⑫ 930 亿光年可观测宇宙纤维网 & CMB 视界 (9.62 ~ 10.35) ====================
    const wWeb = layerWeight(this.S, 9.62, 9.88, 10.30, 10.60) * ambientMul
    if (wWeb > 0.01) {
      ctx.save()
      ctx.globalAlpha = wWeb
      const sc = baseScale * 1.18 * Math.pow(2.1, 10.10 - this.S)
      const centerP = p3(0, 0, 0, sc)
      const cmbR = Math.max(80, Math.min(Math.min(usableW, H) * 0.44, sc * 1.24))

      // 外围 138 亿年 CMB 宇宙微波背景辐射退耦球壳（Planck 蓝橙温度涨落光环）
      const cmbGrad = ctx.createRadialGradient(centerP.x, centerP.y, cmbR * 0.84, centerP.x, centerP.y, cmbR * 1.06)
      cmbGrad.addColorStop(0, 'rgba(14, 165, 233, 0)')
      cmbGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.18)')
      cmbGrad.addColorStop(0.82, 'rgba(251, 191, 36, 0.28)')
      cmbGrad.addColorStop(0.95, 'rgba(239, 68, 68, 0.22)')
      cmbGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = cmbGrad
      ctx.beginPath()
      ctx.arc(centerP.x, centerP.y, cmbR * 1.06, 0, Math.PI * 2)
      ctx.fill()

      if (drawOrbits) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)'
        ctx.lineWidth = 1.4
        ctx.setLineDash([6, 5])
        ctx.beginPath()
        ctx.arc(centerP.x, centerP.y, cmbR, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
      }

      // 投影 115 个超星系团节点与 ~380 条暗物质宇宙纤维网丝
      const projNodes = this.bank.webNodes.map((n) => p3(n[0], n[1], n[2], sc))
      for (let i = 0; i < this.bank.webEdges.length; i++) {
        const [a, b, strength] = this.bank.webEdges[i]
        const pa = projNodes[a]
        const pb = projNodes[b]
        ctx.strokeStyle =
          i % 3 === 0
            ? `rgba(167, 139, 250, ${(strength * 0.46 * wWeb).toFixed(2)})`
            : `rgba(56, 189, 248, ${(strength * 0.42 * wWeb).toFixed(2)})`
        ctx.lineWidth = 0.7 + strength * 1.3
        ctx.beginPath()
        ctx.moveTo(pa.x, pa.y)
        ctx.lineTo(pb.x, pb.y)
        ctx.stroke()
      }

      for (let i = 0; i < projNodes.length; i++) {
        const pn = projNodes[i]
        const nr = Math.max(1.2, this.bank.webNodes[i][3] * 0.75 * pn.f)
        ctx.fillStyle = i % 4 === 0 ? '#fde68a' : '#bae6fd'
        ctx.beginPath()
        ctx.arc(pn.x, pn.y, nr, 0, Math.PI * 2)
        ctx.fill()
      }

      // 可观测宇宙几何中心（我们所在观测原点）
      ctx.strokeStyle = '#34d399'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(centerP.x, centerP.y, 7 + Math.sin(this.timeSec * 4) * 2, 0, Math.PI * 2)
      ctx.stroke()

      if (drawLabels) {
        this.drawSmartLabel(
          '🌐 宇宙微波背景辐射视界 (CMB · 大爆炸后 38 万年 · 共动直径 930 亿光年)',
          centerP.x,
          centerP.y - cmbR,
          6,
          '#fde68a',
          'bold 11.5px "Microsoft YaHei"',
          true
        )
        this.drawSmartLabel('📍 观测中心 · 银河系', centerP.x, centerP.y, 10, '#34d399', 'bold 11px "Microsoft YaHei"')
      }
      this.clickableHits.push({ key: 'cosmicweb', x: centerP.x, y: centerP.y, r: Math.max(42, cmbR * 0.35) })
      ctx.restore()
    }

    // ==================== LAYER 10: 可玩量子奇点晶簇 + 五维虫洞穿越隧道 + 星桥号曲速星舰 ====================
    if (this.interactive && !staticOnly) {
      // 1. 可玩深空量子奇点晶簇（Space 脉冲激光击碎或驾舰撞击采集）
      this.updateAndDrawAnomalies(usableW, H)

      // 2. 偶发深空流星
      if (!isHolo && now - this.lastMeteorMs > 4200 && this.meteors.length < 2) {
        this.lastMeteorMs = now
        const sx = usableW * (0.12 + Math.random() * 0.72)
        const sy = H * (0.06 + Math.random() * 0.34)
        const ang = 0.42 + Math.random() * 0.35
        const spd = 7 + Math.random() * 4.5
        this.meteors.push({ x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0, maxLife: 32 })
      }
      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i]
        m.x += m.vx
        m.y += m.vy
        m.life += 1
        const alpha = Math.sin((m.life / m.maxLife) * Math.PI) * 0.72
        if (alpha > 0.02) {
          const mg = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 7, m.y - m.vy * 7)
          mg.addColorStop(0, `rgba(224, 242, 254, ${alpha.toFixed(2)})`)
          mg.addColorStop(0.4, `rgba(56, 189, 248, ${(alpha * 0.5).toFixed(2)})`)
          mg.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.strokeStyle = mg
          ctx.lineWidth = 1.6
          ctx.beginPath()
          ctx.moveTo(m.x, m.y)
          ctx.lineTo(m.x - m.vx * 7, m.y - m.vy * 7)
          ctx.stroke()
        }
        if (m.life >= m.maxLife) this.meteors.splice(i, 1)
      }

      // 3. 爱因斯坦-罗森桥五维虫洞交互隧道（穿越黑洞期间全屏展开，随星舰位置实时弯曲！）
      if (wormholeTunnelAlpha > 0.02) {
        this.drawWormholeTunnel(usableW, H, now, wormholeTunnelAlpha, wormholeU)
      }

      // 4. 曲速星轨径向光束
      const activeWarp = this.entryWarp ? 0.58 : this.warpIntensity
      if (activeWarp > 0.03) {
        ctx.save()
        const cx = usableW * 0.5
        const cy = H * 0.48
        for (let i = 0; i < 64; i++) {
          const st = this.bank.bg[(i * 9) % this.bank.bg.length]
          const ang = Math.atan2(st.y, st.x)
          const r0 = (0.14 + st.z * 0.52) * Math.min(usableW, H) * 0.85
          const len = (24 + st.z * 85) * activeWarp
          ctx.strokeStyle =
            i % 4 === 0
              ? `rgba(253, 224, 71, ${(activeWarp * 0.42).toFixed(2)})`
              : `rgba(125, 211, 252, ${(activeWarp * 0.55).toFixed(2)})`
          ctx.lineWidth = 0.9 + st.z * 1.1
          ctx.beginPath()
          ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0)
          ctx.lineTo(cx + Math.cos(ang) * (r0 + len), cy + Math.sin(ang) * (r0 + len))
          ctx.stroke()
        }
        ctx.restore()
      }
    }

    // 知识沉淀永久点亮恒星信标（Obsidian 笔记 / Whisper 转写 / Docling 文档入库自动诞生）
    if (this.interactive && this.namedBeacons.length > 0 && wormholeTunnelAlpha < 0.5) {
      ctx.save()
      ctx.font = '600 10.5px "Microsoft YaHei", sans-serif'
      this.namedBeacons.slice(0, 8).forEach((b, idx) => {
        let hash = 0
        for (let c = 0; c < b.id.length; c++) {
          hash = (hash * 31 + b.id.charCodeAt(c)) >>> 0
        }
        const baseNx = ((hash % 1000) / 1000) * 0.72
        const baseNy = (((hash >> 10) % 1000) / 1000) * 0.52
        const bx = usableW * (0.12 + ((baseNx + Math.sin(this.timeSec * 0.08 + idx) * 0.012 + 1) % 0.76))
        const by = H * (0.17 + ((baseNy + Math.cos(this.timeSec * 0.07 + idx) * 0.01 + 1) % 0.56))
        const pulse = 0.72 + 0.28 * Math.sin(now * 0.0035 + idx * 1.3)
        const col = idx % 3 === 0 ? '#fde047' : idx % 3 === 1 ? '#38bdf8' : '#a78bfa'
        ctx.fillStyle = col
        ctx.globalAlpha = 0.88 * pulse
        ctx.beginPath()
        ctx.moveTo(bx, by - 5.5)
        ctx.lineTo(bx + 2.1, by - 2.1)
        ctx.lineTo(bx + 5.5, by)
        ctx.lineTo(bx + 2.1, by + 2.1)
        ctx.lineTo(bx, by + 5.5)
        ctx.lineTo(bx - 2.1, by + 2.1)
        ctx.lineTo(bx - 5.5, by)
        ctx.lineTo(bx - 2.1, by - 2.1)
        ctx.closePath()
        ctx.fill()

        if (drawLabels) {
          ctx.globalAlpha = 0.82
          const tag = `✦ ${b.title.slice(0, 14)}`
          ctx.fillStyle = 'rgba(8, 16, 30, 0.72)'
          const tw = ctx.measureText(tag).width + 10
          ctx.fillRect(bx + 8, by - 8, tw, 16)
          ctx.fillStyle = col
          ctx.fillText(tag, bx + 13, by + 4)
        }
      })
      ctx.restore()
    }

    // 「星桥号 · 曲速星舰 SF-01」+ 6 架 AI 无人机编队
    if (this.interactive && this.showCarrier) {
      const hit = this.carrier.updateAndDraw(ctx, {
        usableW,
        H,
        now,
        timeSec: this.timeSec,
        speedMul: this.timeSpeed,
        scaleS: this.S,
        showLabels: drawLabels,
        isHolo,
        onlineSlots: this.onlineSlots,
        selected: this.selectedBody === 'carrier'
      })
      this.clickableHits.push({ key: 'carrier', x: hit.x, y: hit.y, r: hit.r })
    }

    // 奇点晶簇粉碎星尘粒子爆裂
    for (let i = this.sparkBursts.length - 1; i >= 0; i--) {
      const sp = this.sparkBursts[i]
      sp.x += sp.vx
      sp.y += sp.vy
      sp.vx *= 0.95
      sp.vy *= 0.95
      sp.life += 1
      if (sp.life >= sp.maxLife) {
        this.sparkBursts.splice(i, 1)
        continue
      }
      ctx.save()
      ctx.globalAlpha = 1 - sp.life / sp.maxLife
      ctx.fillStyle = sp.color
      ctx.beginPath()
      ctx.arc(sp.x, sp.y, 2.2 * (1 - sp.life / sp.maxLife) + 0.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // 战术冲击波环
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i]
      const age = (now - rp.startMs) / 680
      if (age >= 1) {
        this.ripples.splice(i, 1)
        continue
      }
      ctx.save()
      ctx.globalAlpha = (1 - age) * 0.78
      ctx.strokeStyle = rp.color
      ctx.lineWidth = 2 * (1 - age * 0.6)
      ctx.beginPath()
      ctx.arc(rp.x, rp.y, 10 + age * 58, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
  }

  /** 绘制卡冈图雅 / 人马座 A* 级相对论黑洞（上下引力透镜双拱吸积盘 + 多普勒增亮 + 光子环 + 两极喷流） */
  private drawRelativisticBlackHole(
    bx: number,
    by: number,
    rs: number,
    t: number,
    isHolo: boolean,
    drawLabels: boolean
  ): void {
    const ctx = this.ctx
    const tiltAngle = -0.18 + Math.sin(this.yaw * 0.35) * 0.08
    const diskRx = rs * 3.85
    const diskRy = rs * Math.max(0.58, Math.min(1.35, 0.78 + Math.sin(this.pitch) * 0.45))

    ctx.save()
    ctx.translate(bx, by)
    ctx.rotate(tiltAngle)

    // 1. 南北两极相对论同步辐射等离子体喷流（Relativistic Polar Jets）
    for (const dir of [-1, 1]) {
      const jetLen = rs * 4.2
      const jg = ctx.createLinearGradient(0, 0, 0, dir * jetLen)
      jg.addColorStop(0, 'rgba(186, 230, 253, 0.55)')
      jg.addColorStop(0.35, 'rgba(139, 92, 246, 0.28)')
      jg.addColorStop(1, 'rgba(56, 189, 248, 0)')
      ctx.fillStyle = jg
      ctx.beginPath()
      ctx.moveTo(-rs * 0.16, dir * rs * 0.9)
      ctx.lineTo(-rs * 0.58, dir * jetLen)
      ctx.lineTo(rs * 0.58, dir * jetLen)
      ctx.lineTo(rs * 0.16, dir * rs * 0.9)
      ctx.closePath()
      ctx.fill()
    }

    // 2. 外围爱因斯坦引力透镜光晕
    const outerGlow = ctx.createRadialGradient(0, 0, rs * 0.9, 0, 0, rs * 4.2)
    outerGlow.addColorStop(0, 'rgba(253, 224, 71, 0.38)')
    outerGlow.addColorStop(0.38, 'rgba(249, 115, 22, 0.18)')
    outerGlow.addColorStop(0.75, 'rgba(56, 189, 248, 0.08)')
    outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = outerGlow
    ctx.beginPath()
    ctx.arc(0, 0, rs * 4.2, 0, Math.PI * 2)
    ctx.fill()

    // 3. 上下双拱引力透镜弯曲背面吸积盘（背面吸积盘光线越过黑洞上下方形成卡冈图雅标志双拱！）
    const dopplerGrad = ctx.createLinearGradient(-diskRx, 0, diskRx, 0)
    if (isHolo) {
      dopplerGrad.addColorStop(0, 'rgba(224, 242, 254, 0.95)')
      dopplerGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.65)')
      dopplerGrad.addColorStop(1, 'rgba(14, 116, 144, 0.35)')
    } else {
      // 左侧迎面高速旋转：相对论多普勒蓝移聚束炽白金青；右侧背离：多普勒红移深橙暗红！
      dopplerGrad.addColorStop(0, 'rgba(186, 230, 253, 0.85)')
      dopplerGrad.addColorStop(0.22, 'rgba(254, 249, 195, 0.98)')
      dopplerGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.86)')
      dopplerGrad.addColorStop(0.78, 'rgba(234, 88, 12, 0.56)')
      dopplerGrad.addColorStop(1, 'rgba(153, 27, 27, 0.25)')
    }

    // 上方主引力透镜光拱 + 下方次级引力透镜光拱
    ctx.strokeStyle = dopplerGrad
    ctx.lineWidth = Math.max(4, rs * 0.42)
    ctx.beginPath()
    ctx.ellipse(0, -rs * 0.06, rs * 1.48, rs * 1.36, 0, Math.PI * 1.05, Math.PI * 1.95)
    ctx.stroke()

    ctx.lineWidth = Math.max(3, rs * 0.28)
    ctx.beginPath()
    ctx.ellipse(0, rs * 0.06, rs * 1.42, rs * 1.28, 0, Math.PI * 0.06, Math.PI * 0.94)
    ctx.stroke()

    // 4. 赤道吸积盘「后半盘」（被黑洞事件视界遮挡的后侧）
    ctx.lineWidth = Math.max(5, rs * 0.55)
    ctx.beginPath()
    ctx.ellipse(0, 0, diskRx * 0.78, diskRy * 0.78, 0, Math.PI, Math.PI * 2)
    ctx.stroke()

    // 5. 事件视界绝对黑影（Schwarzschild Event Horizon Shadow）+ 1.5 R_s 炽白光子环（Photon Ring）
    ctx.fillStyle = '#010206'
    ctx.beginPath()
    ctx.arc(0, 0, rs, 0, Math.PI * 2)
    ctx.fill()

    // 极锐利光子球闭合轨道光环（左侧多普勒增亮新月）
    const photonG = ctx.createLinearGradient(-rs, 0, rs, 0)
    photonG.addColorStop(0, '#ffffff')
    photonG.addColorStop(0.45, '#fde047')
    photonG.addColorStop(1, 'rgba(234, 88, 12, 0.55)')
    ctx.strokeStyle = photonG
    ctx.lineWidth = Math.max(1.8, rs * 0.075)
    ctx.beginPath()
    ctx.arc(0, 0, rs * 1.03, 0, Math.PI * 2)
    ctx.stroke()

    // 6. 赤道吸积盘「前半盘」（横跨于黑洞黑影正前方，形成真实立体穿插遮挡！）
    const baseAlpha = ctx.globalAlpha
    for (let ring = 0; ring < 3; ring++) {
      const kf = 0.60 + ring * 0.19
      ctx.strokeStyle = dopplerGrad
      ctx.globalAlpha = baseAlpha * (0.96 - ring * 0.22)
      ctx.lineWidth = Math.max(3.0, rs * (0.40 - ring * 0.08))
      ctx.beginPath()
      ctx.ellipse(0, 0, diskRx * kf, diskRy * kf, 0, -0.05, Math.PI + 0.05)
      ctx.stroke()
    }
    ctx.globalAlpha = baseAlpha

    // 7. 吸积盘开普勒差速旋转等离子体流光粒子（前半盘实时掠过黑洞前方）
    for (let i = 0; i < this.bank.accretionSparks.length; i++) {
      const sp = this.bank.accretionSparks[i]
      const a = sp.angle + t * sp.omega
      const sinA = Math.sin(a)
      const cosA = Math.cos(a)
      const px = cosA * rs * sp.rNorm
      const py = sinA * (diskRy / diskRx) * rs * sp.rNorm + sp.yJitter * rs
      // 后半盘且落在黑洞阴影内的粒子被事件视界吞没遮挡
      if (sinA < 0 && Math.hypot(px, py) < rs * 1.06) continue
      const doppler = 0.5 - cosA * 0.5 // 左侧 cosA < 0 迎面增亮
      ctx.fillStyle =
        doppler > 0.68
          ? '#f0f9ff'
          : doppler > 0.42
            ? '#fde047'
            : '#fb923c'
      ctx.globalAlpha = Math.min(1, 0.35 + doppler * 0.65)
      ctx.fillRect(px, py, sp.sz * (0.8 + doppler * 0.6), sp.sz * 0.9)
    }

    ctx.restore()

    if (drawLabels) {
      this.drawSmartLabel(
        '🕳️ 卡冈图雅 / 人马座 A* 黑洞视界 (驾舰冲入视界或按 B 穿越虫洞)',
        bx,
        by,
        rs * 1.55 + 8,
        '#fde047',
        'bold 12px "Microsoft YaHei"',
        true,
        true
      )
    }
  }

  /** 五维爱因斯坦-罗森桥虫洞时空喉道（随星舰位置实时弯曲的可交互超空间隧道） */
  private drawWormholeTunnel(
    usableW: number,
    H: number,
    now: number,
    alpha: number,
    progressU: number
  ): void {
    const ctx = this.ctx
    const ship = this.carrier.getPosition()
    const steerX = (ship.x - usableW * 0.5) * 0.36
    const steerY = (ship.y - H * 0.48) * 0.36
    const vx = usableW * 0.5 + steerX
    const vy = H * 0.48 + steerY
    const maxR = Math.hypot(usableW, H) * 0.72

    ctx.save()
    ctx.globalAlpha = alpha * 0.94

    const tunnelBg = ctx.createRadialGradient(vx, vy, 6, vx, vy, maxR)
    tunnelBg.addColorStop(0, '#ffffff')
    tunnelBg.addColorStop(0.09, 'rgba(56, 189, 248, 0.92)')
    tunnelBg.addColorStop(0.28, 'rgba(88, 28, 135, 0.78)')
    tunnelBg.addColorStop(0.65, 'rgba(8, 18, 44, 0.88)')
    tunnelBg.addColorStop(1, 'rgba(2, 4, 12, 0.95)')
    ctx.fillStyle = tunnelBg
    ctx.fillRect(0, 0, this.W, H)

    // 26 道向镜头高速扑来的弯曲时空度规光环
    const flow = (now * 0.0024) % 1
    for (let i = 0; i < 26; i++) {
      const u = ((i + flow) / 26)
      const r = Math.pow(u, 2.35) * maxR
      const wobbleX = Math.sin(u * 8 + now * 0.005) * 26 * (1 - u)
      const wobbleY = Math.cos(u * 7 + now * 0.004) * 18 * (1 - u)
      ctx.strokeStyle =
        i % 3 === 0
          ? `rgba(253, 224, 71, ${(u * 0.85).toFixed(2)})`
          : i % 2 === 0
            ? `rgba(56, 189, 248, ${(u * 0.9).toFixed(2)})`
            : `rgba(192, 132, 252, ${(u * 0.8).toFixed(2)})`
      ctx.lineWidth = 1.0 + u * 3.2
      ctx.beginPath()
      ctx.ellipse(
        vx * (1 - u * 0.45) + usableW * 0.5 * (u * 0.45) + wobbleX,
        vy * (1 - u * 0.45) + H * 0.48 * (u * 0.45) + wobbleY,
        Math.max(2, r),
        Math.max(2, r * 0.82),
        u * 1.4 + now * 0.001,
        0,
        Math.PI * 2
      )
      ctx.stroke()
    }

    // 72 道契伦科夫超空间扭曲流光束
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2 + Math.sin(now * 0.002 + k) * 0.05
      const r0 = 14 + ((k * 19 + now * 0.45) % (maxR * 0.65))
      const r1 = r0 * 1.38 + 24
      ctx.strokeStyle = k % 4 === 0 ? 'rgba(254, 240, 138, 0.78)' : 'rgba(125, 211, 252, 0.72)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(vx + Math.cos(a) * r0, vy + Math.sin(a) * r0)
      ctx.lineTo(vx + Math.cos(a) * r1, vy + Math.sin(a) * r1)
      ctx.stroke()
    }

    if (progressU > 0.78) {
      const flash = (progressU - 0.78) / 0.22
      ctx.fillStyle = `rgba(224, 242, 254, ${(Math.sin(flash * Math.PI) * 0.72).toFixed(2)})`
      ctx.fillRect(0, 0, this.W, H)
    }
    ctx.restore()
  }

  /** 更新与绘制可玩深空量子奇点晶簇（支持 Space 脉冲激光击碎或星舰近距采集） */
  private updateAndDrawAnomalies(usableW: number, H: number): void {
    const ctx = this.ctx
    const shipPos = this.carrier.getPosition()
    const bolts = this.carrier.getActiveBolts()

    for (let i = 0; i < this.anomalies.length; i++) {
      const an = this.anomalies[i]
      an.nx += an.vx
      an.ny += an.vy
      if (an.nx < 0.1 || an.nx > 0.88) an.vx *= -1
      if (an.ny < 0.14 || an.ny > 0.76) an.vy *= -1

      const ax = an.nx * usableW
      const ay = an.ny * H
      const col = an.hue === 'gold' ? '#fde047' : an.hue === 'violet' ? '#c084fc' : '#38bdf8'

      // 检测激光脉冲命中或星舰牵引采集
      let collected = false
      if (this.showCarrier && Math.hypot(shipPos.x - ax, shipPos.y - ay) < 38) {
        collected = true
      } else {
        for (const b of bolts) {
          if (Math.hypot(b.x - ax, b.y - ay) < 24) {
            this.carrier.removeBolt(b.id)
            collected = true
            break
          }
        }
      }

      if (collected) {
        this.anomaliesCollected += 1
        this.spawnBurst(ax, ay, col, 18)
        this.ripples.push({ x: ax, y: ay, startMs: performance.now(), color: col })
        this.respawnAnomaly(i)
        this.onPlayEvent?.('anomaly-hit')
        this.pushHud(true)
        continue
      }

      // 绘制旋转八面体量子奇点晶簇
      const pulse = 1 + Math.sin(this.timeSec * 3.2 + an.phase) * 0.18
      const r = 7.5 * pulse
      ctx.save()
      ctx.translate(ax, ay)
      ctx.rotate(this.timeSec * 0.9 + an.phase)

      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.4)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.4, col)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = col
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.72, 0)
      ctx.lineTo(0, r)
      ctx.lineTo(-r * 0.72, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.arc(0, 0, r * 1.65, 0, Math.PI * 1.35)
      ctx.stroke()
      ctx.restore()
    }
  }

  private drawSpaceStation(px: number, py: number, s: number, ang: number): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(ang * 0.25)
    if (s < 1.15) {
      ctx.fillStyle = '#34d399'
      ctx.beginPath()
      ctx.arc(0, 0, 3.0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      return
    }
    ctx.scale(s, s)
    // 主桁架与核心实验舱
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(-11, 0)
    ctx.lineTo(11, 0)
    ctx.moveTo(0, -4.5)
    ctx.lineTo(0, 4.5)
    ctx.stroke()
    // 四组黄金蓝光太阳能电池翼阵列
    ctx.fillStyle = '#38bdf8'
    ctx.strokeStyle = '#fbbf24'
    ctx.lineWidth = 0.6
    for (const sx of [-9, -5.5, 5.5, 9]) {
      ctx.fillRect(sx - 1.3, -6.5, 2.6, 4.8)
      ctx.strokeRect(sx - 1.3, -6.5, 2.6, 4.8)
      ctx.fillRect(sx - 1.3, 1.7, 2.6, 4.8)
      ctx.strokeRect(sx - 1.3, 1.7, 2.6, 4.8)
    }
    ctx.restore()
  }

  private drawDualTailComet(px: number, py: number, awayAngle: number, len: number): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(awayAngle)
    // 1. 笔直蓝色电离气体离子尾（恒背太阳）
    const ionG = ctx.createLinearGradient(0, 0, len * 1.15, 0)
    ionG.addColorStop(0, 'rgba(125, 211, 252, 0.9)')
    ionG.addColorStop(0.5, 'rgba(56, 189, 248, 0.35)')
    ionG.addColorStop(1, 'rgba(56, 189, 248, 0)')
    ctx.strokeStyle = ionG
    ctx.lineWidth = 2.0
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(len * 1.15, 0)
    ctx.stroke()

    // 2. 微弯金白硅酸盐尘埃尾
    const dustG = ctx.createLinearGradient(0, 0, len, len * 0.28)
    dustG.addColorStop(0, 'rgba(254, 243, 199, 0.85)')
    dustG.addColorStop(0.55, 'rgba(253, 224, 71, 0.28)')
    dustG.addColorStop(1, 'rgba(253, 224, 71, 0)')
    ctx.strokeStyle = dustG
    ctx.lineWidth = 3.4
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(len * 0.52, len * 0.08, len * 0.96, len * 0.28)
    ctx.stroke()

    // 彗发与明亮冰核
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  private drawMiniGalaxy(
    px: number,
    py: number,
    rad: number,
    tilt: number,
    col: string,
    isSpiral: boolean,
    t: number
  ): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(tilt)
    const gr = ctx.createRadialGradient(0, 0, 1, 0, 0, rad * 1.35)
    gr.addColorStop(0, '#ffffff')
    gr.addColorStop(0.32, col)
    gr.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = gr
    ctx.beginPath()
    ctx.ellipse(0, 0, rad * 1.48, rad * 0.58, 0, 0, Math.PI * 2)
    ctx.fill()

    if (isSpiral && rad > 12) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)'
      ctx.lineWidth = 1.2
      for (const arm of [0, Math.PI]) {
        ctx.beginPath()
        for (let k = 0; k <= 18; k++) {
          const u = k / 18
          const a = arm + u * 3.4 + t * 0.05
          const rr = u * rad * 1.28
          const gx = Math.cos(a) * rr
          const gy = Math.sin(a) * rr * 0.39
          if (k === 0) ctx.moveTo(gx, gy)
          else ctx.lineTo(gx, gy)
        }
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  private drawOrbit3D(radius: number, inc: number, scalePx: number, color: string, dash?: number[]): void {
    const ctx = this.ctx
    const usableW = Math.max(320, this.W - (this.interactive ? this.rightInset : 0))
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
        usableW,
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

  private drawSunDetailed(px: number, py: number, r: number, t: number): void {
    if (r < 1.2) return
    const ctx = this.ctx
    const gOuter = ctx.createRadialGradient(px, py, r * 0.5, px, py, r * 3.8)
    gOuter.addColorStop(0, 'rgba(255,245,190,0.95)')
    gOuter.addColorStop(0.24, 'rgba(255,180,60,0.52)')
    gOuter.addColorStop(0.54, 'rgba(255,105,30,0.16)')
    gOuter.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = gOuter
    ctx.beginPath()
    ctx.arc(px, py, r * 3.8, 0, Math.PI * 2)
    ctx.fill()

    if (r > 12) {
      const flareW = Math.min(this.W * 0.42, r * 7.2)
      const fg = ctx.createLinearGradient(px - flareW, py, px + flareW, py)
      fg.addColorStop(0, 'rgba(56, 189, 248, 0)')
      fg.addColorStop(0.32, 'rgba(186, 230, 253, 0.14)')
      fg.addColorStop(0.5, 'rgba(255, 245, 200, 0.48)')
      fg.addColorStop(0.68, 'rgba(186, 230, 253, 0.14)')
      fg.addColorStop(1, 'rgba(56, 189, 248, 0)')
      ctx.fillStyle = fg
      ctx.fillRect(px - flareW, py - Math.max(1.2, r * 0.055), flareW * 2, Math.max(2.4, r * 0.11))
    }

    // 使用真实 SDO 太阳光球米粒组织 + 临边昏暗球面贴图，未就绪时平滑回退至渐变核
    if (!drawPhotorealPlanet(ctx, 'sun', px, py, r, t * 0.15 + this.yaw * 0.4, 0.12)) {
      const core = ctx.createRadialGradient(px - r * 0.2, py - r * 0.2, r * 0.1, px, py, r)
      core.addColorStop(0, '#ffffff')
      core.addColorStop(0.45, '#ffe885')
      core.addColorStop(0.82, '#ff982b')
      core.addColorStop(1, '#d9480f')
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.arc(px, py, r, 0, Math.PI * 2)
      ctx.fill()
    }

    if (r > 20) {
      ctx.save()
      ctx.strokeStyle = 'rgba(255, 165, 62, 0.52)'
      ctx.lineWidth = Math.max(1.4, r * 0.032)
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9 + t * 0.22
        ctx.beginPath()
        ctx.arc(
          px + Math.cos(a) * r * 0.98,
          py + Math.sin(a) * r * 0.98,
          r * 0.17 * (0.7 + 0.3 * Math.sin(t * 1.8 + k)),
          a - 1.1,
          a + 1.1
        )
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  private drawPlanetBody(p: PlanetDef, px: number, py: number, r: number, t: number): void {
    if (r < 0.8) return
    const ctx = this.ctx
    if (p.rings && r > 2.5) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(-0.36)
      ctx.strokeStyle = 'rgba(205, 184, 142, 0.50)'
      ctx.lineWidth = Math.max(1.2, r * 0.18)
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 2.28, r * 0.65, 0, Math.PI, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = 'rgba(240, 220, 178, 0.68)'
      ctx.lineWidth = Math.max(1.2, r * 0.24)
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 1.84, r * 0.52, 0, Math.PI, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = 'rgba(3, 7, 18, 0.72)'
      ctx.lineWidth = Math.max(1.6, r * 0.44)
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 2.02, r * 0.58, 0, Math.PI * 1.68, Math.PI * 1.98)
      ctx.stroke()
      ctx.restore()
    }

    const tilt = p.key === 'earth' ? 0.408 : p.key === 'saturn' ? -0.36 : p.key === 'uranus' ? 1.38 : 0.08
    const rot = t * (p.key === 'jupiter' ? 0.62 : p.key === 'earth' ? 0.42 : 0.30) + p.phase
    if (!drawPhotorealPlanet(ctx, p.key as TexturedPlanetKey, px, py, r, rot, tilt)) {
      this.drawLitSphere(px, py, r, p.col, p.col2)
    }

    if (p.urRing && r > 4) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(1.38)
      ctx.strokeStyle = 'rgba(155,235,245,0.44)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 1.72, r * 0.42, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    if (p.rings && r > 2.5) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(-0.36)
      ctx.strokeStyle = 'rgba(218, 198, 155, 0.70)'
      ctx.lineWidth = Math.max(1.2, r * 0.18)
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 2.28, r * 0.65, 0, 0, Math.PI)
      ctx.stroke()

      ctx.strokeStyle = 'rgba(248, 232, 194, 0.86)'
      ctx.lineWidth = Math.max(1.2, r * 0.24)
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 1.84, r * 0.52, 0, 0, Math.PI)
      ctx.stroke()
      ctx.restore()
    }
  }
}
