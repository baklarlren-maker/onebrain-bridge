// 星桥 v4.5「星桥号」深空航空母舰（CVN-01）+ 6 架 AI 护航舰载机编队 + 战术航点导航引擎
// 纯 Canvas 2D 多部件精密建模，支持右键航点飞航、电磁弹射起飞特效与点击选中战备卡！

export interface CarrierWaypoint {
  x: number
  y: number
  createdAt: number
}

interface FighterUnit {
  slotId: string
  label: string
  offsetAngle: number
  orbitDist: number
  launchProgress: number // 0 = 停泊甲板, 1 = 护航巡航
  trail: Array<{ x: number; y: number }>
}

const FIGHTER_SPECS = [
  { slotId: 'command', label: '反重力旗舰', offsetAngle: -0.55, orbitDist: 56 },
  { slotId: 'doubao', label: '豆包号', offsetAngle: 0.55, orbitDist: 56 },
  { slotId: 'gemini', label: 'Gemini号', offsetAngle: -1.35, orbitDist: 70 },
  { slotId: 'obsidian', label: 'Obsidian号', offsetAngle: 1.35, orbitDist: 70 },
  { slotId: 'githubDesktop', label: 'GitHub号', offsetAngle: -2.25, orbitDist: 82 },
  { slotId: 'feishuMinutes', label: '妙记号', offsetAngle: 2.25, orbitDist: 82 }
]

export class StarBridgeCarrierFleet {
  private x = 360
  private y = 260
  private vx = 0.8
  private vy = -0.25
  private heading = -0.28
  private initialized = false

  private waypoint: CarrierWaypoint | null = null
  private boostTimer = 0
  private catapultPulse = 0
  private engineTrail: Array<{ x: number; y: number }> = []
  private fighters: FighterUnit[] = FIGHTER_SPECS.map((s) => ({
    ...s,
    launchProgress: 1,
    trail: []
  }))

  private lastScreenRect = { x: 360, y: 260, r: 46 }

  hasWaypoint(): boolean {
    return Boolean(this.waypoint)
  }

  getPosition(): { x: number; y: number } {
    return { x: this.x, y: this.y }
  }

  /** 右键星海任意处设战术航点，母舰转向点火加力飞赴目标 */
  setWaypoint(x: number, y: number): void {
    this.waypoint = { x, y, createdAt: performance.now() }
    this.boostTimer = 1.0
  }

  /** 触发全甲板电磁弹射齐飞特效（6 架 AI 舰载机依次从斜角跑道呼啸升空！） */
  triggerCatapultLaunch(): void {
    this.catapultPulse = 1.0
    this.boostTimer = 0.85
    this.fighters.forEach((f, idx) => {
      f.launchProgress = -idx * 0.22 // 依次错峰弹射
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
    const dt = Math.max(0.25, Math.min(3.5, speedMul === 0 ? 0.15 : speedMul * 0.55))

    if (!this.initialized) {
      this.x = usableW * 0.26
      this.y = H * 0.30
      this.initialized = true
    }

    // 自动巡航轨迹（无手动航点时围绕当前星域呈优雅 8 字形深空巡弋）
    let targetX = usableW * (0.5 + 0.31 * Math.cos(timeSec * 0.16 + 1.1))
    let targetY = H * (0.44 + 0.21 * Math.sin(timeSec * 0.24 + 0.5))

    if (this.waypoint) {
      targetX = Math.max(48, Math.min(usableW - 48, this.waypoint.x))
      targetY = Math.max(68, Math.min(H - 120, this.waypoint.y))
      const dist = Math.hypot(targetX - this.x, targetY - this.y)
      if (dist < 28) {
        this.waypoint = null
      }
    }

    const dx = targetX - this.x
    const dy = targetY - this.y
    const dist = Math.hypot(dx, dy)
    const desiredHeading = Math.atan2(dy, dx)
    let angleDiff = desiredHeading - this.heading
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2
    this.heading += angleDiff * (this.waypoint ? 0.08 : 0.035)

    const cruiseSpeed = this.waypoint
      ? Math.min(6.4, 2.2 + dist * 0.014) * dt
      : (1.05 + this.boostTimer * 2.2) * dt

    this.vx = Math.cos(this.heading) * cruiseSpeed
    this.vy = Math.sin(this.heading) * cruiseSpeed
    if (speedMul > 0 || this.waypoint) {
      this.x = Math.max(36, Math.min(usableW - 36, this.x + this.vx))
      this.y = Math.max(58, Math.min(H - 108, this.y + this.vy))
    }

    this.boostTimer = Math.max(0, this.boostTimer - 0.015)
    this.catapultPulse = Math.max(0, this.catapultPulse - 0.012)

    // 离子主引擎微光尾迹
    const tailX = this.x - Math.cos(this.heading) * 38
    const tailY = this.y - Math.sin(this.heading) * 38
    this.engineTrail.push({ x: tailX, y: tailY })
    if (this.engineTrail.length > 26) this.engineTrail.shift()

    // 1. 绘制右键战术航点标靶与航路虚线
    if (this.waypoint) {
      ctx.save()
      const wp = this.waypoint
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)'
      ctx.lineWidth = 1.1
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.moveTo(this.x, this.y)
      ctx.lineTo(wp.x, wp.y)
      ctx.stroke()
      ctx.setLineDash([])

      const pulse = 10 + Math.sin(now * 0.008) * 3
      ctx.strokeStyle = '#fbbf24'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(wp.x, wp.y, pulse, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(wp.x - 16, wp.y)
      ctx.lineTo(wp.x + 16, wp.y)
      ctx.moveTo(wp.x, wp.y - 16)
      ctx.lineTo(wp.x, wp.y + 16)
      ctx.stroke()
      ctx.fillStyle = '#fde68a'
      ctx.font = 'bold 10px "Microsoft YaHei"'
      ctx.textAlign = 'center'
      ctx.fillText('◎ 舰队航点', wp.x, wp.y - pulse - 6)
      ctx.restore()
    }

    // 2. 绘制离子推进尾迹流光
    if (this.engineTrail.length > 2) {
      ctx.save()
      for (let i = 1; i < this.engineTrail.length; i++) {
        const a = (i / this.engineTrail.length) * (0.38 + this.boostTimer * 0.35)
        ctx.strokeStyle = isHolo
          ? `rgba(125, 211, 252, ${a.toFixed(2)})`
          : `rgba(56, 189, 248, ${a.toFixed(2)})`
        ctx.lineWidth = 1.2 + (i / this.engineTrail.length) * 3.2
        ctx.beginPath()
        ctx.moveTo(this.engineTrail[i - 1].x, this.engineTrail[i - 1].y)
        ctx.lineTo(this.engineTrail[i].x, this.engineTrail[i].y)
        ctx.stroke()
      }
      ctx.restore()
    }

    // 3. 精密绘制「星桥号」深空航空母舰本体（CVN-01）
    const scale = scaleS > 4.6 ? 0.96 : 1.18
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(this.heading)
    ctx.scale(scale, scale)

    // 舰首微弱等离子破空护盾弧
    ctx.strokeStyle = this.boostTimer > 0.05
      ? `rgba(125, 211, 252, ${(0.45 + this.boostTimer * 0.45).toFixed(2)})`
      : 'rgba(56, 189, 248, 0.24)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(28, 0, 19, -0.78, 0.78)
    ctx.stroke()

    // 选中态或弹射态能量护盾外环
    if (selected || this.catapultPulse > 0.05) {
      ctx.strokeStyle = selected ? 'rgba(251, 191, 36, 0.72)' : `rgba(56, 189, 248, ${(this.catapultPulse * 0.65).toFixed(2)})`
      ctx.lineWidth = 1.4
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.ellipse(0, 0, 52, 24, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // 船尾三联动态离子脉冲主引擎尾焰
    const flameBase = 14 + Math.sin(now * 0.025) * 4 + this.boostTimer * 16
    for (const ey of [-7, 0, 7]) {
      const fLen = ey === 0 ? flameBase * 1.28 : flameBase * 0.92
      const fg = ctx.createLinearGradient(-34, ey, -34 - fLen, ey)
      fg.addColorStop(0, '#ffffff')
      fg.addColorStop(0.32, '#38bdf8')
      fg.addColorStop(0.75, 'rgba(99, 102, 241, 0.55)')
      fg.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = fg
      ctx.beginPath()
      ctx.moveTo(-33, ey - 2.6)
      ctx.lineTo(-33 - fLen, ey)
      ctx.lineTo(-33, ey + 2.6)
      ctx.closePath()
      ctx.fill()
    }

    // 下层舰体装甲底座
    ctx.fillStyle = isHolo ? 'rgba(14, 165, 233, 0.16)' : '#0f1c34'
    ctx.strokeStyle = isHolo ? '#7dd3fc' : 'rgba(125, 211, 252, 0.68)'
    ctx.lineWidth = 1.15
    ctx.beginPath()
    ctx.moveTo(42, -4)
    ctx.lineTo(42, 4)
    ctx.lineTo(26, 12)
    ctx.lineTo(-28, 15)
    ctx.lineTo(-36, 10)
    ctx.lineTo(-36, -10)
    ctx.lineTo(-22, -16)
    ctx.lineTo(14, -14)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // 斜角航空母舰飞行甲板（双跑道 + 深钛灰金属反光）
    const deckGrad = ctx.createLinearGradient(-32, -14, 38, 12)
    deckGrad.addColorStop(0, isHolo ? 'rgba(56, 189, 248, 0.25)' : '#1e2f4f')
    deckGrad.addColorStop(0.5, isHolo ? 'rgba(14, 165, 233, 0.15)' : '#2d436b')
    deckGrad.addColorStop(1, isHolo ? 'rgba(56, 189, 248, 0.28)' : '#162542')
    ctx.fillStyle = deckGrad
    ctx.beginPath()
    ctx.moveTo(39, -3.5)
    ctx.lineTo(39, 5)
    ctx.lineTo(20, 11)
    ctx.lineTo(-31, 13)
    ctx.lineTo(-33, -7)
    ctx.lineTo(-16, -14.5)
    ctx.lineTo(18, -11)
    ctx.closePath()
    ctx.fill()

    // 主跑道与斜角跑道发光电磁弹射导轨
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.68)'
    ctx.lineWidth = 0.9
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(-26, 2)
    ctx.lineTo(34, 2)
    ctx.moveTo(-26, -6)
    ctx.lineTo(14, -11.5)
    ctx.stroke()
    ctx.setLineDash([])

    // 电磁弹射光脉冲（沿跑道向前疾驰）
    const railPos = ((now * (0.045 + this.catapultPulse * 0.12)) % 56) - 24
    ctx.strokeStyle = this.catapultPulse > 0.05 ? '#fbbf24' : '#38bdf8'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(railPos, 2)
    ctx.lineTo(Math.min(35, railPos + 10), 2)
    ctx.stroke()

    // 甲板黄色安全边线、拦阻索与舷号 "01"
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)'
    ctx.lineWidth = 0.75
    ctx.beginPath()
    ctx.moveTo(-29, 9.5)
    ctx.lineTo(22, 8.5)
    ctx.moveTo(-26, -11.5)
    ctx.lineTo(14, -13.2)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)'
    ctx.lineWidth = 0.8
    for (const ax of [-24, -20, -16]) {
      ctx.beginPath()
      ctx.moveTo(ax, -5)
      ctx.lineTo(ax, 6)
      ctx.stroke()
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.75)'
    ctx.font = 'bold 6.5px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('01', 26, 3.8)

    // 右舷科幻舰岛指挥塔 + 旋转相控阵雷达扫描扇
    ctx.fillStyle = '#0b162c'
    ctx.strokeStyle = '#7dd3fc'
    ctx.lineWidth = 0.9
    ctx.fillRect(-10, 6.5, 16, 6.5)
    ctx.strokeRect(-10, 6.5, 16, 6.5)

    // 舰桥发光主窗
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(-2, 7.5, 6, 2)

    // 雷达微光扫描扇
    const radAng = now * 0.004
    ctx.save()
    ctx.translate(-3, 9.5)
    ctx.rotate(radAng)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 13, -0.35, 0.35)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // 船头护盾弧微光 & 红/绿航行频闪灯
    const blink = Math.sin(now * 0.008) > 0.2
    if (blink) {
      ctx.fillStyle = '#f87171'
      ctx.beginPath()
      ctx.arc(-18, -13.5, 1.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#34d399'
      ctx.beginPath()
      ctx.arc(20, 10.5, 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // 母舰文字徽标
    if (showLabels) {
      ctx.save()
      ctx.fillStyle = selected ? '#fde68a' : '#7dd3fc'
      ctx.font = 'bold 11px "Microsoft YaHei"'
      ctx.textAlign = 'center'
      ctx.fillText(
        `🛸 星桥号深空母舰 CVN-01 (${onlineSlots.size}/6 护航)`,
        this.x,
        this.y - 26 * scale
      )
      ctx.restore()
    }

    // 4. 绘制 6 架 AI 护航舰载机编队（在线护航巡飞 / 弹射升空）
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i]
      const isOnline = onlineSlots.size === 0 ? i < 4 : onlineSlots.has(f.slotId)
      if (!isOnline && this.catapultPulse <= 0.01) continue

      f.launchProgress = Math.min(1, f.launchProgress + 0.025)
      const p = Math.max(0, f.launchProgress)
      const ease = 1 - Math.pow(1 - p, 3)

      const formAngle = this.heading + f.offsetAngle + Math.sin(timeSec * 1.4 + i) * 0.14
      const distF = (14 + f.orbitDist * ease) * scale
      const fx = this.x + Math.cos(formAngle) * distF
      const fy = this.y + Math.sin(formAngle) * distF * 0.72

      f.trail.push({ x: fx, y: fy })
      if (f.trail.length > 9) f.trail.shift()

      // 舰载机微光尾迹
      if (f.trail.length > 1) {
        ctx.strokeStyle = isOnline ? 'rgba(52, 211, 153, 0.35)' : 'rgba(251, 191, 36, 0.35)'
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let k = 0; k < f.trail.length; k++) {
          if (k === 0) ctx.moveTo(f.trail[k].x, f.trail[k].y)
          else ctx.lineTo(f.trail[k].x, f.trail[k].y)
        }
        ctx.stroke()
      }

      // 三角翼科幻舰载机本体
      ctx.save()
      ctx.translate(fx, fy)
      ctx.rotate(this.heading)
      ctx.fillStyle = isOnline ? '#e0f2fe' : '#fde68a'
      ctx.beginPath()
      ctx.moveTo(6.5, 0)
      ctx.lineTo(-4.5, -3.8)
      ctx.lineTo(-2.5, 0)
      ctx.lineTo(-4.5, 3.8)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = isOnline ? '#34d399' : '#fbbf24'
      ctx.beginPath()
      ctx.arc(-4.2, 0, 1.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    this.lastScreenRect = { x: this.x, y: this.y, r: Math.round(44 * scale) }
    return this.lastScreenRect
  }
}
