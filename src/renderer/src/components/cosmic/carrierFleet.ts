// 星桥 v4.7 纯正科幻曲速母舰「星桥号 · 曲速星舰 (SF-01)」+ 6 架 AI 无人机护航编队 + WASD/脉冲激光可玩飞行引擎
// 参考 GitHub a1studmuffin/SpaceshipGenerator 与 endless-sky 太空飞船造型与惯性操控美学：
// 采用 560×300 (2× 超采样) 离屏预烘焙太空战巡构型：前伸双叉超距磁轨颚（中央电弧聚变槽）、前掠菱形机动主翼、
// 3D 环绕式阿库别瑞全息曲速环（Alcubierre Warp Ring）、中轴蓝宝石多面体星舰驾驶舱、中置聚变晶核与四联矢量离子引擎，
// 彻底告别平顶海面轮船感；支持鼠标点飞、F 键光标伴飞、WASD/方向键矢量手驾、Shift 曲速过载与 Space 超光速脉冲激光！

export interface CarrierWaypoint {
  x: number
  y: number
  createdAt: number
  isScan?: boolean
}

export type CarrierControlMode = 'patrol' | 'waypoint' | 'follow-mouse' | 'manual'

export type ManualFlightKey = 'up' | 'down' | 'left' | 'right' | 'boost'

export interface PulseBolt {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  heading: number
  life: number
  maxLife: number
}

interface FighterUnit {
  slotId: string
  shortLabel: string
  offsetAngle: number
  orbitDist: number
  launchProgress: number
  x: number
  y: number
  heading: number
  trail: Array<{ x: number; y: number }>
}

const FIGHTER_SPECS = [
  { slotId: 'command', shortLabel: '反重力', offsetAngle: -0.54, orbitDist: 80 },
  { slotId: 'doubao', shortLabel: '豆包', offsetAngle: 0.54, orbitDist: 80 },
  { slotId: 'gemini', shortLabel: 'Gemini', offsetAngle: -1.30, orbitDist: 98 },
  { slotId: 'obsidian', shortLabel: 'Obsidian', offsetAngle: 1.30, orbitDist: 98 },
  { slotId: 'githubDesktop', shortLabel: 'GitHub', offsetAngle: -2.16, orbitDist: 110 },
  { slotId: 'feishuMinutes', shortLabel: '妙记', offsetAngle: 2.16, orbitDist: 110 }
]

const SPRITE_W = 560
const SPRITE_H = 300
let starshipSpriteNormal: HTMLCanvasElement | null = null
let starshipSpriteHolo: HTMLCanvasElement | null = null

/** 绘制阿库别瑞曲速环的半圈（backHalf=true 绘于机身底层，backHalf=false 绘于机脊顶层，形成真实 3D 环套穿插感） */
function drawAlcubierreRingHalf(
  ctx: CanvasRenderingContext2D,
  isHolo: boolean,
  backHalf: boolean
): void {
  ctx.save()
  ctx.translate(-10, 0)
  ctx.rotate(0.18)
  const startA = backHalf ? Math.PI * 0.5 : -Math.PI * 0.5
  const endA = backHalf ? Math.PI * 1.5 : Math.PI * 0.5

  // 外层钛黑曲速线圈护套
  ctx.strokeStyle = isHolo ? 'rgba(56, 189, 248, 0.48)' : backHalf ? '#111e34' : '#263d63'
  ctx.lineWidth = backHalf ? 5.6 : 6.6
  ctx.beginPath()
  ctx.ellipse(0, 0, 15.5, 47, 0, startA, endA)
  ctx.stroke()

  // 金属高光倒角边
  ctx.strokeStyle = isHolo ? '#bae6fd' : backHalf ? 'rgba(125, 211, 252, 0.35)' : 'rgba(186, 230, 253, 0.72)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.ellipse(0, 0, 17.8, 49.2, 0, startA, endA)
  ctx.stroke()

  // 内嵌契伦科夫全息曲速等离子流道
  ctx.strokeStyle = isHolo ? '#7dd3fc' : backHalf ? 'rgba(56, 189, 248, 0.52)' : '#38bdf8'
  ctx.lineWidth = backHalf ? 2.0 : 2.6
  ctx.beginPath()
  ctx.ellipse(0, 0, 15.5, 47, 0, startA, endA)
  ctx.stroke()

  if (!backHalf) {
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.88)'
    ctx.lineWidth = 1.0
    ctx.beginPath()
    ctx.ellipse(0, 0, 15.5, 47, 0, -Math.PI * 0.42, Math.PI * 0.42)
    ctx.stroke()
  }
  ctx.restore()
}

/** 一次性预烘焙 2× 超采样纯正科幻曲速母舰「星桥号 SF-01」（零平顶船甲板，立体航天星舰构型） */
function getStarshipHullSprite(isHolo: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  if (isHolo && starshipSpriteHolo) return starshipSpriteHolo
  if (!isHolo && starshipSpriteNormal) return starshipSpriteNormal

  const c = document.createElement('canvas')
  c.width = SPRITE_W
  c.height = SPRITE_H
  const ctx = c.getContext('2d')
  if (!ctx) return null

  ctx.save()
  ctx.translate(SPRITE_W * 0.5, SPRITE_H * 0.5)
  ctx.scale(2.0, 2.0) // 280×150 逻辑 DIP 坐标系，2× 锐度绘制（总长 ~182px，翼展 ~98px）

  // 1. 先绘制阿库别瑞曲速环的「后半环」（穿行于星舰腹部下方）
  drawAlcubierreRingHalf(ctx, isHolo, true)

  // 2. 前掠菱形主翼 + 尾部双垂稳翼（左右严格对称太空空气动力/磁流体构型）
  for (const s of [-1, 1]) {
    ctx.save()
    ctx.scale(1, s)

    // 外主翼（深空钴蓝钛装甲 + 锐利前掠翼尖）
    const wingGrad = ctx.createLinearGradient(-48, 12, 22, 46)
    if (isHolo) {
      wingGrad.addColorStop(0, 'rgba(14, 165, 233, 0.22)')
      wingGrad.addColorStop(1, 'rgba(56, 189, 248, 0.36)')
    } else {
      wingGrad.addColorStop(0, '#101d33')
      wingGrad.addColorStop(0.45, '#1d3254')
      wingGrad.addColorStop(0.82, '#2b4773')
      wingGrad.addColorStop(1, '#3b5f94')
    }
    ctx.fillStyle = wingGrad
    ctx.strokeStyle = isHolo ? '#7dd3fc' : 'rgba(148, 210, 255, 0.62)'
    ctx.lineWidth = 0.85
    ctx.beginPath()
    ctx.moveTo(22, 13)
    ctx.lineTo(10, 44)   // 前掠主翼尖（Forward-Swept Wingtip）
    ctx.lineTo(-4, 46)
    ctx.lineTo(-24, 29)
    ctx.lineTo(-56, 33)  // 后掠外尾翼尖
    ctx.lineTo(-74, 24)
    ctx.lineTo(-66, 14)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // 翼面科幻折线装甲接缝与散热能量鳃
    ctx.strokeStyle = isHolo ? 'rgba(125,211,252,0.3)' : 'rgba(7, 14, 28, 0.72)'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(14, 16)
    ctx.lineTo(2, 43)
    ctx.moveTo(-14, 18)
    ctx.lineTo(-44, 30)
    ctx.stroke()

    // 翼根发光散热能量鳃（Cyan Cherenkov Vents）
    ctx.fillStyle = isHolo ? '#7dd3fc' : '#38bdf8'
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(-10 - k * 6.5, 17.5 + k * 1.1, 4.2, 1.5)
    }

    // 外挂磁悬浮无人机弹射荚舱（Outboard Drone Pod）
    ctx.fillStyle = isHolo ? 'rgba(56,189,248,0.28)' : '#162742'
    ctx.strokeStyle = isHolo ? '#bae6fd' : '#60a5fa'
    ctx.lineWidth = 0.75
    ctx.beginPath()
    ctx.roundRect(-28, 23.5, 34, 5.6, 2.5)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(2, 25.1, 4.5, 2.4)

    // 舰首前置鸭翼姿态舵（Forward Canards）
    ctx.fillStyle = isHolo ? 'rgba(56,189,248,0.3)' : '#29446e'
    ctx.strokeStyle = isHolo ? '#7dd3fc' : 'rgba(186, 230, 253, 0.65)'
    ctx.beginPath()
    ctx.moveTo(54, 10.5)
    ctx.lineTo(43, 23.5)
    ctx.lineTo(35, 22.5)
    ctx.lineTo(39, 11.5)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.restore()
  }

  // 3. 星舰核心流线型主脊柱船体 + 前伸双叉电磁磁轨尖颚（Twin Forward Railgun Mandibles）
  ctx.save()
  ctx.shadowColor = isHolo ? 'rgba(56, 189, 248, 0.5)' : 'rgba(0, 8, 22, 0.85)'
  ctx.shadowBlur = 10
  const bodyGrad = ctx.createLinearGradient(-80, -20, 92, 20)
  if (isHolo) {
    bodyGrad.addColorStop(0, 'rgba(14, 116, 144, 0.35)')
    bodyGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.28)')
    bodyGrad.addColorStop(1, 'rgba(186, 230, 253, 0.42)')
  } else {
    bodyGrad.addColorStop(0, '#121f36')
    bodyGrad.addColorStop(0.35, '#213659')
    bodyGrad.addColorStop(0.68, '#314f7d')
    bodyGrad.addColorStop(1, '#4b72a8')
  }
  ctx.fillStyle = bodyGrad
  ctx.strokeStyle = isHolo ? '#bae6fd' : 'rgba(186, 230, 253, 0.78)'
  ctx.lineWidth = 0.95

  ctx.beginPath()
  // 右侧磁轨尖颚 → 舰尾 → 左侧磁轨尖颚 → 中央镂空电弧加速槽
  ctx.moveTo(94, -4.2)
  ctx.lineTo(68, -12.5)
  ctx.lineTo(34, -15.2)
  ctx.lineTo(-8, -17.5)
  ctx.lineTo(-54, -20.5)
  ctx.lineTo(-78, -16.5)
  ctx.lineTo(-82, -9.5)
  ctx.lineTo(-82, 9.5)
  ctx.lineTo(-78, 16.5)
  ctx.lineTo(-54, 20.5)
  ctx.lineTo(-8, 17.5)
  ctx.lineTo(34, 15.2)
  ctx.lineTo(68, 12.5)
  ctx.lineTo(94, 4.2)
  ctx.lineTo(92, 2.6)
  ctx.lineTo(54, 3.4)
  ctx.lineTo(50, 0)
  ctx.lineTo(54, -3.4)
  ctx.lineTo(92, -2.6)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  // 4. 双叉磁轨颚内侧发光加速线圈（Railgun Accelerator Coils）
  const railGrad = ctx.createLinearGradient(50, 0, 92, 0)
  railGrad.addColorStop(0, 'rgba(56, 189, 248, 0.95)')
  railGrad.addColorStop(0.6, 'rgba(167, 139, 250, 0.85)')
  railGrad.addColorStop(1, '#ffffff')
  ctx.fillStyle = railGrad
  ctx.fillRect(53, -3.3, 37, 1.2)
  ctx.fillRect(53, 2.1, 37, 1.2)
  for (let rx = 56; rx <= 86; rx += 5) {
    ctx.fillStyle = 'rgba(224, 242, 254, 0.78)'
    ctx.fillRect(rx, -4.6, 1.6, 1.5)
    ctx.fillRect(rx, 3.1, 1.6, 1.5)
  }

  // 5. 隆起中轴装甲脊梁（Raised Dorsal Spine Armor）
  const spineGrad = ctx.createLinearGradient(0, -10, 0, 10)
  if (isHolo) {
    spineGrad.addColorStop(0, 'rgba(56,189,248,0.25)')
    spineGrad.addColorStop(0.5, 'rgba(186,230,253,0.42)')
    spineGrad.addColorStop(1, 'rgba(56,189,248,0.25)')
  } else {
    spineGrad.addColorStop(0, '#1d3152')
    spineGrad.addColorStop(0.5, '#466a9e')
    spineGrad.addColorStop(1, '#1a2c4a')
  }
  ctx.fillStyle = spineGrad
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)'
  ctx.lineWidth = 0.75
  ctx.beginPath()
  ctx.moveTo(50, 0)
  ctx.lineTo(36, -8.5)
  ctx.lineTo(-58, -10.5)
  ctx.lineTo(-76, -6.5)
  ctx.lineTo(-76, 6.5)
  ctx.lineTo(-58, 10.5)
  ctx.lineTo(36, 8.5)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // 6. 中置裸露聚变反应堆晶核（Central Singularity Fusion Core）
  const coreGlow = ctx.createRadialGradient(6, 0, 0.8, 6, 0, 9.5)
  coreGlow.addColorStop(0, '#ffffff')
  coreGlow.addColorStop(0.38, '#38bdf8')
  coreGlow.addColorStop(0.75, 'rgba(139, 92, 246, 0.65)')
  coreGlow.addColorStop(1, 'rgba(14, 165, 233, 0)')
  ctx.fillStyle = coreGlow
  ctx.beginPath()
  ctx.arc(6, 0, 9.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#bae6fd'
  ctx.lineWidth = 0.85
  ctx.beginPath()
  ctx.arc(6, 0, 5.2, 0, Math.PI * 2)
  ctx.stroke()

  // 7. 流线型蓝宝石多面体全景星舰座舱盖（Centerline Aerospace Bridge Canopy）
  const canopyG = ctx.createLinearGradient(22, -4, 45, 4)
  canopyG.addColorStop(0, '#0369a1')
  canopyG.addColorStop(0.55, '#38bdf8')
  canopyG.addColorStop(1, '#e0f2fe')
  ctx.fillStyle = canopyG
  ctx.strokeStyle = '#f0f9ff'
  ctx.lineWidth = 0.75
  ctx.beginPath()
  ctx.moveTo(46, 0)
  ctx.lineTo(35, -4.6)
  ctx.lineTo(22, -3.4)
  ctx.lineTo(19, 0)
  ctx.lineTo(22, 3.4)
  ctx.lineTo(35, 4.6)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // 座舱晶格框线
  ctx.strokeStyle = 'rgba(12, 25, 48, 0.72)'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  ctx.moveTo(31, -4.1)
  ctx.lineTo(31, 4.1)
  ctx.moveTo(22, 0)
  ctx.lineTo(44, 0)
  ctx.stroke()

  // 8. 绘制阿库别瑞曲速环的「前半环」（立体横跨于星舰背脊上方！）
  drawAlcubierreRingHalf(ctx, isHolo, false)

  // 9. 曲速环背部能量锁扣与星舰呼号 "SF-01" 微雕徽标
  ctx.fillStyle = 'rgba(224, 242, 254, 0.82)'
  ctx.font = 'bold 5.2px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('SF-01', -34, 1.8)

  // 10. 舰尾四联重型矢量聚变推进喷管（Quad Vectoring Fusion Nozzles）
  for (const ey of [-18.5, -7.2, 7.2, 18.5]) {
    const isMain = Math.abs(ey) < 10
    const nw = isMain ? 9.5 : 8.0
    const nh = isMain ? 6.8 : 5.0
    ctx.fillStyle = '#091224'
    ctx.strokeStyle = '#93c5fd'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(-76, ey - nh * 0.42)
    ctx.lineTo(-76 - nw, ey - nh * 0.55)
    ctx.lineTo(-76 - nw, ey + nh * 0.55)
    ctx.lineTo(-76, ey + nh * 0.42)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#7dd3fc'
    ctx.fillRect(-76 - nw - 0.8, ey - nh * 0.36, 2.4, nh * 0.72)
  }

  ctx.restore()

  if (isHolo) starshipSpriteHolo = c
  else starshipSpriteNormal = c
  return c
}

export class StarBridgeCarrierFleet {
  private x = 420
  private y = 260
  private vx = 1.2
  private vy = -0.3
  private speedPx = 1.2
  private heading = -0.22
  private bankAngle = 0
  private initialized = false

  private controlMode: CarrierControlMode = 'patrol'
  private waypoint: CarrierWaypoint | null = null
  private mouseTarget: { x: number; y: number } | null = null
  private hovered = false

  private manualKeys: Record<ManualFlightKey, boolean> = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false
  }

  private boostTimer = 0
  private shieldTimer = 0
  private catapultPulse = 0
  private scanPulse = 0
  private muzzleFlash = 0
  private nextBoltId = 1
  private bolts: PulseBolt[] = []

  private engineTrail: Array<{ x: number; y: number; boost: number }> = []
  private fighters: FighterUnit[] = FIGHTER_SPECS.map((s) => ({
    ...s,
    launchProgress: 1,
    x: 420,
    y: 260,
    heading: -0.22,
    trail: []
  }))

  private lastScreenRect = { x: 420, y: 260, r: 74 }

  hasWaypoint(): boolean {
    return Boolean(this.waypoint)
  }

  getControlMode(): CarrierControlMode {
    return this.controlMode
  }

  isFollowMouse(): boolean {
    return this.controlMode === 'follow-mouse'
  }

  isManualPiloting(): boolean {
    return (
      this.controlMode === 'manual' &&
      (this.manualKeys.up || this.manualKeys.down || this.manualKeys.left || this.manualKeys.right)
    )
  }

  setFollowMouse(enabled: boolean): void {
    if (enabled) {
      this.controlMode = 'follow-mouse'
      this.waypoint = null
      this.boostTimer = Math.max(this.boostTimer, 0.55)
      this.shieldTimer = Math.max(this.shieldTimer, 0.45)
    } else {
      this.controlMode = this.waypoint ? 'waypoint' : 'patrol'
    }
  }

  /** WASD / 方向键 / Shift 实时矢量手驾控制 */
  setManualKey(key: ManualFlightKey, pressed: boolean): void {
    this.manualKeys[key] = pressed
    if (key === 'boost' && pressed) {
      this.boostTimer = Math.max(this.boostTimer, 0.85)
      this.shieldTimer = Math.max(this.shieldTimer, 0.65)
      return
    }
    if (pressed && (key === 'up' || key === 'down' || key === 'left' || key === 'right')) {
      this.controlMode = 'manual'
      this.waypoint = null
    }
  }

  clearManualKeys(): void {
    this.manualKeys.up = false
    this.manualKeys.down = false
    this.manualKeys.left = false
    this.manualKeys.right = false
    this.manualKeys.boost = false
  }

  updatePointer(mx: number, my: number): void {
    this.mouseTarget = { x: mx, y: my }
    this.hovered = Math.hypot(mx - this.lastScreenRect.x, my - this.lastScreenRect.y) <= this.lastScreenRect.r
  }

  isHovered(): boolean {
    return this.hovered
  }

  getPosition(): { x: number; y: number } {
    return { x: this.x, y: this.y }
  }

  setPosition(x: number, y: number): void {
    this.x = x
    this.y = y
    this.engineTrail = []
  }

  getHeading(): number {
    return this.heading
  }

  getTelemetry(): { speedKms: number; headingDeg: number; mode: CarrierControlMode } {
    const deg = ((Math.round((this.heading * 180) / Math.PI) % 360) + 360) % 360
    return {
      speedKms: Math.round(this.speedPx * 62 + this.boostTimer * 240),
      headingDeg: deg,
      mode: this.controlMode
    }
  }

  /** 左键或右键星海任意处设目标航点，曲速星舰立即转向点火飞赴该点 */
  setWaypoint(x: number, y: number, isScan = false): void {
    this.waypoint = { x, y, createdAt: performance.now(), isScan }
    if (this.controlMode !== 'follow-mouse') {
      this.controlMode = 'waypoint'
    }
    this.boostTimer = 1.0
    if (isScan) this.scanPulse = 1.0
  }

  /** 触发瞬时曲速加力与六边形偏导护盾 */
  triggerAfterburner(): void {
    this.boostTimer = 1.0
    this.shieldTimer = 0.85
  }

  /** Space 键 / 脉冲按钮：从双叉超距磁轨前颚齐射两发超光速脉冲光束 + 量子探测波 */
  firePulseWeapon(): void {
    this.muzzleFlash = 1.0
    this.shieldTimer = Math.max(this.shieldTimer, 0.5)
    this.scanPulse = Math.max(this.scanPulse, 0.72)
    const cos = Math.cos(this.heading)
    const sin = Math.sin(this.heading)
    const boltSpd = 18.5
    for (const side of [-4.5, 4.5]) {
      const bx = this.x + cos * 88 - sin * side
      const by = this.y + sin * 88 + cos * side
      this.bolts.push({
        id: this.nextBoltId++,
        x: bx,
        y: by,
        vx: cos * boltSpd + this.vx * 0.35,
        vy: sin * boltSpd + this.vy * 0.35,
        heading: this.heading,
        life: 0,
        maxLife: 46
      })
    }
    if (this.bolts.length > 24) {
      this.bolts.splice(0, this.bolts.length - 24)
    }
  }

  getActiveBolts(): PulseBolt[] {
    return this.bolts
  }

  removeBolt(id: number): void {
    const idx = this.bolts.findIndex((b) => b.id === id)
    if (idx >= 0) this.bolts.splice(idx, 1)
  }

  /** 外部黑洞潮汐引力牵引加速度 */
  applyGravitationalPull(ax: number, ay: number): void {
    this.vx += ax
    this.vy += ay
    if (Math.hypot(ax, ay) > 0.08) {
      this.shieldTimer = Math.max(this.shieldTimer, 0.35)
    }
  }

  /** 触发双侧磁悬浮无人机荚舱全编队齐飞 */
  triggerCatapultLaunch(): void {
    this.catapultPulse = 1.0
    this.boostTimer = 0.9
    this.shieldTimer = 0.9
    this.fighters.forEach((f, idx) => {
      f.launchProgress = -idx * 0.18
      f.x = this.x
      f.y = this.y
      f.trail = []
    })
  }

  hitTest(mx: number, my: number): boolean {
    return Math.hypot(mx - this.lastScreenRect.x, my - this.lastScreenRect.y) <= this.lastScreenRect.r
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    opts: {
      usableW: number
      H: number
      now: number
      timeSec: number
      speedMul: number
      scaleS: number
      showLabels: boolean
      isHolo: boolean
      onlineSlots: Set<string>
      selected: boolean
    }
  ): { x: number; y: number; r: number } {
    const { usableW, H, now, timeSec, speedMul, scaleS, showLabels, isHolo, onlineSlots, selected } = opts
    const moveScale =
      speedMul === 0 ? (this.controlMode === 'patrol' ? 0 : 0.78) : Math.max(0.58, Math.min(3.2, speedMul * 0.68))

    if (!this.initialized) {
      this.x = usableW * 0.25
      this.y = H * 0.30
      this.initialized = true
      this.fighters.forEach((f) => {
        f.x = this.x
        f.y = this.y
      })
    }

    if (this.manualKeys.boost) {
      this.boostTimer = Math.max(this.boostTimer, 0.65)
    }

    let targetX = usableW * (0.5 + 0.30 * Math.cos(timeSec * 0.14 + 1.0))
    let targetY = H * (0.43 + 0.20 * Math.sin(timeSec * 0.22 + 0.45))
    let stopNearDist = 0

    if (this.controlMode === 'manual') {
      // WASD / 方向键牛顿惯性矢量推进模式
      const turnInput = (this.manualKeys.right ? 1 : 0) - (this.manualKeys.left ? 1 : 0)
      this.heading += turnInput * 0.068
      const targetBank = Math.max(-1, Math.min(1, turnInput * 0.92))
      this.bankAngle += (targetBank - this.bankAngle) * 0.18

      const thrustAcc = this.manualKeys.up
        ? 0.42 + (this.manualKeys.boost || this.boostTimer > 0.2 ? 0.38 : 0)
        : this.manualKeys.down
          ? -0.22
          : 0
      if (thrustAcc !== 0) {
        this.vx += Math.cos(this.heading) * thrustAcc
        this.vy += Math.sin(this.heading) * thrustAcc
      }
      this.vx *= 0.958
      this.vy *= 0.958
      const maxSpd = this.manualKeys.boost || this.boostTimer > 0.2 ? 10.8 : 6.8
      const curSpd = Math.hypot(this.vx, this.vy)
      if (curSpd > maxSpd) {
        this.vx = (this.vx / curSpd) * maxSpd
        this.vy = (this.vy / curSpd) * maxSpd
      }
      this.speedPx = Math.hypot(this.vx, this.vy)
      this.x = Math.max(54, Math.min(usableW - 54, this.x + this.vx))
      this.y = Math.max(68, Math.min(H - 116, this.y + this.vy))
    } else {
      if (this.controlMode === 'follow-mouse' && this.mouseTarget) {
        targetX = Math.max(62, Math.min(usableW - 62, this.mouseTarget.x))
        targetY = Math.max(76, Math.min(H - 126, this.mouseTarget.y))
        stopNearDist = 48
      } else if (this.waypoint) {
        targetX = Math.max(62, Math.min(usableW - 62, this.waypoint.x))
        targetY = Math.max(76, Math.min(H - 126, this.waypoint.y))
        stopNearDist = 24
      }

      const dx = targetX - this.x
      const dy = targetY - this.y
      const dist = Math.hypot(dx, dy)

      if (this.waypoint && this.controlMode === 'waypoint' && dist < stopNearDist) {
        this.waypoint = null
        this.controlMode = 'patrol'
      }

      const desiredHeading = dist > 6 ? Math.atan2(dy, dx) : this.heading
      let angleDiff = desiredHeading - this.heading
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2

      const turnRate =
        this.controlMode === 'follow-mouse'
          ? 0.135
          : this.waypoint
            ? 0.11
            : 0.038
      if (dist > (stopNearDist || 6) * 0.65) {
        this.heading += angleDiff * turnRate
      }
      const targetBank = Math.max(-1, Math.min(1, angleDiff * 2.2))
      this.bankAngle += (targetBank - this.bankAngle) * 0.16

      let cruiseSpeed = 1.25 * moveScale
      if (this.controlMode === 'follow-mouse') {
        cruiseSpeed =
          dist <= stopNearDist
            ? Math.max(0.18, (dist / stopNearDist) * 0.9)
            : Math.min(8.8, 1.8 + (dist - stopNearDist) * 0.032 + this.boostTimer * 2.6)
      } else if (this.waypoint) {
        cruiseSpeed = Math.min(8.2, 2.2 + dist * 0.022 + this.boostTimer * 2.2) * Math.max(0.85, moveScale)
      } else {
        cruiseSpeed = (1.15 + this.boostTimer * 2.6) * moveScale
      }

      this.speedPx = cruiseSpeed
      this.vx = Math.cos(this.heading) * cruiseSpeed
      this.vy = Math.sin(this.heading) * cruiseSpeed

      if (speedMul > 0 || this.controlMode !== 'patrol') {
        this.x = Math.max(54, Math.min(usableW - 54, this.x + this.vx))
        this.y = Math.max(68, Math.min(H - 116, this.y + this.vy))
      }
    }

    this.boostTimer = Math.max(0, this.boostTimer - 0.016)
    this.shieldTimer = Math.max(0, this.shieldTimer - 0.02)
    this.catapultPulse = Math.max(0, this.catapultPulse - 0.012)
    this.scanPulse = Math.max(0, this.scanPulse - 0.018)
    this.muzzleFlash = Math.max(0, this.muzzleFlash - 0.09)

    const scale = scaleS > 6.5 ? 0.88 : 1.04

    // 离子曲速流光尾迹
    const tailX = this.x - Math.cos(this.heading) * (82 * scale)
    const tailY = this.y - Math.sin(this.heading) * (82 * scale)
    if (this.speedPx > 0.25) {
      this.engineTrail.push({ x: tailX, y: tailY, boost: this.boostTimer + (this.speedPx > 3.6 ? 0.5 : 0) })
      if (this.engineTrail.length > 36) this.engineTrail.shift()
    }

    // 0. 更新与绘制超光速脉冲激光束（Tachyon Pulse Bolts）
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]
      b.x += b.vx
      b.y += b.vy
      b.life += 1
      if (b.life >= b.maxLife || b.x < -40 || b.x > usableW + 40 || b.y < -40 || b.y > H + 40) {
        this.bolts.splice(i, 1)
        continue
      }
      ctx.save()
      ctx.translate(b.x, b.y)
      ctx.rotate(b.heading)
      const bg = ctx.createLinearGradient(-22, 0, 8, 0)
      bg.addColorStop(0, 'rgba(56, 189, 248, 0)')
      bg.addColorStop(0.45, 'rgba(56, 189, 248, 0.85)')
      bg.addColorStop(0.85, '#fde047')
      bg.addColorStop(1, '#ffffff')
      ctx.strokeStyle = bg
      ctx.lineWidth = 2.6
      ctx.beginPath()
      ctx.moveTo(-22, 0)
      ctx.lineTo(8, 0)
      ctx.stroke()
      ctx.restore()
    }

    // 1. 绘制目标航点 / 鼠标引导牵引线
    if (this.controlMode === 'follow-mouse' && this.mouseTarget) {
      ctx.save()
      const mx = targetX
      const my = targetY
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)'
      ctx.lineWidth = 1.1
      ctx.setLineDash([4, 5])
      ctx.beginPath()
      ctx.moveTo(this.x, this.y)
      ctx.lineTo(mx, my)
      ctx.stroke()
      ctx.setLineDash([])

      const r = 13 + Math.sin(now * 0.01) * 2.5
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.arc(mx, my, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#bae6fd'
      ctx.font = 'bold 10px "Microsoft YaHei"'
      ctx.textAlign = 'center'
      ctx.fillText('🎯 光标领航中', mx, my - r - 6)
      ctx.restore()
    } else if (this.waypoint) {
      ctx.save()
      const wp = this.waypoint
      const accent = wp.isScan ? '#fbbf24' : '#38bdf8'
      ctx.strokeStyle = wp.isScan ? 'rgba(251, 191, 36, 0.45)' : 'rgba(56, 189, 248, 0.45)'
      ctx.lineWidth = 1.25
      ctx.setLineDash([6, 5])
      ctx.beginPath()
      ctx.moveTo(this.x, this.y)
      ctx.lineTo(wp.x, wp.y)
      ctx.stroke()
      ctx.setLineDash([])

      const pulse = 11 + Math.sin(now * 0.009) * 3.2
      ctx.strokeStyle = accent
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(wp.x, wp.y, pulse, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(wp.x - 18, wp.y)
      ctx.lineTo(wp.x + 18, wp.y)
      ctx.moveTo(wp.x, wp.y - 18)
      ctx.lineTo(wp.x, wp.y + 18)
      ctx.stroke()
      ctx.fillStyle = wp.isScan ? '#fde68a' : '#bae6fd'
      ctx.font = 'bold 10.5px "Microsoft YaHei"'
      ctx.textAlign = 'center'
      ctx.fillText(wp.isScan ? '◎ 量子侦察坐标' : '◎ 曲速航点', wp.x, wp.y - pulse - 6)
      ctx.restore()
    }

    // 量子扫描扩散波
    if (this.scanPulse > 0.02) {
      ctx.save()
      const sr = (1 - this.scanPulse) * 280
      ctx.strokeStyle = `rgba(56, 189, 248, ${(this.scanPulse * 0.55).toFixed(2)})`
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(this.x, this.y, 36 + sr, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // 2. 绘制双色离子曲速尾迹流光
    if (this.engineTrail.length > 2) {
      ctx.save()
      for (let i = 1; i < this.engineTrail.length; i++) {
        const pt0 = this.engineTrail[i - 1]
        const pt1 = this.engineTrail[i]
        const ratio = i / this.engineTrail.length
        const a = ratio * (0.34 + Math.min(0.46, pt1.boost * 0.36))
        ctx.strokeStyle = isHolo
          ? `rgba(125, 211, 252, ${a.toFixed(2)})`
          : pt1.boost > 0.55
            ? `rgba(167, 139, 250, ${a.toFixed(2)})`
            : `rgba(56, 189, 248, ${a.toFixed(2)})`
        ctx.lineWidth = 1.4 + ratio * 5.0
        ctx.beginPath()
        ctx.moveTo(pt0.x, pt0.y)
        ctx.lineTo(pt1.x, pt1.y)
        ctx.stroke()
      }
      ctx.restore()
    }

    // 3. 绘制「星桥号 · 曲速星舰 SF-01」本体 + 动态阿库别瑞量子节点 + 能量护盾
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(this.heading)
    const bankSquash = 1 - Math.abs(this.bankAngle) * 0.15
    ctx.scale(scale, scale * bankSquash)

    // 六边形蜂窝能量护盾气泡（选中 / 悬停 / 加力 / 发射脉冲时激活）
    const shieldAlpha = Math.max(
      selected ? 0.62 : 0,
      this.hovered ? 0.48 : 0,
      this.shieldTimer * 0.68,
      this.catapultPulse * 0.65
    )
    if (shieldAlpha > 0.04) {
      ctx.save()
      const sg = ctx.createRadialGradient(8, 0, 28, 4, 0, 104)
      sg.addColorStop(0, 'rgba(56, 189, 248, 0)')
      sg.addColorStop(0.76, `rgba(56, 189, 248, ${(shieldAlpha * 0.16).toFixed(2)})`)
      sg.addColorStop(1, `rgba(125, 211, 252, ${(shieldAlpha * 0.46).toFixed(2)})`)
      ctx.fillStyle = sg
      ctx.strokeStyle = selected
        ? `rgba(251, 191, 36, ${shieldAlpha.toFixed(2)})`
        : `rgba(56, 189, 248, ${shieldAlpha.toFixed(2)})`
      ctx.lineWidth = 1.4
      ctx.setLineDash([8, 4])
      ctx.beginPath()
      ctx.ellipse(4, 0, 104, 54, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }

    // 四联矢量聚变引擎超音速等离子尾焰 + 马赫激波钻石环
    const thrustBoost = Math.min(1.8, this.speedPx * 0.17 + this.boostTimer * 1.05)
    const flameBase = 22 + Math.sin(now * 0.036) * 4.5 + thrustBoost * 26
    for (const ey of [-18.5, -7.2, 7.2, 18.5]) {
      const isInner = Math.abs(ey) < 10
      const fLen = isInner ? flameBase * 1.28 : flameBase * 0.88
      const halfW = isInner ? 3.5 : 2.4

      const fg = ctx.createLinearGradient(-84, ey, -84 - fLen, ey)
      fg.addColorStop(0, '#ffffff')
      fg.addColorStop(0.22, this.boostTimer > 0.25 ? '#fde047' : '#7dd3fc')
      fg.addColorStop(0.58, 'rgba(56, 189, 248, 0.72)')
      fg.addColorStop(0.86, 'rgba(139, 92, 246, 0.34)')
      fg.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = fg
      ctx.beginPath()
      ctx.moveTo(-84, ey - halfW)
      ctx.lineTo(-84 - fLen, ey)
      ctx.lineTo(-84, ey + halfW)
      ctx.closePath()
      ctx.fill()

      // 马赫激波钻石节点（Mach Diamonds）
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.beginPath()
      ctx.ellipse(-84 - fLen * 0.20, ey, fLen * 0.16, halfW * 0.44, 0, 0, Math.PI * 2)
      ctx.fill()
      if (fLen > 28) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.75)'
        ctx.beginPath()
        ctx.ellipse(-84 - fLen * 0.48, ey, 3.6, halfW * 0.38, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 贴上 560×300 2× 超采样科幻曲速星舰装甲主体
    const sprite = getStarshipHullSprite(isHolo)
    if (sprite) {
      ctx.drawImage(sprite, -SPRITE_W * 0.25, -SPRITE_H * 0.25, SPRITE_W * 0.5, SPRITE_H * 0.5)
    }

    // 双叉超距磁轨前颚中央实时跳动等离子电弧（Tachyon Accelerator Plasma Arc）
    const arcPulse = 0.45 + 0.45 * Math.sin(now * 0.022) + this.muzzleFlash * 0.6
    ctx.strokeStyle = this.muzzleFlash > 0.1 ? '#fde047' : `rgba(125, 211, 252, ${Math.min(1, arcPulse).toFixed(2)})`
    ctx.lineWidth = this.muzzleFlash > 0.1 ? 2.4 : 1.4
    ctx.beginPath()
    ctx.moveTo(52, 0)
    ctx.lineTo(64, Math.sin(now * 0.05) * 1.8)
    ctx.lineTo(78, -Math.sin(now * 0.05) * 1.8)
    ctx.lineTo(93, 0)
    ctx.stroke()

    if (this.muzzleFlash > 0.08) {
      ctx.fillStyle = `rgba(254, 240, 138, ${this.muzzleFlash.toFixed(2)})`
      ctx.beginPath()
      ctx.arc(94, 0, 5 + this.muzzleFlash * 7, 0, Math.PI * 2)
      ctx.fill()
    }

    // 阿库别瑞曲速环上的实时旋转契伦科夫量子光珠（6 颗沿椭圆环轨道旋转）
    ctx.save()
    ctx.translate(-10, 0)
    ctx.rotate(0.18)
    const ringSpd = now * (0.0038 + this.boostTimer * 0.009)
    for (let k = 0; k < 6; k++) {
      const a = ringSpd + (k * Math.PI) / 3
      // 仅绘制位于上半可见弧面 (-PI/2 .. PI/2) 的光珠，保持正确 3D 遮挡！
      if (Math.cos(a) >= -0.08) {
        const qx = 15.5 * Math.cos(a)
        const qy = 47 * Math.sin(a)
        ctx.fillStyle = k % 2 === 0 ? '#e0f2fe' : '#fde047'
        ctx.beginPath()
        ctx.arc(qx, qy, this.boostTimer > 0.2 ? 2.2 : 1.6, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()

    // 舰首曲速激波偏导弓形弧
    const bowAlpha = 0.18 + this.boostTimer * 0.55 + (this.speedPx > 3.2 ? 0.28 : 0)
    ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.92, bowAlpha).toFixed(2)})`
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(76, 0, 28, -0.72, 0.72)
    ctx.stroke()

    // 翼尖太空航行频闪信标灯（左翼红 / 右翼翠绿 / 聚变晶核呼吸白光）
    const blink = Math.sin(now * 0.009) > 0.2
    if (blink) {
      ctx.fillStyle = '#f87171'
      ctx.beginPath()
      ctx.arc(10, -44, 1.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#34d399'
      ctx.beginPath()
      ctx.arc(10, 44, 1.8, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // 星舰顶部实时遥测战术铭牌
    if (showLabels || this.hovered || selected) {
      const tel = this.getTelemetry()
      const modeTag =
        this.controlMode === 'manual'
          ? ' · 手动驾驶'
          : this.controlMode === 'follow-mouse'
            ? ' · 光标领航'
            : this.controlMode === 'waypoint'
              ? ' · 曲速直飞'
              : ''
      const labelText = `🛸 星桥号 · 曲速星舰 SF-01 (${onlineSlots.size}/6 护航 · ${tel.speedKms} km/s${modeTag})`
      ctx.save()
      ctx.font = 'bold 11px "Microsoft YaHei"'
      const tw = ctx.measureText(labelText).width
      const pillW = tw + 16
      const pillH = 20
      const px0 = this.x - pillW * 0.5
      const py0 = this.y - 56 * scale - pillH * 0.5
      ctx.fillStyle = 'rgba(4, 12, 28, 0.82)'
      ctx.strokeStyle = selected ? 'rgba(251, 191, 36, 0.8)' : 'rgba(56, 189, 248, 0.48)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(px0, py0, pillW, pillH, 10)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = selected ? '#fde68a' : this.hovered ? '#ffffff' : '#e0f2fe'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(labelText, this.x, py0 + pillH * 0.5 + 0.5)
      ctx.restore()
    }

    // 4. 绘制 6 架无尾三角前掠翼 AI 护航无人机编队
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i]
      const isOnline = onlineSlots.size === 0 ? i < 4 : onlineSlots.has(f.slotId)
      if (!isOnline && this.catapultPulse <= 0.01) continue

      f.launchProgress = Math.min(1, f.launchProgress + 0.025)
      const p = Math.max(0, f.launchProgress)
      const ease = 1 - Math.pow(1 - p, 3)

      let targetFx = this.x
      let targetFy = this.y
      if (p < 0.25) {
        const podSide = i % 2 === 0 ? 26 : -26
        const fwd = (4 + (p / 0.25) * 74) * scale
        targetFx = this.x + Math.cos(this.heading) * fwd - Math.sin(this.heading) * podSide * scale
        targetFy = this.y + Math.sin(this.heading) * fwd + Math.cos(this.heading) * podSide * scale
      } else {
        const formAngle = this.heading + f.offsetAngle + Math.sin(timeSec * 1.35 + i) * 0.11
        const distF = (26 + f.orbitDist * ease) * scale
        targetFx = this.x + Math.cos(formAngle) * distF
        targetFy = this.y + Math.sin(formAngle) * distF * 0.78
      }

      const fdx = targetFx - f.x
      const fdy = targetFy - f.y
      f.x += fdx * 0.17
      f.y += fdy * 0.17
      if (Math.hypot(fdx, fdy) > 0.6) {
        f.heading = Math.atan2(fdy, fdx)
      } else {
        f.heading = this.heading
      }

      f.trail.push({ x: f.x, y: f.y })
      if (f.trail.length > 12) f.trail.shift()

      if (f.trail.length > 1) {
        ctx.strokeStyle = isOnline ? 'rgba(56, 189, 248, 0.42)' : 'rgba(251, 191, 36, 0.42)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        for (let k = 0; k < f.trail.length; k++) {
          if (k === 0) ctx.moveTo(f.trail[k].x, f.trail[k].y)
          else ctx.lineTo(f.trail[k].x, f.trail[k].y)
        }
        ctx.stroke()
      }

      // 科幻前掠双叉无人截击机（与母舰家族化造型语言统一）
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.heading)
      ctx.fillStyle = isOnline ? '#e0f2fe' : '#fde68a'
      ctx.strokeStyle = isOnline ? '#38bdf8' : '#f59e0b'
      ctx.lineWidth = 0.65
      ctx.beginPath()
      ctx.moveTo(9.2, -1.1)
      ctx.lineTo(5.2, -1.2)
      ctx.lineTo(5.2, 1.2)
      ctx.lineTo(9.2, 1.1)
      ctx.lineTo(2.0, 2.5)
      ctx.lineTo(-4.6, 6.8)
      ctx.lineTo(-6.4, 5.4)
      ctx.lineTo(-3.4, 1.5)
      ctx.lineTo(-6.2, 0)
      ctx.lineTo(-3.4, -1.5)
      ctx.lineTo(-6.4, -5.4)
      ctx.lineTo(-4.6, -6.8)
      ctx.lineTo(2.0, -2.5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = '#0ea5e9'
      ctx.beginPath()
      ctx.arc(0.8, 0, 1.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = isOnline ? '#34d399' : '#fbbf24'
      ctx.beginPath()
      ctx.arc(-6.3, 0, 1.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      if (f.launchProgress > 0.78 && (this.hovered || selected || this.catapultPulse > 0.1)) {
        ctx.save()
        ctx.font = 'bold 9.5px "Microsoft YaHei"'
        ctx.textAlign = 'center'
        ctx.lineWidth = 2.6
        ctx.strokeStyle = 'rgba(3, 9, 22, 0.85)'
        ctx.strokeText(f.shortLabel, f.x, f.y - 10)
        ctx.fillStyle = isOnline ? '#a7f3d0' : '#fde68a'
        ctx.fillText(f.shortLabel, f.x, f.y - 10)
        ctx.restore()
      }
    }

    this.lastScreenRect = { x: this.x, y: this.y, r: Math.round(72 * scale) }
    return this.lastScreenRect
  }
}
