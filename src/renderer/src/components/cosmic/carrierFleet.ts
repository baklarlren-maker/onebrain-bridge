// 星桥 v4.6 旗舰级深空航空母舰「星桥号 CVN-01」+ 6 架 AI 护航舰载机编队 + 鼠标直飞/实时跟随引擎
// 采用 480×240 2× 超采样离屏预烘焙装甲舰体（斜角双跑道/双电磁弹射沟槽/暖光机库/三层雷达舰岛/近防炮塔/停泊机翼/舷号 01），
// 叠加实时动态离子冲击波尾焰、转向侧倾姿态、跑道序列引航灯、旋转相控阵扫描与左键指哪飞哪 / 鼠标实时跟随控制！

export interface CarrierWaypoint {
  x: number
  y: number
  createdAt: number
  isScan?: boolean
}

export type CarrierControlMode = 'patrol' | 'waypoint' | 'follow-mouse'

interface FighterUnit {
  slotId: string
  shortLabel: string
  offsetAngle: number
  orbitDist: number
  launchProgress: number // <0 排队待弹射, 0..1 滑跑升空至编队位
  x: number
  y: number
  heading: number
  trail: Array<{ x: number; y: number }>
}

const FIGHTER_SPECS = [
  { slotId: 'command', shortLabel: '反重力', offsetAngle: -0.52, orbitDist: 78 },
  { slotId: 'doubao', shortLabel: '豆包', offsetAngle: 0.52, orbitDist: 78 },
  { slotId: 'gemini', shortLabel: 'Gemini', offsetAngle: -1.28, orbitDist: 96 },
  { slotId: 'obsidian', shortLabel: 'Obsidian', offsetAngle: 1.28, orbitDist: 96 },
  { slotId: 'githubDesktop', shortLabel: 'GitHub', offsetAngle: -2.18, orbitDist: 108 },
  { slotId: 'feishuMinutes', shortLabel: '妙记', offsetAngle: 2.18, orbitDist: 108 }
]

const SPRITE_W = 480
const SPRITE_H = 240
let carrierSpriteNormal: HTMLCanvasElement | null = null
let carrierSpriteHolo: HTMLCanvasElement | null = null

/** 一次性预烘焙 2× 超采样高精度深空航母船体（零每帧路径重绘开销，细节拉满） */
function getCarrierHullSprite(isHolo: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  if (isHolo && carrierSpriteHolo) return carrierSpriteHolo
  if (!isHolo && carrierSpriteNormal) return carrierSpriteNormal

  const c = document.createElement('canvas')
  c.width = SPRITE_W
  c.height = SPRITE_H
  const ctx = c.getContext('2d')
  if (!ctx) return null

  ctx.save()
  ctx.translate(SPRITE_W * 0.5, SPRITE_H * 0.5)
  ctx.scale(2.0, 2.0) // 在 240×120 逻辑坐标系中以 2× 锐度精密绘制（舰长 ~164px、舰宽 ~74px）

  // 1. 底部装甲阴影与引擎舱结构投影
  ctx.save()
  ctx.shadowColor = isHolo ? 'rgba(56, 189, 248, 0.45)' : 'rgba(0, 8, 24, 0.85)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 3
  ctx.fillStyle = isHolo ? 'rgba(8, 36, 72, 0.35)' : '#09111f'
  ctx.beginPath()
  // 双体分叉破冰舰首 + 宽阔斜角舷台 + 引擎护甲尾翼
  ctx.moveTo(82, -9)
  ctx.lineTo(82, -2)
  ctx.lineTo(66, -1)
  ctx.lineTo(66, 2)
  ctx.lineTo(82, 3)
  ctx.lineTo(82, 10)
  ctx.lineTo(60, 17)
  ctx.lineTo(44, 24)
  ctx.lineTo(14, 27)
  ctx.lineTo(-28, 30)
  ctx.lineTo(-56, 28)
  ctx.lineTo(-74, 22)
  ctx.lineTo(-78, 14)
  ctx.lineTo(-78, -14)
  ctx.lineTo(-72, -24)
  ctx.lineTo(-42, -33)
  ctx.lineTo(-4, -36)
  ctx.lineTo(30, -28)
  ctx.lineTo(54, -20)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // 2. 侧舷外挂装甲舷台、三座舷侧飞机升降机 & 机库暖光凹槽
  const sponsonGrad = ctx.createLinearGradient(0, -36, 0, 32)
  if (isHolo) {
    sponsonGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)')
    sponsonGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.12)')
    sponsonGrad.addColorStop(1, 'rgba(56, 189, 248, 0.24)')
  } else {
    sponsonGrad.addColorStop(0, '#2a3c58')
    sponsonGrad.addColorStop(0.3, '#17253b')
    sponsonGrad.addColorStop(0.7, '#111d31')
    sponsonGrad.addColorStop(1, '#22334d')
  }
  ctx.fillStyle = sponsonGrad
  ctx.strokeStyle = isHolo ? '#7dd3fc' : 'rgba(148, 197, 255, 0.48)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(81, -8.5)
  ctx.lineTo(81, -2.2)
  ctx.lineTo(65, -1.5)
  ctx.lineTo(65, 2.2)
  ctx.lineTo(81, 3.2)
  ctx.lineTo(81, 9.5)
  ctx.lineTo(58, 16.5)
  ctx.lineTo(42, 23)
  ctx.lineTo(12, 26)
  ctx.lineTo(-28, 29)
  ctx.lineTo(-55, 27)
  ctx.lineTo(-73, 21)
  ctx.lineTo(-77, 13.5)
  ctx.lineTo(-77, -13.5)
  ctx.lineTo(-71, -23)
  ctx.lineTo(-41, -32)
  ctx.lineTo(-4, -35)
  ctx.lineTo(29, -27)
  ctx.lineTo(52, -19.5)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // 舷侧发光凹陷机库窗（右舷 + 左舷暖琥珀色内部舱灯，赋予“有内容”的内部立体感）
  const drawHangarBay = (x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = '#070d18'
    ctx.fillRect(x, y, w, h)
    const hg = ctx.createLinearGradient(x, y, x, y + h)
    hg.addColorStop(0, isHolo ? 'rgba(56,189,248,0.65)' : 'rgba(251, 191, 36, 0.72)')
    hg.addColorStop(1, isHolo ? 'rgba(14,165,233,0.18)' : 'rgba(245, 158, 11, 0.16)')
    ctx.fillStyle = hg
    ctx.fillRect(x + 1, y + 0.8, w - 2, h - 1.6)
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)'
    ctx.lineWidth = 0.7
    for (let px = x + 4; px < x + w - 2; px += 4.5) {
      ctx.beginPath()
      ctx.moveTo(px, y)
      ctx.lineTo(px, y + h)
      ctx.stroke()
    }
  }
  drawHangarBay(24, 17, 18, 4.2)
  drawHangarBay(-46, 22, 20, 4.2)
  drawHangarBay(-54, -26, 17, 3.8)

  // 三座舷侧舰载机升降平台（带黄黑警示边框）
  const drawElevator = (x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = isHolo ? 'rgba(56,189,248,0.2)' : '#1d2d46'
    ctx.strokeStyle = isHolo ? '#7dd3fc' : 'rgba(251, 191, 36, 0.65)'
    ctx.lineWidth = 0.7
    ctx.fillRect(x, y, w, h)
    ctx.strokeRect(x, y, w, h)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + w, y + h)
    ctx.moveTo(x + w, y)
    ctx.lineTo(x, y + h)
    ctx.stroke()
  }
  drawElevator(43, 14, 11, 8)
  drawElevator(-18, 19, 13, 8.5)
  drawElevator(-62, -22, 11, 8)

  // 3. 上层超宽主飞行甲板 + 斜角降落甲板（钛合金金属拉丝反光 + 装甲拼缝）
  const deckGrad = ctx.createLinearGradient(-72, -30, 74, 24)
  if (isHolo) {
    deckGrad.addColorStop(0, 'rgba(30, 64, 120, 0.35)')
    deckGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.22)')
    deckGrad.addColorStop(1, 'rgba(14, 165, 233, 0.32)')
  } else {
    deckGrad.addColorStop(0, '#1c2940')
    deckGrad.addColorStop(0.28, '#2b3e5c')
    deckGrad.addColorStop(0.55, '#344a6b')
    deckGrad.addColorStop(0.78, '#243652')
    deckGrad.addColorStop(1, '#19273d')
  }
  ctx.fillStyle = deckGrad
  ctx.beginPath()
  ctx.moveTo(76, -7.2)
  ctx.lineTo(76, -2.5)
  ctx.lineTo(62, -2)
  ctx.lineTo(62, 2.5)
  ctx.lineTo(76, 3.2)
  ctx.lineTo(76, 8.5)
  ctx.lineTo(52, 14.5)
  ctx.lineTo(14, 18)
  ctx.lineTo(-66, 19.5)
  ctx.lineTo(-71, 13)
  ctx.lineTo(-71, -13)
  ctx.lineTo(-64, -20)
  ctx.lineTo(-34, -29.5)
  ctx.lineTo(-2, -31.5)
  ctx.lineTo(31, -22)
  ctx.lineTo(52, -14.5)
  ctx.closePath()
  ctx.fill()

  // 甲板精密装甲分段接缝与高光倒角
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = isHolo ? 'rgba(125,211,252,0.22)' : 'rgba(10, 18, 34, 0.42)'
  ctx.lineWidth = 0.65
  for (let gx = -66; gx <= 70; gx += 12) {
    ctx.beginPath()
    ctx.moveTo(gx, -35)
    ctx.lineTo(gx, 25)
    ctx.stroke()
  }
  for (let gy = -24; gy <= 18; gy += 9) {
    ctx.beginPath()
    ctx.moveTo(-74, gy)
    ctx.lineTo(78, gy)
    ctx.stroke()
  }
  // 甲板金属镜面斜向高光带
  const sheen = ctx.createLinearGradient(-20, -30, 45, 22)
  sheen.addColorStop(0, 'rgba(255,255,255,0)')
  sheen.addColorStop(0.5, 'rgba(200, 232, 255, 0.10)')
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(-75, -35, 160, 60)
  ctx.restore()

  // 甲板外缘高光护边
  ctx.strokeStyle = isHolo ? '#bae6fd' : 'rgba(186, 230, 253, 0.42)'
  ctx.lineWidth = 0.85
  ctx.stroke()

  // 4. 舰首聚变反应堆散热能量槽（双体分叉中央的深空蓝光脊柱）
  const coreG = ctx.createLinearGradient(44, 0, 74, 0)
  coreG.addColorStop(0, '#0284c7')
  coreG.addColorStop(0.6, '#38bdf8')
  coreG.addColorStop(1, '#e0f2fe')
  ctx.fillStyle = coreG
  ctx.fillRect(48, -1.6, 17, 3.2)
  ctx.strokeStyle = '#0c192f'
  ctx.lineWidth = 0.6
  for (let rx = 50; rx <= 63; rx += 3.2) {
    ctx.beginPath()
    ctx.moveTo(rx, -1.8)
    ctx.lineTo(rx, 1.8)
    ctx.stroke()
  }

  // 5. 主轴双电磁弹射跑道沟槽（Catapult 1 & 2）
  const drawCatapultTrack = (x0: number, y0: number, x1: number, y1: number): void => {
    ctx.strokeStyle = '#091324'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()

    // 两侧电磁线圈节段
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)'
    ctx.lineWidth = 0.5
    ctx.setLineDash([2.5, 3.5])
    ctx.beginPath()
    ctx.moveTo(x0, y0 - 1.8)
    ctx.lineTo(x1, y1 - 1.8)
    ctx.moveTo(x0, y0 + 1.8)
    ctx.lineTo(x1, y1 + 1.8)
    ctx.stroke()
    ctx.setLineDash([])
  }
  drawCatapultTrack(-4, 5.5, 72, 5.5)
  drawCatapultTrack(-2, -5.5, 72, -5.5)

  // 6. 左舷 -13° 斜角着舰跑道（完整跑道红白警示边线、着陆白箭、4 道金属拦阻索）
  ctx.save()
  ctx.rotate(-0.21)
  // 深色降落区摩擦甲板
  ctx.fillStyle = isHolo ? 'rgba(14,165,233,0.14)' : 'rgba(13, 21, 36, 0.56)'
  ctx.fillRect(-66, -21, 96, 16)

  // 跑道两侧安全边线（白+红/琥珀交替）
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)'
  ctx.lineWidth = 0.85
  ctx.beginPath()
  ctx.moveTo(-65, -20.5)
  ctx.lineTo(28, -20.5)
  ctx.moveTo(-65, -5.5)
  ctx.lineTo(28, -5.5)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)'
  ctx.lineWidth = 0.65
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(-62, -13)
  ctx.lineTo(24, -13)
  ctx.stroke()
  ctx.setLineDash([])

  // 跑道入口着陆区斑马线 + 4 道金属拦阻索
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)'
  for (let sy = -18.5; sy <= -8; sy += 3.2) {
    ctx.fillRect(-63, sy, 5.5, 1.4)
  }
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)'
  ctx.lineWidth = 0.8
  for (const ax of [-48, -42, -36, -30]) {
    ctx.beginPath()
    ctx.moveTo(ax, -19.5)
    ctx.lineTo(ax, -6.5)
    ctx.stroke()
  }
  ctx.restore()

  // 甲板停机区微缩待命舰载机剪影（3 架整齐停泊于舰尾待命位，细节感拉满！）
  const drawParkedJet = (px: number, py: number, ang: number): void => {
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(ang)
    ctx.fillStyle = '#94a3b8'
    ctx.beginPath()
    ctx.moveTo(4.2, 0)
    ctx.lineTo(-2.8, -3.1)
    ctx.lineTo(-1.8, 0)
    ctx.lineTo(-2.8, 3.1)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(0.6, -0.5, 1.8, 1)
    ctx.restore()
  }
  drawParkedJet(-44, 13.5, -0.45)
  drawParkedJet(-53, 13.8, -0.45)
  drawParkedJet(-61, 13.5, -0.45)

  // 甲板醒目舷号 "01" & "CVN-01" 涂装
  ctx.save()
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)'
  ctx.font = 'bold 9.5px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('01', 42, 0.8)
  ctx.fillStyle = 'rgba(148, 197, 255, 0.65)'
  ctx.font = 'bold 4.8px monospace'
  ctx.fillText('CVN-01', 21, 14.5)
  ctx.restore()

  // 7. 右舷三层阶梯式科幻舰岛指挥塔（带甲板投影 + 全景蓝光舰桥窗 + 飞控瞭望舱 + 卫星球罩）
  ctx.save()
  // 舰岛投影
  ctx.fillStyle = 'rgba(2, 6, 18, 0.55)'
  ctx.fillRect(-14, 11.5, 31, 11.5)
  // 底层基座
  ctx.fillStyle = isHolo ? 'rgba(14,165,233,0.28)' : '#16243a'
  ctx.strokeStyle = isHolo ? '#7dd3fc' : 'rgba(148, 197, 255, 0.72)'
  ctx.lineWidth = 0.8
  ctx.fillRect(-16, 8.5, 29, 10.5)
  ctx.strokeRect(-16, 8.5, 29, 10.5)
  // 中层指挥舱
  ctx.fillStyle = isHolo ? 'rgba(56,189,248,0.25)' : '#223654'
  ctx.fillRect(-11, 9.8, 20, 7.6)
  ctx.strokeRect(-11, 9.8, 20, 7.6)
  // 全景蓝光舰桥玻璃窗（前向 + 面向甲板侧 Pri-Fly 飞控窗）
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(4.5, 10.6, 3.6, 5.8)
  ctx.fillStyle = '#bae6fd'
  ctx.fillRect(-6, 10.2, 10, 1.6)
  // 顶层双相控阵通讯球罩与主桅
  ctx.fillStyle = '#e2e8f0'
  ctx.beginPath()
  ctx.arc(-5, 13.6, 2.2, 0, Math.PI * 2)
  ctx.arc(1.5, 13.6, 1.7, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // 8. 四角双联装近防激光炮塔（CIWS Point-Defense Turrets）
  const drawTurret = (tx: number, ty: number): void => {
    ctx.fillStyle = '#334155'
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 0.55
    ctx.beginPath()
    ctx.arc(tx, ty, 2.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = '#cbd5e1'
    ctx.beginPath()
    ctx.moveTo(tx, ty - 0.7)
    ctx.lineTo(tx + 3.6, ty - 0.7)
    ctx.moveTo(tx, ty + 0.7)
    ctx.lineTo(tx + 3.6, ty + 0.7)
    ctx.stroke()
  }
  drawTurret(56, -15)
  drawTurret(54, 15.5)
  drawTurret(-67, -18)
  drawTurret(-67, 19)

  // 9. 船尾四联重型离子聚变主引擎喷口护罩 + 蓝色等离子燃烧室内辉
  for (const ey of [-12, -4.5, 4.5, 12]) {
    const h = Math.abs(ey) < 6 ? 6.2 : 5.2
    ctx.fillStyle = '#0f172a'
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 0.8
    ctx.fillRect(-79, ey - h * 0.5, 8.5, h)
    ctx.strokeRect(-79, ey - h * 0.5, 8.5, h)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(-79.5, ey - h * 0.32, 2.2, h * 0.64)
  }

  ctx.restore()

  if (isHolo) carrierSpriteHolo = c
  else carrierSpriteNormal = c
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

  private boostTimer = 0
  private catapultPulse = 0
  private scanPulse = 0
  private engineTrail: Array<{ x: number; y: number; boost: number }> = []
  private fighters: FighterUnit[] = FIGHTER_SPECS.map((s) => ({
    ...s,
    launchProgress: 1,
    x: 420,
    y: 260,
    heading: -0.22,
    trail: []
  }))

  private lastScreenRect = { x: 420, y: 260, r: 72 }

  hasWaypoint(): boolean {
    return Boolean(this.waypoint)
  }

  getControlMode(): CarrierControlMode {
    return this.controlMode
  }

  isFollowMouse(): boolean {
    return this.controlMode === 'follow-mouse'
  }

  setFollowMouse(enabled: boolean): void {
    if (enabled) {
      this.controlMode = 'follow-mouse'
      this.waypoint = null
      this.boostTimer = Math.max(this.boostTimer, 0.55)
    } else {
      this.controlMode = this.waypoint ? 'waypoint' : 'patrol'
    }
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

  getTelemetry(): { speedKms: number; headingDeg: number; mode: CarrierControlMode } {
    const deg = ((Math.round((this.heading * 180) / Math.PI) % 360) + 360) % 360
    return {
      speedKms: Math.round(this.speedPx * 48 + this.boostTimer * 180),
      headingDeg: deg,
      mode: this.controlMode
    }
  }

  /** 左键或右键星海任意处设目标航点，母舰立即转向点火加力飞赴该点（可带战术扫描波） */
  setWaypoint(x: number, y: number, isScan = false): void {
    this.waypoint = { x, y, createdAt: performance.now(), isScan }
    if (this.controlMode !== 'follow-mouse') {
      this.controlMode = 'waypoint'
    }
    this.boostTimer = 1.0
    if (isScan) this.scanPulse = 1.0
  }

  /** 跟随鼠标态下左键触发瞬时加力冲刺脉冲 */
  triggerAfterburner(): void {
    this.boostTimer = 1.0
  }

  /** 触发全甲板双电磁弹射器齐飞特效（6 架 AI 舰载机依次沿跑道呼啸升空！） */
  triggerCatapultLaunch(): void {
    this.catapultPulse = 1.0
    this.boostTimer = 0.9
    this.fighters.forEach((f, idx) => {
      f.launchProgress = -idx * 0.2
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
    const moveScale = speedMul === 0 ? (this.controlMode === 'patrol' ? 0 : 0.72) : Math.max(0.55, Math.min(3.2, speedMul * 0.68))

    if (!this.initialized) {
      this.x = usableW * 0.24
      this.y = H * 0.28
      this.initialized = true
      this.fighters.forEach((f) => {
        f.x = this.x
        f.y = this.y
      })
    }

    // 决定导航目标点：鼠标实时跟随 > 点击航点 > 优雅深空 8 字巡弋
    let targetX = usableW * (0.5 + 0.30 * Math.cos(timeSec * 0.14 + 1.0))
    let targetY = H * (0.43 + 0.20 * Math.sin(timeSec * 0.22 + 0.45))
    let stopNearDist = 0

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
        ? 0.13
        : this.waypoint
          ? 0.105
          : 0.036
    if (dist > (stopNearDist || 6) * 0.65) {
      this.heading += angleDiff * turnRate
    }
    // 逼真转向侧倾姿态（Banking Roll）
    const targetBank = Math.max(-1, Math.min(1, angleDiff * 2.2))
    this.bankAngle += (targetBank - this.bankAngle) * 0.16

    let cruiseSpeed = 1.25 * moveScale
    if (this.controlMode === 'follow-mouse') {
      cruiseSpeed = dist <= stopNearDist ? Math.max(0.18, (dist / stopNearDist) * 0.9) : Math.min(8.6, 1.8 + (dist - stopNearDist) * 0.032)
    } else if (this.waypoint) {
      cruiseSpeed = Math.min(7.8, 2.2 + dist * 0.022) * Math.max(0.85, moveScale)
    } else {
      cruiseSpeed = (1.15 + this.boostTimer * 2.4) * moveScale
    }

    this.speedPx = cruiseSpeed
    this.vx = Math.cos(this.heading) * cruiseSpeed
    this.vy = Math.sin(this.heading) * cruiseSpeed

    if (speedMul > 0 || this.controlMode !== 'patrol') {
      this.x = Math.max(54, Math.min(usableW - 54, this.x + this.vx))
      this.y = Math.max(68, Math.min(H - 116, this.y + this.vy))
    }

    this.boostTimer = Math.max(0, this.boostTimer - 0.015)
    this.catapultPulse = Math.max(0, this.catapultPulse - 0.011)
    this.scanPulse = Math.max(0, this.scanPulse - 0.018)

    const scale = scaleS > 4.6 ? 0.88 : 1.06

    // 离子推进双股流光尾迹
    const tailX = this.x - Math.cos(this.heading) * (76 * scale)
    const tailY = this.y - Math.sin(this.heading) * (76 * scale)
    this.engineTrail.push({ x: tailX, y: tailY, boost: this.boostTimer + (cruiseSpeed > 3.5 ? 0.5 : 0) })
    if (this.engineTrail.length > 34) this.engineTrail.shift()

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
      ctx.fillText('🎯 鼠标引导中', mx, my - r - 6)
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
      ctx.fillText(wp.isScan ? '◎ 战术侦察航点' : '◎ 目标航点', wp.x, wp.y - pulse - 6)
      ctx.restore()
    }

    // 右键远程雷达扫描扩散波
    if (this.scanPulse > 0.02) {
      ctx.save()
      const sr = (1 - this.scanPulse) * 260
      ctx.strokeStyle = `rgba(251, 191, 36, ${(this.scanPulse * 0.55).toFixed(2)})`
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(this.x, this.y, 40 + sr, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // 2. 绘制多层渐隐离子尾迹流光
    if (this.engineTrail.length > 2) {
      ctx.save()
      for (let i = 1; i < this.engineTrail.length; i++) {
        const pt0 = this.engineTrail[i - 1]
        const pt1 = this.engineTrail[i]
        const ratio = i / this.engineTrail.length
        const a = ratio * (0.32 + Math.min(0.45, pt1.boost * 0.35))
        ctx.strokeStyle = isHolo
          ? `rgba(125, 211, 252, ${a.toFixed(2)})`
          : `rgba(56, 189, 248, ${a.toFixed(2)})`
        ctx.lineWidth = 1.5 + ratio * 5.2
        ctx.beginPath()
        ctx.moveTo(pt0.x, pt0.y)
        ctx.lineTo(pt1.x, pt1.y)
        ctx.stroke()
      }
      ctx.restore()
    }

    // 3. 绘制「星桥号」CVN-01 超精细母舰本体 + 实时动态特效层
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(this.heading)
    const bankSquash = 1 - Math.abs(this.bankAngle) * 0.14
    ctx.scale(scale, scale * bankSquash)

    // 选中 / 悬停 / 弹射能量护盾瞄准环
    if (selected || this.hovered || this.catapultPulse > 0.05) {
      const col = selected
        ? 'rgba(251, 191, 36, 0.85)'
        : this.hovered
          ? 'rgba(56, 189, 248, 0.78)'
          : `rgba(56, 189, 248, ${(this.catapultPulse * 0.75).toFixed(2)})`
      ctx.strokeStyle = col
      ctx.lineWidth = 1.5
      ctx.setLineDash([7, 4])
      ctx.beginPath()
      ctx.ellipse(0, 0, 96, 46, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // 舰首等离子破空能量偏导弧
    const bowAlpha = 0.22 + this.boostTimer * 0.52 + (cruiseSpeed > 3.2 ? 0.25 : 0)
    ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.92, bowAlpha).toFixed(2)})`
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.arc(62, 0, 27, -0.78, 0.78)
    ctx.stroke()

    // 四联离子聚变引擎动态尾焰 + 马赫冲击钻光环（随速度实时拉长！）
    const thrustBoost = Math.min(1.6, cruiseSpeed * 0.16 + this.boostTimer * 0.95)
    const flameBase = 20 + Math.sin(now * 0.032) * 4.5 + thrustBoost * 24
    for (const ey of [-12, -4.5, 4.5, 12]) {
      const isInner = Math.abs(ey) < 6
      const fLen = isInner ? flameBase * 1.24 : flameBase * 0.92
      const halfW = isInner ? 3.2 : 2.5

      const fg = ctx.createLinearGradient(-78, ey, -78 - fLen, ey)
      fg.addColorStop(0, '#ffffff')
      fg.addColorStop(0.24, '#7dd3fc')
      fg.addColorStop(0.62, 'rgba(56, 189, 248, 0.62)')
      fg.addColorStop(0.88, 'rgba(99, 102, 241, 0.22)')
      fg.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = fg
      ctx.beginPath()
      ctx.moveTo(-78, ey - halfW)
      ctx.lineTo(-78 - fLen, ey)
      ctx.lineTo(-78, ey + halfW)
      ctx.closePath()
      ctx.fill()

      // 内芯炽白核心与马赫钻石节点
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.beginPath()
      ctx.ellipse(-78 - fLen * 0.22, ey, fLen * 0.18, halfW * 0.42, 0, 0, Math.PI * 2)
      ctx.fill()
      if (fLen > 30) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.65)'
        ctx.beginPath()
        ctx.ellipse(-78 - fLen * 0.52, ey, 3.2, halfW * 0.36, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 贴上 480×240 2× 超采样精密母舰装甲本体
    const sprite = getCarrierHullSprite(isHolo)
    if (sprite) {
      ctx.drawImage(sprite, -SPRITE_W * 0.25, -SPRITE_H * 0.25, SPRITE_W * 0.5, SPRITE_H * 0.5)
    }

    // 实时动态双电磁弹射能量光波（沿两条主跑道疾驰发射）
    const catSpd = 0.075 + this.catapultPulse * 0.16
    const p1 = ((now * catSpd) % 76) - 4
    const p2 = ((now * catSpd + 38) % 76) - 4
    ctx.strokeStyle = this.catapultPulse > 0.05 ? '#fde047' : '#38bdf8'
    ctx.lineWidth = 2.0
    ctx.beginPath()
    ctx.moveTo(p1, 5.5)
    ctx.lineTo(Math.min(73, p1 + 14), 5.5)
    ctx.moveTo(p2, -5.5)
    ctx.lineTo(Math.min(73, p2 + 14), -5.5)
    ctx.stroke()

    // 斜角降落跑道动态序列引导频闪灯（3 颗滚动蓝绿引导点）
    ctx.save()
    ctx.rotate(-0.21)
    const strobeIdx = Math.floor(now / 140) % 6
    for (let k = 0; k < 6; k++) {
      const lx = -58 + k * 14
      const lit = k === strobeIdx
      ctx.fillStyle = lit ? '#34d399' : 'rgba(56, 189, 248, 0.35)'
      ctx.beginPath()
      ctx.arc(lx, -13, lit ? 1.5 : 0.85, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // 舰岛顶部实时旋转相控阵雷达扫描扇
    ctx.save()
    ctx.translate(-5, 13.6)
    ctx.rotate(now * 0.0045)
    const radG = ctx.createRadialGradient(0, 0, 1, 0, 0, 22)
    radG.addColorStop(0, 'rgba(56, 189, 248, 0.45)')
    radG.addColorStop(1, 'rgba(56, 189, 248, 0)')
    ctx.fillStyle = radG
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 22, -0.32, 0.32)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // 航空红（左舷）/ 绿（右舷）/ 白（桅顶）防撞频闪灯
    const blink = Math.sin(now * 0.0085) > 0.15
    if (blink) {
      ctx.fillStyle = '#f87171'
      ctx.beginPath()
      ctx.arc(-4, -33.5, 1.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#34d399'
      ctx.beginPath()
      ctx.arc(14, 24.5, 1.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(1.5, 13.6, 1.4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // 母舰顶部实时遥测战术铭牌（深色半透明胶囊底板，飞越地球亮面云层也 100% 锐利可读！）
    if (showLabels || this.hovered || selected) {
      const tel = this.getTelemetry()
      const modeTag =
        this.controlMode === 'follow-mouse'
          ? ' · 跟随鼠标'
          : this.controlMode === 'waypoint'
            ? ' · 飞赴航点'
            : ''
      const labelText = `🛸 星桥号 CVN-01 (${onlineSlots.size}/6 护航 · ${tel.speedKms} km/s${modeTag})`
      ctx.save()
      ctx.font = 'bold 11px "Microsoft YaHei"'
      const tw = ctx.measureText(labelText).width
      const pillW = tw + 16
      const pillH = 20
      const px0 = this.x - pillW * 0.5
      const py0 = this.y - 52 * scale - pillH * 0.5
      ctx.fillStyle = 'rgba(4, 12, 28, 0.78)'
      ctx.strokeStyle = selected ? 'rgba(251, 191, 36, 0.75)' : 'rgba(56, 189, 248, 0.45)'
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

    // 4. 绘制 6 架 AI 护航截击舰载机编队（支持从双弹射跑道依次疾驰升空与独立呼号标注）
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i]
      const isOnline = onlineSlots.size === 0 ? i < 4 : onlineSlots.has(f.slotId)
      if (!isOnline && this.catapultPulse <= 0.01) continue

      f.launchProgress = Math.min(1, f.launchProgress + 0.024)
      const p = Math.max(0, f.launchProgress)
      const ease = 1 - Math.pow(1 - p, 3)

      let targetFx = this.x
      let targetFy = this.y
      if (p < 0.25) {
        // 刚离开电磁弹射跑道：沿舰首正前方冲出！
        const runwaySide = i % 2 === 0 ? 5.5 : -5.5
        const fwd = (18 + (p / 0.25) * 68) * scale
        targetFx = this.x + Math.cos(this.heading) * fwd - Math.sin(this.heading) * runwaySide * scale
        targetFy = this.y + Math.sin(this.heading) * fwd + Math.cos(this.heading) * runwaySide * scale
      } else {
        const formAngle = this.heading + f.offsetAngle + Math.sin(timeSec * 1.35 + i) * 0.11
        const distF = (24 + f.orbitDist * ease) * scale
        targetFx = this.x + Math.cos(formAngle) * distF
        targetFy = this.y + Math.sin(formAngle) * distF * 0.76
      }

      const fdx = targetFx - f.x
      const fdy = targetFy - f.y
      f.x += fdx * 0.16
      f.y += fdy * 0.16
      if (Math.hypot(fdx, fdy) > 0.6) {
        f.heading = Math.atan2(fdy, fdx)
      } else {
        f.heading = this.heading
      }

      f.trail.push({ x: f.x, y: f.y })
      if (f.trail.length > 12) f.trail.shift()

      // 舰载机渐隐引擎离子拖尾
      if (f.trail.length > 1) {
        ctx.strokeStyle = isOnline ? 'rgba(52, 211, 153, 0.38)' : 'rgba(251, 191, 36, 0.42)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        for (let k = 0; k < f.trail.length; k++) {
          if (k === 0) ctx.moveTo(f.trail[k].x, f.trail[k].y)
          else ctx.lineTo(f.trail[k].x, f.trail[k].y)
        }
        ctx.stroke()
      }

      // 精密前掠翼科幻截击机本体
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.heading)
      ctx.fillStyle = isOnline ? '#e2f1ff' : '#fde68a'
      ctx.strokeStyle = isOnline ? '#38bdf8' : '#f59e0b'
      ctx.lineWidth = 0.6
      ctx.beginPath()
      ctx.moveTo(8.5, 0)
      ctx.lineTo(1.5, -2.2)
      ctx.lineTo(-4.8, -6.2)
      ctx.lineTo(-6.2, -5.2)
      ctx.lineTo(-3.2, -1.6)
      ctx.lineTo(-5.8, 0)
      ctx.lineTo(-3.2, 1.6)
      ctx.lineTo(-6.2, 5.2)
      ctx.lineTo(-4.8, 6.2)
      ctx.lineTo(1.5, 2.2)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      // 座舱盖蓝光 + 双发尾焰
      ctx.fillStyle = '#0ea5e9'
      ctx.fillRect(1.2, -0.8, 3.2, 1.6)
      ctx.fillStyle = isOnline ? '#34d399' : '#fbbf24'
      ctx.beginPath()
      ctx.arc(-6.0, -1.1, 1.1, 0, Math.PI * 2)
      ctx.arc(-6.0, 1.1, 1.1, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      // 仅在舰载机展开至稳定护航位后显示独立呼号（避免弹射瞬间在甲板上方堆叠重叠）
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

    this.lastScreenRect = { x: this.x, y: this.y, r: Math.round(68 * scale) }
    return this.lastScreenRect
  }
}
