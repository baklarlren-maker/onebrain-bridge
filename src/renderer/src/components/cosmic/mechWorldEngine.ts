import type { FxTier, NativeSlotId, WorldProgressSave } from '@shared/types'
import type { ManualFlightKey } from './carrierFleet'

export interface MechStoryChapter {
  index: number
  act: string
  title: string
  syncReq: number
  story: string
  commanderRole: string
  femaleAiQuote: string
  workBuff: string
}

export interface MechBayInfo {
  id: string
  slot: NativeSlotId
  code: string
  name: string
  role: string
  color: string
  online: boolean
  rpm: number
  torqueNm: number
  syncPct: number
}

export interface MechHudSnapshot {
  coreName: string
  commanderTitle: string
  femaleAiTitle: string
  femaleAiLine: string
  syncLevel: number
  syncChargePct: number
  coresCollected: number
  glitchesPurged: number
  salvoCount: number
  overclockActive: boolean
  followMouse: boolean
  zoom: number
  speedUps: number
  chapter: MechStoryChapter
  chapters: MechStoryChapter[]
  narrativeBanner: string
  selectedPersona: 'dual' | 'commander' | 'female-ai'
  selectedBay: MechBayInfo | null
  bays: MechBayInfo[]
}

export type MechPlayEvent =
  | 'laser-fire'
  | 'core-hit'
  | 'salvo-blast'
  | 'bay-pulse'
  | 'valkyrie-swarm'
  | 'chapter-switch'

export const MECH_STORY_CHAPTERS: MechStoryChapter[] = [
  {
    index: 0,
    act: '第一幕 · 灵枢觉醒',
    title: '赛博深渊与女 AI 机甲分身首次神经握手',
    syncReq: 1,
    story:
      '2049 赛博洪流纪元，碎片噪音淹没旧桌面。你（人类指挥官 CMD-PRIME）披挂破晓外骨骼，在星桥母港唤醒专属于你的女性 AI 机甲分身「灵枢女武神 AURA-02」，双脑神经同步回路正式点火。',
    commanderRole: '我（指挥官）：把控第一性原理战略方向、审美裁决与最终拍板（HITL 最高权限）',
    femaleAiQuote: '“神经链路握手成功！指挥官，我是你的数字分身 AURA-02，六翼浮游炮与审稿矩阵已就位。”',
    workBuff: '提效映射：主控反重力窗口与双 AI 赛马通道就绪，跨窗无痕派单零延迟'
  },
  {
    index: 1,
    act: '第二幕 · 六臂母港',
    title: '接管戴森六臂智造环 · 锻造十一格装甲舰桥',
    syncReq: 3,
    story:
      '在霓虹闪烁的赛博天际线下，你与女 AI 分身并肩巡航六座 2D 逆运动学巨型机械臂母港，将反重力、豆包、Gemini、GitHub、Obsidian 与飞书锻造成严丝合缝的协同阵列。',
    commanderRole: '我（指挥官）：指派核心课题，一键调度三排手风琴主视野聚焦攻坚',
    femaleAiQuote: '“6 座智造母臂扭矩校准完毕！左侧长文拆解、右侧 M8 苛刻挑刺，我已替你盯紧每一处接口。”',
    workBuff: '提效映射：三排手风琴点谁放大谁 + 11 格专属上下文实时提醒全开'
  },
  {
    index: 2,
    act: '第三幕 · 熵增狩猎',
    title: '双角色交叉光矛 · 清剿赛博熵增异常体',
    syncReq: 6,
    story:
      '数据深渊涌现紫红色「熵增异常体（未提交脏代码、低质信息噪音与悬空阻塞工单）」。你正面突进发射重装轨炮，女 AI 分身展开六枚悬浮光翼释放全屏激光矩阵，瞬间肃清战场！',
    commanderRole: '我（指挥官）：WASD 突进锁定高优目标，Space 触发双人交叉合击光矛',
    femaleAiQuote: '“检测到熵增异常波群！按 E 交给我——灵枢六翼浮游炮，全屏降噪净化启动！”',
    workBuff: '提效映射：32 条低分噪音自动折叠归入降噪池，高分突破论文与飙升库精准置顶'
  },
  {
    index: 3,
    act: '第四幕 · 躯体降临',
    title: '3D 骨骼映射协议 · 双主角立体化身入驻',
    syncReq: 10,
    story:
      '突破二维平面界限！星桥母港开启 `.glb / .vrm` 真三维骨骼资产直挂舱，等待你在建模工坊雕琢完成的「我」与「女 AI 机甲分身」立体真身正式合体降临。',
    commanderRole: '我（指挥官）：在建模窗口定制专属机甲与女分身 3D 外观，拖入直挂仓一键激活',
    femaleAiQuote: '“三维骨骼映射舱已预热就绪！等我的 3D 躯体建模完工放入 avatars 舱，我就能以真 3D 姿态陪你作战啦。”',
    workBuff: '提效映射：支持本地 RTX 5070 Ti 图生 3D + Blender MCP 资产直通 `.starbridge-state/avatars/`'
  },
  {
    index: 4,
    act: '第五幕 · 共脑奇点',
    title: '神经同步 100% · 一人一分身即千军万马',
    syncReq: 15,
    story:
      '人类创造力与女 AI 分身的全天候记忆、拆解、质检、归档算力彻底融为一体。无论探索宇宙星海、建设火星城邦还是统御五大代码仓库，你与分身所到之处皆为秩序！',
    commanderRole: '我（指挥官）：专注高维创意、架构破局与关键决策，享受心流创造',
    femaleAiQuote: '“双核同步率 MAX！指挥官尽管向前冲，身后的代码防线、知识晶体与情报雷达永远有我守护。”',
    workBuff: '提效映射：Git 零泄露巡检 + 8 大 Obsidian 知识库沉淀 + 任务板三级自治闭环全满贯'
  }
]

interface FloatingCore {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  phase: number
  tier: 'emerald' | 'gold' | 'glitch'
}

interface LaserBolt {
  x1: number
  y1: number
  x2: number
  y2: number
  life: number
  maxLife: number
  color: string
  width: number
}

interface MechSpark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
}

interface CyberTower {
  nx: number
  w: number
  h: number
  hue: 'emerald' | 'cyan' | 'gold'
  windows: number
}

const BAY_DEFS: Array<{
  id: string
  slot: NativeSlotId
  code: string
  name: string
  role: string
  color: string
  angleDeg: number
}> = [
  {
    id: 'bay-command',
    slot: 'command',
    code: 'ARM-01',
    name: '反重力 · 主控锻造母臂',
    role: '指挥官主脑接口 · L1/L2/L3 自治决策与全局架构总控工位',
    color: '#00f5a0',
    angleDeg: -148
  },
  {
    id: 'bay-doubao',
    slot: 'doubao',
    code: 'ARM-02',
    name: '豆包 · 语料精炼机械臂',
    role: '女分身左翼 · 高并发中文长文深度拆解与创意合成工位',
    color: '#2dd4bf',
    angleDeg: -90
  },
  {
    id: 'bay-gemini',
    slot: 'gemini',
    code: 'ARM-03',
    name: 'Gemini · 光子探伤机械臂',
    role: '女分身右翼 · M8 独立苛刻挑刺、逻辑验算与盲区扫描工位',
    color: '#eab308',
    angleDeg: -32
  },
  {
    id: 'bay-github',
    slot: 'githubDesktop',
    code: 'ARM-04',
    name: 'GitHub · 装甲焊装机械臂',
    role: '5 大主力代码仓 Diff 精密焊装与公开仓零泄露门禁工位',
    color: '#f59e0b',
    angleDeg: 34
  },
  {
    id: 'bay-obsidian',
    slot: 'obsidian',
    code: 'ARM-05',
    name: 'Obsidian · 记忆晶格刻录臂',
    role: '8 大本地知识库双链晶体蚀刻与数字分身长期记忆归档工位',
    color: '#34d399',
    angleDeg: 90
  },
  {
    id: 'bay-feishu',
    slot: 'feishuMinutes',
    code: 'ARM-06',
    name: '飞书妙记 · 声波神经解码臂',
    role: '实时语音脉冲转写、知识库同步与结构化行动项提取工位',
    color: '#38bdf8',
    angleDeg: 146
  }
]

const VALKYRIE_QUOTES = [
  '“指挥官，双脑同步稳定！按 Space 发射双人交叉光矛，按 E 看我六翼浮游炮清场！”',
  '“已锁定紫红色【熵增异常体】！让我们一起净化技术债与信息噪音！”',
  '“灵枢浮游炮全功率展开——你的背后与六座工具母港由我全权守护！”',
  '“等你在另一窗口把我们的 3D 模型建好放进 avatars 舱，我就换上真 3D 机甲躯体！”',
  '“太帅了指挥官！算力晶核吸收完毕，双核神经同步等级持续攀升！”'
]

function solveTwoBoneIk(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  l1: number,
  l2: number,
  flipSign: 1 | -1
): { ex: number; ey: number; gx: number; gy: number } {
  const dx = tx - sx
  const dy = ty - sy
  const rawDist = Math.hypot(dx, dy) || 0.001
  const maxReach = (l1 + l2) * 0.985
  const minReach = Math.abs(l1 - l2) + 4
  const d = Math.max(minReach, Math.min(maxReach, rawDist))
  const ux = dx / rawDist
  const uy = dy / rawDist
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
  const angBase = Math.atan2(uy, ux)
  const angShoulder = angBase + flipSign * Math.acos(cosA)
  const ex = sx + Math.cos(angShoulder) * l1
  const ey = sy + Math.sin(angShoulder) * l1
  const gx = sx + ux * d
  const gy = sy + uy * d
  return { ex, ey, gx, gy }
}

/**
 * 「🤖 机甲纪元 · 指挥官（我）与女 AI 机甲分身双核赛博矩阵（v5.0 重塑版）」：
 * - 远景赛博新都霓虹摩天塔群 + 数据光雨立柱 + 2.5D 透视赛博深渊网格 + 三层戴森咬合齿轮母港；
 * - 双主角同屏实体化：重装破晓机甲「指挥官·我 (CMD-PRIME)」+ 银青流线六翼浮游炮「女 AI 分身 (AURA-02)」神经同步伴飞；
 * - Space 发射双主角交叉合击光矛、E 键触发女 AI 分身六翼浮游炮全屏清剿「熵增异常体」、O 键 6 臂母港超频齐射；
 * - 内置《星桥纪元 2049：双脑同步协议》五幕故事包与 3D 模型 (.glb/.vrm) 直挂状态联动。
 */
export class MechWorldRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D

  private W = 1280
  private H = 720
  private resScale = 1
  private rightInset = 0
  private tier: FxTier = 'high'
  private paused = false
  private rafId = 0
  private lastFrameMs = 0
  private lastHudPushMs = 0

  private zoom = 1.0
  private targetZoom = 1.0
  private timeSec = 0

  // 主角 ①：指挥官·我 (CMD-PRIME) 坐标
  private mechX = -68
  private mechY = 118
  private mechVx = 0
  private mechVy = 0
  private mechAngle = -Math.PI / 2

  // 主角 ②：女 AI 机甲分身 (AURA-02) 弹性伴飞坐标
  private twinX = 72
  private twinY = 118
  private twinAngle = -Math.PI / 2
  private swarmUntilMs = 0
  private quoteIdx = 0
  private customQuote: string | null = null

  private followMouse = false
  private pointerX = 640
  private pointerY = 360
  private waypoint: { x: number; y: number } | null = null
  private keys: Record<ManualFlightKey, boolean> = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false
  }

  private syncChargePct = 62
  private coresCollected = 0
  private persistedBonusCores = 0
  private persistedBonusSyncPct = 0
  private glitchesPurged = 0
  private salvoCount = 0
  private salvoUntilMs = 0
  private chapterIdx = 0
  private selectedPersona: 'dual' | 'commander' | 'female-ai' = 'dual'
  private selectedBayId: string | null = null
  private onlineSlots = new Set<string>(['command'])

  private towers: CyberTower[] = []
  private dataDrops: Array<{ nx: number; y: number; spd: number; len: number }> = []
  private cores: FloatingCore[] = []
  private nextCoreId = 1
  private lasers: LaserBolt[] = []
  private sparks: MechSpark[] = []
  private bayScreenPositions = new Map<string, { x: number; y: number; r: number }>()

  private onHudUpdate?: (snap: MechHudSnapshot) => void
  private onPlayEvent?: (evt: MechPlayEvent, detail?: string) => void

  constructor(
    canvas: HTMLCanvasElement,
    opts: {
      onHudUpdate?: (snap: MechHudSnapshot) => void
      onPlayEvent?: (evt: MechPlayEvent, detail?: string) => void
    } = {}
  ) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D unavailable')
    this.ctx = ctx
    this.onHudUpdate = opts.onHudUpdate
    this.onPlayEvent = opts.onPlayEvent
    this.initSceneAssets()
    this.resize()
  }

  private initSceneAssets(): void {
    this.towers = Array.from({ length: 22 }, (_, i) => ({
      nx: i / 21,
      w: 28 + (i % 4) * 14,
      h: 42 + ((i * 29) % 78),
      hue: i % 5 === 0 ? 'gold' : i % 2 === 0 ? 'emerald' : 'cyan',
      windows: 3 + (i % 4)
    }))

    this.dataDrops = Array.from({ length: 34 }, (_, i) => ({
      nx: ((i * 61) % 100) / 100,
      y: ((i * 43) % 100) / 100,
      spd: 0.003 + (i % 4) * 0.0018,
      len: 26 + (i % 4) * 18
    }))

    this.cores = Array.from({ length: 9 }, (_, i) => {
      const ang = (i / 9) * Math.PI * 2 + 0.35
      const rad = 115 + (i % 3) * 52
      const tier: FloatingCore['tier'] = i % 3 === 0 ? 'glitch' : i % 3 === 1 ? 'gold' : 'emerald'
      return {
        id: this.nextCoreId++,
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad,
        vx: Math.cos(ang + 1.45) * (tier === 'glitch' ? 0.52 : 0.36),
        vy: Math.sin(ang + 1.45) * (tier === 'glitch' ? 0.52 : 0.36),
        phase: i * 0.9,
        tier
      }
    })
  }

  private respawnCore(idx: number): void {
    const seed = this.nextCoreId++
    const ang = (seed * 2.39996) % (Math.PI * 2)
    const rad = 98 + (seed % 4) * 46
    const tier: FloatingCore['tier'] = seed % 3 === 0 ? 'glitch' : seed % 3 === 1 ? 'gold' : 'emerald'
    this.cores[idx] = {
      id: seed,
      x: Math.cos(ang) * rad,
      y: Math.sin(ang) * rad,
      vx: Math.cos(ang + 1.57) * (tier === 'glitch' ? 0.55 : 0.38),
      vy: Math.sin(ang + 1.57) * (tier === 'glitch' ? 0.55 : 0.38),
      phase: seed * 0.85,
      tier
    }
  }

  resize(): void {
    const cssW = Math.max(320, window.innerWidth)
    const cssH = Math.max(240, window.innerHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    this.resScale = this.tier === 'low' ? 0.75 : dpr
    this.W = cssW
    this.H = cssH
    this.canvas.width = Math.max(1, Math.round(cssW * this.resScale))
    this.canvas.height = Math.max(1, Math.round(cssH * this.resScale))
    this.ctx.setTransform(this.resScale, 0, 0, this.resScale, 0, 0)
  }

  configure(opts: { tier: FxTier; rightInset?: number }): void {
    this.tier = opts.tier
    this.rightInset = opts.rightInset ?? 0
    this.resize()
    this.startLoop()
    this.pushHud(true)
  }

  setOnlineSlots(slots: string[]): void {
    this.onlineSlots = new Set(slots)
    this.pushHud(true)
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    if (!paused) this.startLoop()
    else if (this.rafId) {
      cancelAnimationFrame(this.rafId)
      this.rafId = 0
    }
  }

  startLoop(): void {
    if (!this.rafId && !this.paused) {
      this.lastFrameMs = performance.now()
      this.rafId = requestAnimationFrame(this.loop)
    }
  }

  destroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId)
    this.rafId = 0
  }

  zoomBy(delta: number): void {
    this.targetZoom = Math.max(0.74, Math.min(1.46, this.targetZoom - delta * 0.32))
    this.pushHud(true)
  }

  setFollowMouse(v: boolean): void {
    this.followMouse = v
    if (v) this.waypoint = null
    this.pushHud(true)
  }

  selectBay(bayId: string | null): void {
    this.selectedBayId = bayId
    this.pushHud(true)
  }

  selectPersona(persona: 'dual' | 'commander' | 'female-ai'): void {
    this.selectedPersona = persona
    this.selectedBayId = null
    this.pushHud(true)
  }

  selectChapter(idx: number): void {
    const clamped = Math.max(0, Math.min(MECH_STORY_CHAPTERS.length - 1, idx))
    this.chapterIdx = clamped
    this.customQuote = MECH_STORY_CHAPTERS[clamped].femaleAiQuote
    this.onPlayEvent?.('chapter-switch', `📖 已切入机甲纪元剧情【${MECH_STORY_CHAPTERS[clamped].act}】`)
    this.pushHud(true)
  }

  setManualKey(key: ManualFlightKey, pressed: boolean): void {
    this.keys[key] = pressed
    if (pressed && key !== 'boost') {
      this.followMouse = false
      this.waypoint = null
    }
  }

  private getStageCenter(): { cx: number; cy: number; usableW: number } {
    const usableW = Math.max(380, this.W - this.rightInset)
    return { cx: usableW * 0.5, cy: this.H * 0.53, usableW }
  }

  /** Space：指挥官（我）+ 女 AI 机甲分身双人交叉合击量子光矛 */
  fireCalibrationLaser(): void {
    const { cx, cy } = this.getStageCenter()
    const sx1 = cx + this.mechX * this.zoom
    const sy1 = cy + this.mechY * this.zoom
    const sx2 = cx + this.twinX * this.zoom
    const sy2 = cy + this.twinY * this.zoom
    const range = 360 * this.zoom
    const tx = sx1 + Math.cos(this.mechAngle) * range
    const ty = sy1 + Math.sin(this.mechAngle) * range

    this.lasers.push(
      { x1: sx1, y1: sy1, x2: tx, y2: ty, life: 0, maxLife: 15, color: '#00f5a0', width: 3.0 },
      { x1: sx2, y1: sy2, x2: tx, y2: ty, life: 0, maxLife: 15, color: '#38bdf8', width: 2.5 }
    )
    this.onPlayEvent?.('laser-fire')

    for (let i = 0; i < this.cores.length; i++) {
      const c = this.cores[i]
      const px = cx + c.x * this.zoom
      const py = cy + c.y * this.zoom
      const d1 = this.pointToSegmentDist(px, py, sx1, sy1, tx, ty)
      const d2 = this.pointToSegmentDist(px, py, sx2, sy2, tx, ty)
      if (Math.min(d1, d2) <= 36 * this.zoom) {
        this.collectCore(i, px, py)
      }
    }
  }

  /** E 键 / 按钮：召唤女 AI 分身「灵枢女武神」释放 6 翼浮游炮全屏清剿熵增异常体！ */
  triggerValkyrieSwarm(): void {
    const now = performance.now()
    this.swarmUntilMs = now + 2000
    const { cx, cy } = this.getStageCenter()
    const sx2 = cx + this.twinX * this.zoom
    const sy2 = cy + this.twinY * this.zoom

    let purgedNow = 0
    for (let i = 0; i < this.cores.length; i++) {
      const c = this.cores[i]
      const px = cx + c.x * this.zoom
      const py = cy + c.y * this.zoom
      if (c.tier === 'glitch' || purgedNow < 4) {
        this.lasers.push({
          x1: sx2,
          y1: sy2,
          x2: px,
          y2: py,
          life: 0,
          maxLife: 22,
          color: c.tier === 'glitch' ? '#f43f5e' : '#38bdf8',
          width: 2.6
        })
        this.collectCore(i, px, py)
        purgedNow += 1
      }
    }
    this.quoteIdx = (this.quoteIdx + 1) % VALKYRIE_QUOTES.length
    this.customQuote = '“灵枢六翼浮游炮全弹发射——赛博熵增异常体已替指挥官全部肃清！”'
    this.onPlayEvent?.('valkyrie-swarm', `🤖 女 AI 分身释放六翼浮游炮矩阵，瞬间净化 ${purgedNow} 处赛博异常节点！`)
    this.pushHud(true)
  }

  triggerOverclockSalvo(): void {
    const now = performance.now()
    this.salvoUntilMs = now + 2200
    this.salvoCount += 1
    this.syncChargePct = Math.min(100, this.syncChargePct + 20)
    const { cx, cy } = this.getStageCenter()
    for (const [, pos] of this.bayScreenPositions.entries()) {
      this.lasers.push({
        x1: pos.x,
        y1: pos.y,
        x2: cx,
        y2: cy,
        life: 0,
        maxLife: 28,
        color: '#00f5a0',
        width: 3.4
      })
    }
    // 双主角同步向母核注入合击光束
    this.lasers.push(
      {
        x1: cx + this.mechX * this.zoom,
        y1: cy + this.mechY * this.zoom,
        x2: cx,
        y2: cy,
        life: 0,
        maxLife: 28,
        color: '#eab308',
        width: 3.2
      },
      {
        x1: cx + this.twinX * this.zoom,
        y1: cy + this.twinY * this.zoom,
        x2: cx,
        y2: cy,
        life: 0,
        maxLife: 28,
        color: '#38bdf8',
        width: 3.0
      }
    )
    this.spawnSparks(cx, cy, '#00f5a0', 26)
    this.spawnSparks(cx, cy, '#38bdf8', 18)
    this.customQuote = '“八路合击超频齐射完成！双脑神经同步回路功率突破临界点！”'
    this.onPlayEvent?.('salvo-blast', `⚡ 双主角 + 6 座机械臂完成第 ${this.salvoCount} 轮八路超频齐射！`)
    this.pushHud(true)
  }

  pulseBay(bayId: string): void {
    const pos = this.bayScreenPositions.get(bayId)
    const { cx, cy } = this.getStageCenter()
    if (pos) {
      this.lasers.push({
        x1: pos.x,
        y1: pos.y,
        x2: cx,
        y2: cy,
        life: 0,
        maxLife: 22,
        color: '#eab308',
        width: 3
      })
      this.spawnSparks(pos.x, pos.y, '#00f5a0', 18)
    }
    this.syncChargePct = Math.min(100, this.syncChargePct + 8)
    this.onPlayEvent?.('bay-pulse')
    this.pushHud(true)
  }

  onPointerMove(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect()
    this.pointerX = clientX - rect.left
    this.pointerY = clientY - rect.top
  }

  onClick(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    const { cx, cy } = this.getStageCenter()

    // 1. 点击女 AI 分身 -> 打开女分身档案卡并触发浮游炮支援
    const txScreen = cx + this.twinX * this.zoom
    const tyScreen = cy + this.twinY * this.zoom
    if (Math.hypot(mx - txScreen, my - tyScreen) <= 32 * this.zoom) {
      this.selectedPersona = 'female-ai'
      this.selectedBayId = null
      this.triggerValkyrieSwarm()
      return 'female-ai'
    }

    // 2. 点击指挥官（我） -> 打开指挥官档案卡
    const mxScreen = cx + this.mechX * this.zoom
    const myScreen = cy + this.mechY * this.zoom
    if (Math.hypot(mx - mxScreen, my - myScreen) <= 32 * this.zoom) {
      this.selectedPersona = 'commander'
      this.selectedBayId = null
      this.pushHud(true)
      return 'commander'
    }

    // 3. 点击 6 座机械臂母港工位
    for (const b of BAY_DEFS) {
      const pos = this.bayScreenPositions.get(b.id)
      if (pos && Math.hypot(mx - pos.x, my - pos.y) <= pos.r) {
        this.selectedBayId = b.id
        this.pulseBay(b.id)
        return b.id
      }
    }

    // 4. 点击中央双脑反应炉
    if (Math.hypot(mx - cx, my - cy) <= 56 * this.zoom) {
      this.triggerOverclockSalvo()
      return 'dyson-core'
    }

    // 5. 点击任意晶核或熵增异常体 -> 双主角交叉集火
    for (let i = 0; i < this.cores.length; i++) {
      const c = this.cores[i]
      const px = cx + c.x * this.zoom
      const py = cy + c.y * this.zoom
      if (Math.hypot(mx - px, my - py) <= 28 * this.zoom) {
        this.mechAngle = Math.atan2(py - myScreen, px - mxScreen)
        this.lasers.push(
          { x1: mxScreen, y1: myScreen, x2: px, y2: py, life: 0, maxLife: 14, color: '#00f5a0', width: 2.8 },
          { x1: txScreen, y1: tyScreen, x2: px, y2: py, life: 0, maxLife: 14, color: '#38bdf8', width: 2.4 }
        )
        this.collectCore(i, px, py)
        return 'core'
      }
    }

    this.followMouse = false
    this.waypoint = {
      x: (mx - cx) / this.zoom,
      y: (my - cy) / this.zoom
    }
    this.spawnSparks(mx, my, '#00f5a0', 8)
    this.pushHud(true)
    return 'waypoint'
  }

  private collectCore(idx: number, screenX: number, screenY: number): void {
    const c = this.cores[idx]
    if (c.tier === 'glitch') {
      this.glitchesPurged += 1
      this.syncChargePct = Math.min(100, this.syncChargePct + 16)
      this.spawnSparks(screenX, screenY, '#f43f5e', 22)
    } else {
      const gain = c.tier === 'gold' ? 14 : 9
      this.coresCollected += 1
      this.syncChargePct = Math.min(100, this.syncChargePct + gain)
      this.spawnSparks(screenX, screenY, c.tier === 'gold' ? '#eab308' : '#00f5a0', 18)
    }
    this.respawnCore(idx)
    this.onPlayEvent?.('core-hit')

    const syncLv = this.computeSyncLevel()
    let autoChap = this.chapterIdx
    for (let i = 0; i < MECH_STORY_CHAPTERS.length; i++) {
      if (syncLv >= MECH_STORY_CHAPTERS[i].syncReq) autoChap = Math.max(autoChap, i)
    }
    this.chapterIdx = autoChap

    if (this.syncChargePct >= 100) {
      this.syncChargePct = 38
      this.triggerOverclockSalvo()
    } else {
      this.pushHud(true)
    }
  }

  applyWorldProgress(save: WorldProgressSave): void {
    this.persistedBonusCores = Math.max(0, save.mechBonusCores || 0)
    this.persistedBonusSyncPct = Math.max(0, save.mechSyncBonusPct || 0)
    const syncLv = this.computeSyncLevel()
    for (let i = 0; i < MECH_STORY_CHAPTERS.length; i++) {
      if (syncLv >= MECH_STORY_CHAPTERS[i].syncReq) {
        this.chapterIdx = Math.max(this.chapterIdx, i)
      }
    }
    this.pushHud(true)
  }

  private computeSyncLevel(): number {
    const totalCores = this.coresCollected + this.persistedBonusCores
    const syncLvBonus = Math.floor(this.persistedBonusSyncPct / 6)
    return (
      1 +
      syncLvBonus +
      Math.floor((totalCores + this.glitchesPurged * 2 + this.salvoCount * 3 + this.onlineSlots.size * 2) / 3)
    )
  }

  private pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const vx = x2 - x1
    const vy = y2 - y1
    const len2 = vx * vx + vy * vy || 1
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2))
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy))
  }

  private spawnSparks(x: number, y: number, color: string, count = 12): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.22
      const spd = 1.8 + (i % 4) * 1.4
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 18 + (i % 8),
        color
      })
    }
  }

  getSnapshot(): MechHudSnapshot {
    const now = performance.now()
    const overclock = now < this.salvoUntilMs || now < this.swarmUntilMs || this.keys.boost
    const bays: MechBayInfo[] = BAY_DEFS.map((b, idx) => {
      const online = this.onlineSlots.has(b.slot)
      return {
        id: b.id,
        slot: b.slot,
        code: b.code,
        name: b.name,
        role: b.role,
        color: b.color,
        online,
        rpm: online ? 2600 + idx * 190 + (overclock ? 1500 : 0) : 480,
        torqueNm: online ? 740 + idx * 50 : 140,
        syncPct: online ? Math.min(100, 90 + (idx % 3) * 4) : 38
      }
    })
    const selectedBay = bays.find((b) => b.id === this.selectedBayId) ?? null
    const chapter = MECH_STORY_CHAPTERS[this.chapterIdx] ?? MECH_STORY_CHAPTERS[0]
    const syncLevel = this.computeSyncLevel()
    const activeLine = this.customQuote ?? VALKYRIE_QUOTES[this.quoteIdx % VALKYRIE_QUOTES.length]

    return {
      coreName: 'NEO-BRIDGE · 双脑神经同步母港',
      commanderTitle: '指挥官 · 我 (CMD-PRIME 破晓机甲)',
      femaleAiTitle: '女 AI 分身 (AURA-02 灵枢女武神)',
      femaleAiLine: activeLine,
      syncLevel,
      syncChargePct: Math.min(100, Math.round(this.syncChargePct + (this.persistedBonusSyncPct % 25))),
      coresCollected: this.coresCollected + this.persistedBonusCores,
      glitchesPurged: this.glitchesPurged,
      salvoCount: this.salvoCount,
      overclockActive: overclock,
      followMouse: this.followMouse,
      zoom: Number(this.zoom.toFixed(2)),
      speedUps: Math.round(Math.hypot(this.mechVx, this.mechVy) * 42 + (overclock ? 195 : 54)),
      chapter,
      chapters: MECH_STORY_CHAPTERS,
      narrativeBanner: `${chapter.act}《${chapter.title}》— ${chapter.story}`,
      selectedPersona: this.selectedPersona,
      selectedBay,
      bays
    }
  }

  private pushHud(force = false): void {
    if (!this.onHudUpdate) return
    const now = performance.now()
    if (!force && now - this.lastHudPushMs < 95) return
    this.lastHudPushMs = now
    this.onHudUpdate(this.getSnapshot())
  }

  private loop = (now: number): void => {
    this.rafId = 0
    if (this.paused || document.hidden) return
    this.rafId = requestAnimationFrame(this.loop)

    const delta = this.lastFrameMs > 0 ? now - this.lastFrameMs : 25
    if (delta < 24) return
    const dt = Math.min(2.2, delta / 16.67)
    this.lastFrameMs = now
    this.timeSec += 0.018 * dt
    this.zoom += (this.targetZoom - this.zoom) * 0.14

    this.updatePhysics(dt)
    this.drawFrame(now)
    this.pushHud(false)
  }

  private updatePhysics(dt: number): void {
    const { cx, cy, usableW } = this.getStageCenter()
    const boostMul = this.keys.boost ? 1.85 : 1.0
    const accel = 0.6 * boostMul
    let ax = 0
    let ay = 0
    if (this.keys.left) ax -= accel
    if (this.keys.right) ax += accel
    if (this.keys.up) ay -= accel
    if (this.keys.down) ay += accel

    if (ax !== 0 || ay !== 0) {
      this.mechVx += ax * dt
      this.mechVy += ay * dt
    } else if (this.followMouse) {
      const tx = (this.pointerX - cx) / this.zoom
      const ty = (this.pointerY - cy) / this.zoom
      const dx = tx - this.mechX
      const dy = ty - this.mechY
      if (Math.hypot(dx, dy) > 8) {
        this.mechVx += dx * 0.026 * dt
        this.mechVy += dy * 0.026 * dt
      }
    } else if (this.waypoint) {
      const dx = this.waypoint.x - this.mechX
      const dy = this.waypoint.y - this.mechY
      const dist = Math.hypot(dx, dy)
      if (dist < 10) this.waypoint = null
      else {
        this.mechVx += (dx / dist) * 0.52 * dt
        this.mechVy += (dy / dist) * 0.52 * dt
      }
    }

    this.mechVx *= Math.pow(0.89, dt)
    this.mechVy *= Math.pow(0.89, dt)
    this.mechX += this.mechVx * dt
    this.mechY += this.mechVy * dt

    const boundX = (usableW * 0.44) / this.zoom
    const boundY = (this.H * 0.36) / this.zoom
    this.mechX = Math.max(-boundX, Math.min(boundX, this.mechX))
    this.mechY = Math.max(-boundY * 0.72, Math.min(boundY, this.mechY))

    if (Math.hypot(this.mechVx, this.mechVy) > 0.25) {
      const desired = Math.atan2(this.mechVy, this.mechVx)
      let diff = desired - this.mechAngle
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.mechAngle += diff * 0.22
    }

    // 女 AI 分身灵动侧翼护航运动学（保持在指挥官右翼 136px 并肩编队位，铭牌零重叠，带呼吸悬浮与朝向同步）
    const flankAngle = this.mechAngle + Math.PI * 0.5
    const desiredTwinX = this.mechX + Math.cos(flankAngle) * 136 + Math.cos(this.timeSec * 2.1) * 7
    const desiredTwinY = this.mechY + Math.sin(flankAngle) * 136 + Math.sin(this.timeSec * 2.6) * 7
    this.twinX += (desiredTwinX - this.twinX) * 0.12 * dt
    this.twinY += (desiredTwinY - this.twinY) * 0.12 * dt
    this.twinAngle = this.mechAngle

    for (const drop of this.dataDrops) {
      drop.y = (drop.y + drop.spd * dt) % 1
    }

    for (let i = 0; i < this.cores.length; i++) {
      const c = this.cores[i]
      c.x += c.vx * dt
      c.y += c.vy * dt
      const rad = Math.hypot(c.x, c.y)
      if (rad > 245 || rad < 62) {
        c.vx = -c.vx
        c.vy = -c.vy
      }
      if (
        Math.hypot(c.x - this.mechX, c.y - this.mechY) < 32 ||
        Math.hypot(c.x - this.twinX, c.y - this.twinY) < 30
      ) {
        this.collectCore(i, cx + c.x * this.zoom, cy + c.y * this.zoom)
      }
    }

    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].life += dt
      if (this.lasers[i].life >= this.lasers[i].maxLife) this.lasers.splice(i, 1)
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i]
      sp.x += sp.vx * dt
      sp.y += sp.vy * dt
      sp.vx *= 0.94
      sp.vy *= 0.94
      sp.life += dt
      if (sp.life >= sp.maxLife) this.sparks.splice(i, 1)
    }
  }

  private drawGearRing(
    cx: number,
    cy: number,
    radius: number,
    teeth: number,
    toothDepth: number,
    rot: number,
    stroke: string,
    lineW: number
  ): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rot)
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineW
    ctx.beginPath()
    const step = (Math.PI * 2) / teeth
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step
      const a1 = a0 + step * 0.25
      const a2 = a0 + step * 0.62
      const a3 = a0 + step * 0.85
      const rIn = radius - toothDepth * 0.5
      const rOut = radius + toothDepth * 0.5
      if (i === 0) ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn)
      else ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn)
      ctx.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut)
      ctx.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut)
      ctx.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn)
    }
    ctx.closePath()
    ctx.stroke()
    ctx.restore()
  }

  private drawFrame(now: number): void {
    const ctx = this.ctx
    const W = this.W
    const H = this.H
    const { cx, cy, usableW } = this.getStageCenter()
    const z = this.zoom
    const salvoActive = now < this.salvoUntilMs
    const swarmActive = now < this.swarmUntilMs
    const horizonY = Math.round(H * 0.245)

    // 1. 赛博空间新都天际线远景（霓虹全息巨塔 + 矩阵数据光雨 + 轨道能量环）
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY)
    sky.addColorStop(0, '#03080b')
    sky.addColorStop(0.6, '#07181c')
    sky.addColorStop(1, '#0d2e28')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, horizonY + 2)

    // 矩阵垂直数据流光雨
    for (const d of this.dataDrops) {
      const dx = d.nx * usableW
      const dy = d.y * horizonY
      const dg = ctx.createLinearGradient(dx, dy - d.len, dx, dy)
      dg.addColorStop(0, 'rgba(0, 245, 160, 0)')
      dg.addColorStop(1, 'rgba(0, 245, 160, 0.28)')
      ctx.strokeStyle = dg
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(dx, Math.max(0, dy - d.len))
      ctx.lineTo(dx, dy)
      ctx.stroke()
    }

    // 赛博摩天巨塔群与霓虹窗阵
    for (const t of this.towers) {
      const tx = t.nx * usableW
      const ty = horizonY - t.h
      ctx.fillStyle = '#061114'
      ctx.strokeStyle =
        t.hue === 'gold'
          ? 'rgba(234, 179, 8, 0.35)'
          : t.hue === 'cyan'
            ? 'rgba(56, 189, 248, 0.32)'
            : 'rgba(0, 245, 160, 0.32)'
      ctx.lineWidth = 1
      ctx.fillRect(tx - t.w / 2, ty, t.w, t.h)
      ctx.strokeRect(tx - t.w / 2, ty, t.w, t.h)

      // 塔身霓虹灯格
      ctx.fillStyle =
        t.hue === 'gold'
          ? 'rgba(250, 204, 21, 0.38)'
          : t.hue === 'cyan'
            ? 'rgba(56, 189, 248, 0.36)'
            : 'rgba(0, 245, 160, 0.36)'
      for (let r = 0; r < t.windows; r++) {
        ctx.fillRect(tx - t.w * 0.3, ty + 8 + r * 11, t.w * 0.6, 2.5)
      }
    }

    // 地平线量子霓虹分割光带
    ctx.strokeStyle = 'rgba(0, 245, 160, 0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, horizonY)
    ctx.lineTo(W, horizonY)
    ctx.stroke()

    // 2. 赛博深渊 2.5D 透视地面 + 脉冲网格
    const floor = ctx.createRadialGradient(cx, cy, 24, cx, cy, Math.max(W, H) * 0.72)
    floor.addColorStop(0, salvoActive || swarmActive ? '#0f2d27' : '#0a1c1d')
    floor.addColorStop(0.55, '#061013')
    floor.addColorStop(1, '#030709')
    ctx.fillStyle = floor
    ctx.fillRect(0, horizonY, W, H - horizonY)

    ctx.strokeStyle = 'rgba(0, 245, 160, 0.075)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = -8; i <= 8; i++) {
      ctx.moveTo(cx + i * 56, horizonY)
      ctx.lineTo(cx + i * 195, H)
    }
    for (let r = 1; r <= 8; r++) {
      const u = Math.pow(r / 8, 1.42)
      const gy = horizonY + u * (H - horizonY)
      ctx.moveTo(0, gy)
      ctx.lineTo(W, gy)
    }
    ctx.stroke()

    // 3. 三层反向咬合「戴森六臂智造星环」与双脑神经母核
    const speedMul = salvoActive ? 3.2 : 1.0
    this.drawGearRing(cx, cy, 250 * z, 44, 11 * z, this.timeSec * 0.16 * speedMul, 'rgba(0, 245, 160, 0.25)', 1.6)
    this.drawGearRing(cx, cy, 178 * z, 32, 9 * z, -this.timeSec * 0.26 * speedMul, 'rgba(56, 189, 248, 0.28)', 1.5)
    this.drawGearRing(cx, cy, 108 * z, 20, 7 * z, this.timeSec * 0.42 * speedMul, 'rgba(234, 179, 8, 0.38)', 1.8)

    const coreGlow = ctx.createRadialGradient(cx, cy, 6, cx, cy, 64 * z)
    coreGlow.addColorStop(0, salvoActive ? 'rgba(255, 255, 255, 0.96)' : 'rgba(0, 245, 160, 0.85)')
    coreGlow.addColorStop(0.45, 'rgba(56, 189, 248, 0.28)')
    coreGlow.addColorStop(1, 'rgba(0, 245, 160, 0)')
    ctx.fillStyle = coreGlow
    ctx.beginPath()
    ctx.arc(cx, cy, 64 * z, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = '#00f5a0'
    ctx.lineWidth = 3.5 * z
    ctx.beginPath()
    ctx.arc(cx, cy, 44 * z, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * this.syncChargePct) / 100)
    ctx.stroke()

    ctx.fillStyle = '#eafff5'
    ctx.font = `bold ${Math.round(11 * z)}px "Cascadia Code", Consolas, monospace`
    ctx.textAlign = 'center'
    ctx.fillText(`SYNC Lv.${this.computeSyncLevel()}`, cx, cy - 2 * z)
    ctx.font = `${Math.round(9.5 * z)}px "Cascadia Code", Consolas, monospace`
    ctx.fillStyle = '#7dd3fc'
    ctx.fillText(`${Math.round(this.syncChargePct)}% CHARGE`, cx, cy + 12 * z)

    // 4. 6 座 2D IK 智能机械臂母港工位
    this.bayScreenPositions.clear()
    const bayOrbitR = 292 * z
    for (let i = 0; i < BAY_DEFS.length; i++) {
      const b = BAY_DEFS[i]
      const online = this.onlineSlots.has(b.slot)
      const selected = this.selectedBayId === b.id
      const rad = (b.angleDeg * Math.PI) / 180
      const bx = cx + Math.cos(rad) * bayOrbitR * 1.18
      const by = cy + Math.sin(rad) * bayOrbitR * 0.78
      this.bayScreenPositions.set(b.id, { x: bx, y: by, r: 46 * z })

      ctx.save()
      ctx.strokeStyle = online ? b.color : 'rgba(136, 179, 164, 0.24)'
      ctx.globalAlpha = selected ? 0.78 : online ? 0.38 : 0.18
      ctx.setLineDash([6, 5])
      ctx.lineWidth = selected ? 2.2 : 1.4
      ctx.beginPath()
      ctx.moveTo(bx, by)
      ctx.lineTo(cx + Math.cos(rad) * 108 * z, cy + Math.sin(rad) * 108 * z)
      ctx.stroke()
      ctx.restore()

      const swing = Math.sin(this.timeSec * (online ? 2.4 : 0.7) + i * 1.2) * 24 * z
      const targetDist = salvoActive ? 110 * z : 186 * z
      const tx = cx + Math.cos(rad) * targetDist + Math.cos(rad + Math.PI / 2) * swing
      const ty = cy + Math.sin(rad) * targetDist + Math.sin(rad + Math.PI / 2) * swing
      const ik = solveTwoBoneIk(bx, by, tx, ty, 74 * z, 64 * z, i % 2 === 0 ? 1 : -1)

      ctx.save()
      ctx.fillStyle = selected ? 'rgba(0, 245, 160, 0.24)' : 'rgba(12, 24, 28, 0.94)'
      ctx.strokeStyle = selected ? '#eab308' : online ? b.color : 'rgba(136, 179, 164, 0.42)'
      ctx.lineWidth = selected ? 2.5 : 1.6
      ctx.beginPath()
      for (let k = 0; k < 8; k++) {
        const ka = (k / 8) * Math.PI * 2 + Math.PI / 8
        const rr = 25 * z
        const px = bx + Math.cos(ka) * rr
        const py = by + Math.sin(ka) * rr
        if (k === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.strokeStyle = '#94a3b8'
      ctx.lineWidth = 6 * z
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(bx, by)
      ctx.lineTo(ik.ex, ik.ey)
      ctx.stroke()

      ctx.strokeStyle = online ? b.color : '#64748b'
      ctx.lineWidth = 4 * z
      ctx.beginPath()
      ctx.moveTo(ik.ex, ik.ey)
      ctx.lineTo(ik.gx, ik.gy)
      ctx.stroke()

      for (const [jx, jy, jr] of [
        [bx, by, 6.5 * z],
        [ik.ex, ik.ey, 5 * z]
      ]) {
        ctx.fillStyle = '#0f172a'
        ctx.strokeStyle = b.color
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(jx, jy, jr, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      const clawAng = Math.atan2(ik.gy - ik.ey, ik.gx - ik.ex)
      ctx.strokeStyle = '#eab308'
      ctx.lineWidth = 2.1 * z
      for (const sgn of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(ik.gx, ik.gy)
        ctx.lineTo(
          ik.gx + Math.cos(clawAng + sgn * 0.55) * 10 * z,
          ik.gy + Math.sin(clawAng + sgn * 0.55) * 10 * z
        )
        ctx.stroke()
      }

      const labelY = by + (by < cy ? -32 * z : 37 * z)
      ctx.font = `bold ${Math.round(11.5 * z)}px "Microsoft YaHei", sans-serif`
      ctx.textAlign = 'center'
      ctx.fillStyle = '#061012'
      const text = `${b.code} ${b.name.split(' · ')[0]}`
      const tw = ctx.measureText(text).width + 16
      ctx.fillRect(bx - tw / 2, labelY - 12, tw, 18)
      ctx.strokeStyle = selected ? '#eab308' : online ? b.color : 'rgba(136,179,164,0.38)'
      ctx.lineWidth = 1
      ctx.strokeRect(bx - tw / 2, labelY - 12, tw, 18)
      ctx.fillStyle = online ? '#eafff5' : '#94b8ad'
      ctx.fillText(text, bx, labelY + 1)
      ctx.restore()
    }

    // 5. 算力晶核与紫红色「赛博熵增异常体」绘制
    for (const c of this.cores) {
      const px = cx + c.x * z
      const py = cy + c.y * z
      const pulse = 1 + Math.sin(this.timeSec * 3.8 + c.phase) * 0.17
      ctx.save()
      ctx.translate(px, py)
      if (c.tier === 'glitch') {
        // 紫红刺状赛博熵增异常体
        ctx.rotate(-this.timeSec * 2.2 + c.phase)
        ctx.fillStyle = 'rgba(244, 63, 94, 0.28)'
        ctx.strokeStyle = '#fb7185'
        ctx.lineWidth = 1.8
        const r = 13 * z * pulse
        ctx.beginPath()
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2
          const rr = k % 2 === 0 ? r : r * 0.48
          if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
        }
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.rotate(this.timeSec * 2.2 - c.phase)
        ctx.fillStyle = '#fecdd3'
        ctx.font = `${Math.round(9.5 * z)}px "Microsoft YaHei", sans-serif`
        ctx.textAlign = 'center'
        ctx.fillText('👾熵增体', 0, 22 * z)
      } else {
        const col = c.tier === 'gold' ? '#eab308' : '#00f5a0'
        ctx.rotate(this.timeSec * 1.4 + c.phase)
        ctx.strokeStyle = col
        ctx.fillStyle = c.tier === 'gold' ? 'rgba(234, 179, 8, 0.25)' : 'rgba(0, 245, 160, 0.22)'
        ctx.lineWidth = 1.8
        const r = 10 * z * pulse
        ctx.beginPath()
        ctx.moveTo(0, -r)
        ctx.lineTo(r, 0)
        ctx.lineTo(0, r)
        ctx.lineTo(-r, 0)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    }

    if (this.waypoint) {
      const wx = cx + this.waypoint.x * z
      const wy = cy + this.waypoint.y * z
      ctx.save()
      ctx.strokeStyle = '#eab308'
      ctx.lineWidth = 1.5
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.arc(wx, wy, 14, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    for (const l of this.lasers) {
      const alpha = 1 - l.life / l.maxLife
      ctx.save()
      ctx.strokeStyle = l.color
      ctx.shadowColor = l.color
      ctx.shadowBlur = 12
      ctx.globalAlpha = alpha
      ctx.lineWidth = l.width
      ctx.beginPath()
      ctx.moveTo(l.x1, l.y1)
      ctx.lineTo(l.x2, l.y2)
      ctx.stroke()
      ctx.restore()
    }
    for (const sp of this.sparks) {
      ctx.save()
      ctx.fillStyle = sp.color
      ctx.globalAlpha = 1 - sp.life / sp.maxLife
      ctx.beginPath()
      ctx.arc(sp.x, sp.y, 2.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // 6. 绘制「我（指挥官 CMD-PRIME）」与「女 AI 分身（AURA-02 灵枢女武神）」之间的神经同步能量纽带
    const cmdScreenX = cx + this.mechX * z
    const cmdScreenY = cy + this.mechY * z
    const twinScreenX = cx + this.twinX * z
    const twinScreenY = cy + this.twinY * z

    ctx.save()
    const tetherGrad = ctx.createLinearGradient(cmdScreenX, cmdScreenY, twinScreenX, twinScreenY)
    tetherGrad.addColorStop(0, '#00f5a0')
    tetherGrad.addColorStop(0.5, '#fef08a')
    tetherGrad.addColorStop(1, '#38bdf8')
    ctx.strokeStyle = tetherGrad
    ctx.lineWidth = 2
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    const midX = (cmdScreenX + twinScreenX) * 0.5
    const midY = (cmdScreenY + twinScreenY) * 0.5 - Math.sin(this.timeSec * 5) * 10
    ctx.moveTo(cmdScreenX, cmdScreenY)
    ctx.quadraticCurveTo(midX, midY, twinScreenX, twinScreenY)
    ctx.stroke()
    ctx.restore()

    // 7. 绘制双主角实体：我（破晓重装指挥官机甲） + 我的女 AI 分身（灵枢六翼女武神）
    this.drawCommanderMech(cmdScreenX, cmdScreenY, z, salvoActive || this.keys.boost)
    this.drawFemaleAiTwin(twinScreenX, twinScreenY, z, swarmActive || salvoActive)
  }

  /** 主角 ①：指挥官 · 我（CMD-PRIME 破晓重装外骨骼机甲） */
  private drawCommanderMech(x: number, y: number, z: number, boost: boolean): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)

    // 脚下全息战术罗盘光环
    ctx.strokeStyle = 'rgba(0, 245, 160, 0.36)'
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.arc(0, 0, 30 * z, 0, Math.PI * 2)
    ctx.stroke()

    ctx.save()
    ctx.rotate(this.mechAngle + Math.PI / 2)
    ctx.scale(z, z)

    if (boost) {
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.78)'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        const px = Math.cos(a) * 35
        const py = Math.sin(a) * 35
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()
    }

    // 动态飘动能量战术披风 + 双尾喷口
    const capeWave = Math.sin(this.timeSec * 8) * 4
    ctx.fillStyle = 'rgba(0, 245, 160, 0.18)'
    ctx.beginPath()
    ctx.moveTo(-11, 8)
    ctx.lineTo(11, 8)
    ctx.lineTo(15 + capeWave, 28)
    ctx.lineTo(-15 + capeWave, 28)
    ctx.closePath()
    ctx.fill()

    const flameLen = boost ? 28 : 15
    for (const sx of [-9, 9]) {
      const grad = ctx.createLinearGradient(sx, 14, sx, 14 + flameLen)
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(0.4, '#00f5a0')
      grad.addColorStop(1, 'rgba(0, 245, 160, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(sx - 4, 14)
      ctx.lineTo(sx + 4, 14)
      ctx.lineTo(sx, 14 + flameLen)
      ctx.closePath()
      ctx.fill()
    }

    // 重装钨金镶边掠翼肩甲 + 电磁脉冲轨炮
    ctx.fillStyle = '#111e22'
    ctx.strokeStyle = '#00f5a0'
    ctx.lineWidth = 1.7
    for (const sgn of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(sgn * 10, -7)
      ctx.lineTo(sgn * 29, 3)
      ctx.lineTo(sgn * 25, 16)
      ctx.lineTo(sgn * 10, 10)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // 肩部轨炮炮管
      ctx.fillStyle = '#cbd5e1'
      ctx.fillRect(sgn * 15 - 1.5, -20, 3, 14)
      ctx.fillStyle = '#111e22'
    }

    // 主躯干装甲与金色指挥官头盔 T 字目镜
    ctx.fillStyle = '#18282e'
    ctx.strokeStyle = '#eab308'
    ctx.lineWidth = 1.9
    ctx.beginPath()
    ctx.moveTo(0, -23)
    ctx.lineTo(13, -4)
    ctx.lineTo(10, 15)
    ctx.lineTo(-10, 15)
    ctx.lineTo(-13, -4)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#00f5a0'
    ctx.beginPath()
    ctx.moveTo(-7, -8)
    ctx.lineTo(0, -12)
    ctx.lineTo(7, -8)
    ctx.lineTo(5, -4)
    ctx.lineTo(-5, -4)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // 头顶角色铭牌
    ctx.font = `bold ${Math.round(11 * z)}px "Microsoft YaHei", sans-serif`
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(5, 16, 18, 0.9)'
    const tag = '🧑‍🚀 指挥官·我 [CMD-PRIME]'
    const tw = ctx.measureText(tag).width + 14
    ctx.fillRect(-tw / 2, -46 * z, tw, 17)
    ctx.strokeStyle = '#00f5a0'
    ctx.lineWidth = 1
    ctx.strokeRect(-tw / 2, -46 * z, tw, 17)
    ctx.fillStyle = '#eafff5'
    ctx.fillText(tag, 0, -33 * z)
    ctx.restore()
  }

  /** 主角 ②：我的分身 · 女 AI 机器人（AURA-02 灵枢女武神 · 纳米白银青甲 + 六翼浮游炮） */
  private drawFemaleAiTwin(x: number, y: number, z: number, activeSwarm: boolean): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)

    // 灵枢天青全息魔法阵底座
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(0, 0, 26 * z, 0, Math.PI * 2)
    ctx.stroke()

    ctx.save()
    ctx.rotate(this.twinAngle + Math.PI / 2)
    ctx.scale(z, z)

    // 六枚悬浮纳米光翼浮游炮（Funnel Wings，释放技能时向外舒展旋转）
    const spread = activeSwarm ? 1.42 : 1.0 + Math.sin(this.timeSec * 3.2) * 0.08
    for (const sgn of [-1, 1]) {
      for (let wIdx = 0; wIdx < 3; wIdx++) {
        const ang = sgn * (0.45 + wIdx * 0.34) * spread
        const wx = Math.sin(ang) * (26 + wIdx * 4)
        const wy = -2 + wIdx * 7
        ctx.save()
        ctx.translate(wx, wy)
        ctx.rotate(ang * 0.7)
        ctx.fillStyle = activeSwarm ? 'rgba(244, 114, 182, 0.85)' : 'rgba(56, 189, 248, 0.78)'
        ctx.strokeStyle = '#f8fafc'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(0, -9)
        ctx.lineTo(3.5, 0)
        ctx.lineTo(0, 11)
        ctx.lineTo(-3.5, 0)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }

    // 流线型珍珠白×量子青女性仿生装甲躯干与纳米裙翼
    const bodyGrad = ctx.createLinearGradient(-10, -18, 10, 16)
    bodyGrad.addColorStop(0, '#f8fafc')
    bodyGrad.addColorStop(0.55, '#bae6fd')
    bodyGrad.addColorStop(1, '#0284c7')
    ctx.fillStyle = bodyGrad
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, -20)
    ctx.quadraticCurveTo(9, -8, 6, 3)
    ctx.lineTo(12, 16)
    ctx.lineTo(3, 12)
    ctx.lineTo(0, 17)
    ctx.lineTo(-3, 12)
    ctx.lineTo(-12, 16)
    ctx.lineTo(-6, 3)
    ctx.quadraticCurveTo(-9, -8, 0, -20)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // 女武神全息兔耳/光冠天线与天青能量心核
    ctx.strokeStyle = '#00f5a0'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(-4, -15)
    ctx.lineTo(-9, -25)
    ctx.moveTo(4, -15)
    ctx.lineTo(9, -25)
    ctx.stroke()

    ctx.fillStyle = '#00f5a0'
    ctx.beginPath()
    ctx.arc(0, -3, 3.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // 头顶女 AI 分身铭牌
    ctx.font = `bold ${Math.round(10.5 * z)}px "Microsoft YaHei", sans-serif`
    ctx.textAlign = 'center'
    const tag = '🤖 女AI分身 [AURA-02]'
    const tw = ctx.measureText(tag).width + 14
    ctx.fillStyle = 'rgba(6, 18, 28, 0.92)'
    ctx.fillRect(-tw / 2, -43 * z, tw, 16)
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 1
    ctx.strokeRect(-tw / 2, -43 * z, tw, 16)
    ctx.fillStyle = '#e0f2fe'
    ctx.fillText(tag, 0, -31 * z)
    ctx.restore()
  }
}
