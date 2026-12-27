import type { FxTier, WorldProgressSave } from '@shared/types'
import type { ManualFlightKey } from './carrierFleet'

export type MarsWorldLayer = 'orbital' | 'surface'
export type MarsWeather = 'clear' | 'dust-storm' | 'polar-aurora'

export interface MarsChapterInfo {
  index: number
  era: string
  title: string
  solRange: string
  minPop: number
  story: string
  muskPrinciple: string
  scifiRef: string
}

export interface MarsFacilityInfo {
  id: string
  code: string
  name: string
  level: number
  maxLevel: number
  category: string
  desc: string
  outputText: string
  kv: Array<[string, string]>
  aha: string
  nx: number
  ny: number
  color: string
}

export interface MarsHudSnapshot {
  layer: MarsWorldLayer
  weather: MarsWeather
  weatherLabel: string
  sol: number
  population: number
  targetPopulation: number
  pressureKpa: number
  tempC: number
  o2Pct: number
  ch4Tons: number
  powerGw: number
  starlinkCount: number
  shipsInTransit: number
  optimusBots: number
  beaconsRescued: number
  terraformingPct: number
  starshipState: 'idle' | 'descending' | 'caught' | 'launching'
  chapter: MarsChapterInfo
  chapters: MarsChapterInfo[]
  narrativeBanner: string
  selectedFacility: MarsFacilityInfo | null
  facilities: MarsFacilityInfo[]
}

export type MarsPlayEvent =
  | 'starship-launch'
  | 'starship-catch'
  | 'facility-upgrade'
  | 'ice-mined'
  | 'layer-switch'
  | 'weather-shift'
  | 'chapter-unlock'

export const MARS_CHAPTERS: MarsChapterInfo[] = [
  {
    index: 0,
    era: '第Ⅰ纪 · 破冰先遣',
    title: '阿卡迪亚首航与帕斯法德水冰破冰',
    solRange: 'SOL 001 ~ 350',
    minPop: 0,
    story:
      '12 艘无人货运 Starship 穿越赤色大气精准软着陆阿卡迪亚冰原，数千台 Optimus 人形机器人率先出舱架设光伏阵、打通第一口浅表纯水冰热融井，点亮火星第一座人类灯塔。',
    muskPrinciple:
      '第一性原理拆解：把火箭成本还原至 30X 冷轧不锈钢与液氧甲烷原材料物理极限（降低白痴指数），用全复用把每吨入轨成本压低两个数量级。',
    scifiRef: '科幻致敬：《火星救援》帕斯法德（Pathfinder）通信信标与水循环生命线'
  },
  {
    index: 1,
    era: '第Ⅱ纪 · 燃料自给',
    title: '萨巴蒂尔甲烷闭环与筷子塔百舰周转',
    solRange: 'SOL 351 ~ 780',
    minPop: 80_000,
    story:
      '抽取火星 95% CO₂ 大气与冰层电解氢，萨巴蒂尔催化炼厂合成首座万吨级深冷液氧甲烷储罐库；首艘满载火星样本的返程星舰点火升空，地火双向霍曼航线正式跑通！',
    muskPrinciple:
      '马斯克五步工程算法：①质疑每项冗余需求 → ②果断删除着陆腿改用筷子塔空中捕获 → ③简化结构 → ④加速单日周转 → ⑤全流程自动化。',
    scifiRef: '工程核心：CO₂ + 4H₂ → CH₄ + 2H₂O 原位资源利用（ISRU）推进剂工厂'
  },
  {
    index: 2,
    era: '第Ⅲ纪 · 风暴淬炼',
    title: '全球赤色沙尘暴大考与熔岩管地下城',
    solRange: 'SOL 781 ~ 1,350',
    minPop: 240_000,
    story:
      '遮天蔽日的行星级沙尘暴席卷赤道，地表日照骤降 65%。基洛帕核聚变微堆与 Megapack 储能网毫秒级顶上，Boring 盾构机打通火山熔岩管抗辐射地下商业街区。',
    muskPrinciple:
      '极限冗余与反脆弱：任何单一能源在异星都会遭遇黑天鹅，光伏海 + GWh 级储能 + 紧凑核微堆 + 地下加压管网才是文明连续性的底牌。',
    scifiRef: '科幻致敬：金·斯坦利·罗宾逊《火星三部曲 · 红火星》地下熔岩管城邦'
  },
  {
    index: 3,
    era: '第Ⅳ纪 · 翡翠复苏',
    title: '极冠轨道反射镜与水手谷翡翠穹顶带',
    solRange: 'SOL 1,351 ~ 2,200',
    minPop: 550_000,
    story:
      '近火轨道巨型聚酯反射镜阵列持续温暖南北极冠释放温室气体，地表气压跨越液态水沸点阈值；连绵数十公里的测地线玻璃穹顶内森林繁茂，真空 Hyperloop 贯通水手号大峡谷。',
    muskPrinciple:
      '规模化指数飞轮：每 26 个月发射窗口由千舰编队投送百万吨级特种设备，让火星本土工业母机实现自我复制。',
    scifiRef: '科幻致敬：《绿火星》地表苔藓生态圈与《沙丘》精密水汽生态纪律'
  },
  {
    index: 4,
    era: '第Ⅴ纪 · 双星文明',
    title: '百万公民自持城邦与人类意识之光双备份',
    solRange: 'SOL 2,201+',
    minPop: 900_000,
    story:
      '阿卡迪亚星舰城突破 1,000,000 常住公民与芯片/冶金/医药全产业链 100% 本土自持临界点！即便地球补给航线中断也能独立繁荣，人类正式跃升为跨行星双备份文明！',
    muskPrinciple:
      '马斯克终极使命（Making Life Multiplanetary）：在浩瀚寂静的宇宙中，通过跨行星备份让脆弱的人类意识火种永不熄灭，并以此为跳板驶向木卫二与群星。',
    scifiRef: '科幻致敬：阿西莫夫《基地》文明知识方舟与《蓝火星》星际新纪元'
  }
]

interface TransitShip {
  t: number
  speed: number
  batchSize: number
}

interface IceVein {
  id: number
  nx: number
  ny: number
  richness: number
  emergency?: boolean
}

interface HyperloopPod {
  edgeIdx: number
  u: number
  dir: 1 | -1
  speed: number
}

interface OptimusWalker {
  edgeIdx: number
  u: number
  speed: number
}

interface DustStreak {
  x: number
  y: number
  len: number
  spd: number
  alpha: number
}

interface MarsParticle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  r: number
}

const INITIAL_FACILITIES: Array<Omit<MarsFacilityInfo, 'outputText' | 'kv'>> = [
  {
    id: 'starbase-tower',
    code: 'PAD-01',
    name: 'Starbase Mars · 筷子发射回收塔',
    level: 2,
    maxLevel: 5,
    category: '星际港 & Mechazilla',
    desc: '30X 冷轧不锈钢轨道发射架与 Mechazilla 机械臂空中夹取塔，取消沉重着陆腿，实现星舰小时级快速复飞。',
    aha: '马斯克五步法经典案例：最好的零件就是“没有零件”——把着陆缓冲机构从飞船身上删掉，交给地面筷子塔接住！',
    nx: 0.19,
    ny: 0.50,
    color: '#fb923c'
  },
  {
    id: 'sabatier-isru',
    code: 'ISRU-02',
    name: '萨巴蒂尔液氧甲烷合成炼厂',
    level: 2,
    maxLevel: 5,
    category: '推进剂原位制造 (ISRU)',
    desc: '捕获火星大气 95% 浓度的 CO₂ 与地下冰层电解 H₂，在钌基催化剂下合成深冷 CH₄/LOX 火箭推进剂。',
    aha: '为什么星舰不用液氢也不用煤油？因为火星大气+水冰恰好能通过 Sabatier 反应低成本原地造出甲烷，返程无需从地球背油！',
    nx: 0.38,
    ny: 0.40,
    color: '#38bdf8'
  },
  {
    id: 'bio-domes',
    code: 'DOME-03',
    name: '阿卡迪亚翡翠测地线生态穹顶城',
    level: 2,
    maxLevel: 5,
    category: '生命维持 & 百万宜居城',
    desc: '双层防辐射含水夹层测地线透明穹顶群，内置立体气雾水培森林、中央公园与 1 个标准大气压宜居街区。',
    aha: '水层+富氢聚合物穹顶不仅透入灿烂阳光供植物光合产氧，还能有效阻挡银河宇宙射线（GCR）与太阳质子事件。',
    nx: 0.58,
    ny: 0.52,
    color: '#4ade80'
  },
  {
    id: 'solar-megapack',
    code: 'GRID-04',
    name: '吉瓦光伏海与基洛帕核聚变微堆',
    level: 2,
    maxLevel: 5,
    category: '全天候反脆弱能源网',
    desc: '超大规模自清洁追日太阳翼矩阵配 Tesla Megapack 储能墙，沙尘暴期间自动唤醒紧凑型核微堆满额供电。',
    aha: '火星距太阳 1.52 AU，光照强度约为地球 43%；唯有“晴天光伏海制氢制甲烷 + 风暴期核微堆保底”才能确保萨巴蒂尔炼厂零断电。',
    nx: 0.80,
    ny: 0.43,
    color: '#facc15'
  },
  {
    id: 'optimus-hub',
    code: 'BOT-05',
    name: 'Optimus 军团与熔岩管盾构地下城',
    level: 1,
    maxLevel: 5,
    category: '自主机器人 & Boring 地下城',
    desc: '由 Boring 盾构机打通古火山熔岩管天然防辐射拱顶，成千上万台 Optimus 人形机器人 24h 舱外扩建基础设施。',
    aha: '人类宇航员舱外作业（EVA）每小时风险极高；让先遣 Optimus 机器人军团包揽 90% 的搬运、焊接与除尘，是百万移民提速的关键。',
    nx: 0.63,
    ny: 0.74,
    color: '#c084fc'
  },
  {
    id: 'fusion-ice-well',
    code: 'WELL-06',
    name: '帕斯法德深冰热融井与大气增温站',
    level: 1,
    maxLevel: 5,
    category: '深层水冰开采 & 地球化先导',
    desc: '罗德里格斯型热融钻头深入阿卡迪亚平原厚达百米的地下纯水冰川，源源不断供应饮用水、农业水与极冠增温气体。',
    aha: '阿卡迪亚平原（北纬 ~40°）之所以被 SpaceX 选为头号候选着陆场，正是因为它海拔低（大气减速厚）且脚下埋着巨量浅表水冰！',
    nx: 0.34,
    ny: 0.73,
    color: '#22d3ee'
  }
]

const TUBE_EDGES: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [2, 4],
  [0, 5],
  [5, 4],
  [1, 5],
  [3, 4]
]

function buildFacilityDetails(
  f: Omit<MarsFacilityInfo, 'outputText' | 'kv'>,
  lv: number,
  weather: MarsWeather
): Pick<MarsFacilityInfo, 'outputText' | 'kv'> {
  const stormMul = weather === 'dust-storm' ? 0.42 : 1.0
  switch (f.id) {
    case 'starbase-tower':
      return {
        outputText: `窗口周转 ${lv * 16} 艘 · 筷子夹取成功率 ${(95.2 + lv * 0.9).toFixed(1)}%`,
        kv: [
          ['轨道运力', `${lv * 150} 吨/发`],
          ['猛禽推力', '7,590 tf (33台)'],
          ['复飞整备', `${Math.max(4, 22 - lv * 3)} 小时`],
          ['捕获成功率', `${(95.2 + lv * 0.9).toFixed(1)}%`]
        ]
      }
    case 'sabatier-isru':
      return {
        outputText: `日产深冷 CH₄/LOX +${lv * 540} 吨 · 满载可灌满 ${lv * 3} 艘返程星舰`,
        kv: [
          ['日产甲烷/氧', `+${lv * 540} t/Sol`],
          ['氧燃混合比', '3.6 : 1 (LOX/CH₄)'],
          ['深冷储罐温', '-162°C / -183°C'],
          ['催化转化率', `${91 + lv * 1.6}%`]
        ]
      }
    case 'bio-domes':
      return {
        outputText: `宜居承载 ${(lv * 78_000).toLocaleString()} 人 · 水氧循环率 ${(97.5 + lv * 0.4).toFixed(1)}%`,
        kv: [
          ['穹顶人口容量', `${(lv * 78_000).toLocaleString()} 人`],
          ['内部气压', '101.3 kPa (地球级)'],
          ['水培粮食自给', `${Math.min(100, 68 + lv * 8)}%`],
          ['宇宙射线屏蔽', '94.8% (双层水幕)']
        ]
      }
    case 'solar-megapack': {
      const solarGw = Number((lv * 1.6 * stormMul).toFixed(2))
      const fusionGw = Number((lv * 0.9).toFixed(2))
      return {
        outputText: `光伏 ${solarGw} GW + 核微堆 ${fusionGw} GW · 储能 ${lv * 8} GWh`,
        kv: [
          ['追日光伏出力', `${solarGw} GW ${weather === 'dust-storm' ? '(沙暴折减)' : ''}`],
          ['核聚变微堆', `${fusionGw} GW (全天候)`],
          ['Megapack储能', `${lv * 8} GWh`],
          ['电网可用率', '99.992%']
        ]
      }
    }
    case 'optimus-hub':
      return {
        outputText: `在岗 Optimus ${(lv * 2_400).toLocaleString()} 台 · 熔岩管隧道 ${lv * 18} km`,
        kv: [
          ['Optimus 编队', `${(lv * 2_400).toLocaleString()} 台`],
          ['盾构地下城', `${lv * 18} km 拱廊`],
          ['Hyperloop时速', `${620 + lv * 85} km/h`],
          ['舱外替代率', `${84 + lv * 3}%`]
        ]
      }
    default:
      return {
        outputText: `日采纯水 +${lv * 1_150} 吨 · 温室增温气体 +${(lv * 0.55).toFixed(2)}°C`,
        kv: [
          ['冰层钻探深度', `${85 + lv * 45} m`],
          ['日产高纯水', `+${lv * 1_150} t/Sol`],
          ['电解制氧量', `+${lv * 410} t/Sol`],
          ['区域增温贡献', `+${(lv * 0.55).toFixed(2)} °C`]
        ]
      }
  }
}

/**
 * 「🚀 马斯克火星殖民 · 第一性原理与多行星文明史诗（v5.0 游戏化重塑版）」：
 * - 远景奥林帕斯山火山天际线、水手号大峡谷阶梯断崖、火卫一/火卫二双月凌空与火星瑞利橙紫霞光；
 * - 动态天气挑战（晴朗晨曦 / 全球赤色沙尘暴 / 极冠绿紫极光）+ Hyperloop 真空高铁穿梭 + Optimus 机器人巡检军团；
 * - 五章马斯克殖民编年史剧情系统 + 硬核工程 KV 参数 + 第一性原理 Aha 洞察卡片；
 * - Space 实操 Starship 猛禽蓝焰马赫环降落与筷子塔夹取、WASD 驾驶 Cybertruck 采水冰与抢修沙暴信标！
 */
export class MarsColonyRenderer {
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

  private layer: MarsWorldLayer = 'surface'
  private weather: MarsWeather = 'clear'
  private timeSec = 0
  private sol = 462
  private population = 92_400
  private readonly basePopulation = 92_400
  private readonly targetPopulation = 1_000_000
  private ch4Tons = 24_800
  private readonly baseCh4Tons = 24_800
  private persistedBonusPop = 0
  private persistedBonusCh4 = 0
  private sessionBonusPop = 0
  private sessionBonusCh4 = 0
  private starlinkCount = 36
  private beaconsRescued = 0
  private bonusTerraforming = 4
  private manualChapterOverride: number | null = null
  private lastUnlockedChapter = 1

  private facilities: Array<Omit<MarsFacilityInfo, 'outputText' | 'kv'>> = INITIAL_FACILITIES.map((f) => ({
    ...f
  }))
  private selectedFacilityId: string | null = 'starbase-tower'

  private transitShips: TransitShip[] = [
    { t: 0.18, speed: 0.0022, batchSize: 16 },
    { t: 0.54, speed: 0.002, batchSize: 24 },
    { t: 0.83, speed: 0.0021, batchSize: 18 }
  ]

  private starshipAnim: {
    mode: 'descending' | 'caught' | 'launching'
    progress: number
  } | null = null

  private roverNx = 0.48
  private roverNy = 0.60
  private roverVx = 0
  private roverVy = 0
  private roverAngle = 0
  private roverTarget: { nx: number; ny: number } | null = null
  private keys: Record<ManualFlightKey, boolean> = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false
  }

  private iceVeins: IceVein[] = []
  private nextVeinId = 1
  private hyperloopPods: HyperloopPod[] = []
  private optimusWalkers: OptimusWalker[] = []
  private dustStreaks: DustStreak[] = []
  private particles: MarsParticle[] = []
  private roverTracks: Array<{ x: number; y: number; life: number }> = []

  private onHudUpdate?: (snap: MarsHudSnapshot) => void
  private onPlayEvent?: (evt: MarsPlayEvent, detail?: string) => void

  constructor(
    canvas: HTMLCanvasElement,
    opts: {
      onHudUpdate?: (snap: MarsHudSnapshot) => void
      onPlayEvent?: (evt: MarsPlayEvent, detail?: string) => void
    } = {}
  ) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D unavailable')
    this.ctx = ctx
    this.onHudUpdate = opts.onHudUpdate
    this.onPlayEvent = opts.onPlayEvent
    this.initEntities()
    this.resize()
  }

  private initEntities(): void {
    const coords: Array<[number, number]> = [
      [0.13, 0.66],
      [0.47, 0.81],
      [0.74, 0.65],
      [0.88, 0.57],
      [0.29, 0.32],
      [0.68, 0.33]
    ]
    this.iceVeins = coords.map(([nx, ny], i) => ({
      id: this.nextVeinId++,
      nx,
      ny,
      richness: 1 + (i % 3),
      emergency: i === 2
    }))

    this.hyperloopPods = TUBE_EDGES.slice(0, 5).map((_, i) => ({
      edgeIdx: i,
      u: (i * 0.23) % 1,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 0.0065 + (i % 3) * 0.0018
    }))

    this.optimusWalkers = Array.from({ length: 12 }, (_, i) => ({
      edgeIdx: i % TUBE_EDGES.length,
      u: (i * 0.17) % 1,
      speed: 0.0018 + (i % 4) * 0.0005
    }))

    this.dustStreaks = Array.from({ length: 56 }, (_, i) => ({
      x: ((i * 97) % 100) / 100,
      y: ((i * 53) % 100) / 100,
      len: 36 + (i % 5) * 22,
      spd: 0.008 + (i % 4) * 0.004,
      alpha: 0.12 + (i % 4) * 0.07
    }))
  }

  private respawnVein(idx: number): void {
    const seed = this.nextVeinId++
    this.iceVeins[idx] = {
      id: seed,
      nx: 0.11 + ((seed * 0.27) % 0.78),
      ny: 0.30 + ((seed * 0.33) % 0.53),
      richness: 1 + (seed % 3),
      emergency: this.weather === 'dust-storm' && seed % 2 === 0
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

  setLayer(layer: MarsWorldLayer): void {
    if (this.layer === layer) return
    this.layer = layer
    this.onPlayEvent?.(
      'layer-switch',
      layer === 'orbital'
        ? '🌍 已升空至地火霍曼转移轨道与 MarsLink 激光星链星座层'
        : '🏗️ 已俯冲至水手号峡谷北麓 · 阿卡迪亚星舰殖民城沙盘'
    )
    this.pushHud(true)
  }

  toggleLayer(): void {
    this.setLayer(this.layer === 'orbital' ? 'surface' : 'orbital')
  }

  cycleWeather(): void {
    const order: MarsWeather[] = ['clear', 'dust-storm', 'polar-aurora']
    const next = order[(order.indexOf(this.weather) + 1) % order.length]
    this.weather = next
    if (next === 'dust-storm') {
      this.iceVeins.forEach((v, idx) => {
        if (idx % 2 === 0) v.emergency = true
      })
      this.onPlayEvent?.(
        'weather-shift',
        '🌪 全球赤色沙尘暴来袭！光伏骤降 58%，基洛帕核微堆已紧急并网，快驾驶 Cybertruck 抢修高亮覆尘信标！'
      )
    } else if (next === 'polar-aurora') {
      this.onPlayEvent?.(
        'weather-shift',
        '🌌 太阳风激荡火星人工磁层：阿卡迪亚夜空绽放翡翠极光，轨道太赫兹反射镜全功率增温！'
      )
    } else {
      this.onPlayEvent?.('weather-shift', '☀ 沙尘沉降，火星赤色晨曦重现，吉瓦级追日光伏海恢复 100% 满发！')
    }
    this.pushHud(true)
  }

  selectChapter(index: number): void {
    const clamped = Math.max(0, Math.min(MARS_CHAPTERS.length - 1, index))
    this.manualChapterOverride = clamped
    // 若用户点击预览更高纪元，适度推进沙盘演示氛围
    const targetMinPop = MARS_CHAPTERS[clamped].minPop
    if (this.population < targetMinPop) {
      this.population = Math.min(this.targetPopulation, targetMinPop + 15_000)
      this.bonusTerraforming = Math.max(this.bonusTerraforming, clamped * 9)
    }
    this.pushHud(true)
  }

  onWheel(deltaY: number): void {
    if (deltaY < -25 && this.layer === 'orbital') {
      this.setLayer('surface')
    } else if (deltaY > 25 && this.layer === 'surface') {
      this.setLayer('orbital')
    }
  }

  setManualKey(key: ManualFlightKey, pressed: boolean): void {
    this.keys[key] = pressed
    if (pressed && key !== 'boost') {
      this.roverTarget = null
    }
  }

  selectFacility(id: string | null): void {
    this.selectedFacilityId = id
    this.pushHud(true)
  }

  triggerStarshipAction(): void {
    if (this.layer === 'orbital') {
      this.transitShips.push({ t: 0.02, speed: 0.0032, batchSize: 28 })
      this.starlinkCount = Math.min(180, this.starlinkCount + 8)
      this.onPlayEvent?.(
        'starship-launch',
        '🚀 26个月地火窗口开启：地球 LEO 完成 6 次轨道加注，28 艘 Starship 千吨船队齐发奔赴火星！'
      )
      this.pushHud(true)
      return
    }

    if (!this.starshipAnim || this.starshipAnim.mode === 'caught') {
      this.starshipAnim = { mode: 'descending', progress: 0 }
      this.onPlayEvent?.(
        'starship-launch',
        '🔥 Starship S42 腹部拍击减速穿过黑障，3 台海平面猛禽发动机喷出蓝色甲烷马赫环执行筷子塔捕获！'
      )
    } else if (this.starshipAnim.mode === 'descending') {
      this.starshipAnim = { mode: 'launching', progress: 0 }
      this.ch4Tons = Math.max(1500, this.ch4Tons - 1400)
      this.transitShips.push({ t: 0.04, speed: 0.0028, batchSize: 18 })
      this.onPlayEvent?.(
        'starship-launch',
        '🚀 满载火星原位制造的萨巴蒂尔液氧甲烷，返程 Starship 点火冲入霍曼归途！'
      )
    }
    this.pushHud(true)
  }

  applyWorldProgress(save: WorldProgressSave): void {
    if (save.marsFacilityLevels) {
      for (const fac of this.facilities) {
        const savedLv = save.marsFacilityLevels[fac.id]
        if (typeof savedLv === 'number' && Number.isFinite(savedLv)) {
          fac.level = Math.max(fac.level, Math.min(fac.maxLevel, Math.round(savedLv)))
        }
      }
    }
    this.persistedBonusPop = Math.max(0, save.marsColonistsBonus || 0)
    this.persistedBonusCh4 = Math.max(0, save.marsPropellantBonusTons || 0)
    this.population = Math.min(
      this.targetPopulation,
      Math.max(this.population, this.basePopulation + this.sessionBonusPop + this.persistedBonusPop)
    )
    this.ch4Tons = Math.max(this.ch4Tons, this.baseCh4Tons + this.sessionBonusCh4 + this.persistedBonusCh4)
    this.checkChapterUnlock()
    this.pushHud(true)
  }

  upgradeFacility(id?: string): void {
    const targetId = id ?? this.selectedFacilityId ?? 'bio-domes'
    const fac = this.facilities.find((f) => f.id === targetId)
    if (!fac) return
    this.selectedFacilityId = fac.id
    this.manualChapterOverride = null
    if (fac.level < fac.maxLevel) {
      fac.level += 1
      this.sessionBonusPop += 48_000
      this.sessionBonusCh4 += 3200
      this.population = Math.min(this.targetPopulation, this.population + 48_000)
      this.ch4Tons += 3200
      this.bonusTerraforming = Math.min(55, this.bonusTerraforming + 5)
      const { w, h } = this.getUsableArea()
      this.spawnBurst(fac.nx * w, fac.ny * h, fac.color, 24)
      void window.starbridge?.saveMarsFacilityLevel?.(fac.id, fac.level)
      this.onPlayEvent?.('facility-upgrade', `🏗️ ${fac.name} 扩建至 Lv.${fac.level}（已永久写入存档）！产能与移民上限跃升！`)
    } else {
      this.sessionBonusPop += 32_000
      this.population = Math.min(this.targetPopulation, this.population + 32_000)
      this.bonusTerraforming = Math.min(55, this.bonusTerraforming + 3)
      this.onPlayEvent?.('facility-upgrade', `⚡ ${fac.name} 第一性原理极限超频，地球化大气压持续攀升！`)
    }
    this.checkChapterUnlock()
    this.pushHud(true)
  }

  advanceTerraformingMilestone(): void {
    this.manualChapterOverride = null
    this.sol += 65
    this.starlinkCount = Math.min(180, this.starlinkCount + 12)
    this.population = Math.min(this.targetPopulation, this.population + 95_000)
    this.ch4Tons += 5600
    this.bonusTerraforming = Math.min(58, this.bonusTerraforming + 7.5)
    this.checkChapterUnlock()
    this.onPlayEvent?.(
      'facility-upgrade',
      `🌱 极冠太赫兹温升里程碑达成：火星常住公民突破 ${this.population.toLocaleString()} 人！`
    )
    this.pushHud(true)
  }

  private checkChapterUnlock(): void {
    let autoIdx = 0
    for (let i = 0; i < MARS_CHAPTERS.length; i++) {
      if (this.population >= MARS_CHAPTERS[i].minPop) autoIdx = i
    }
    if (autoIdx > this.lastUnlockedChapter) {
      this.lastUnlockedChapter = autoIdx
      const ch = MARS_CHAPTERS[autoIdx]
      this.onPlayEvent?.('chapter-unlock', `📜 火星编年史解锁【${ch.era} · ${ch.title}】！`)
    }
  }

  private getUsableArea(): { w: number; h: number } {
    return {
      w: Math.max(420, this.W - this.rightInset),
      h: this.H
    }
  }

  onClick(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    const { w, h } = this.getUsableArea()

    if (this.layer === 'orbital') {
      const marsX = w * 0.72
      const marsY = h * 0.48
      const marsR = Math.min(w, h) * 0.195
      if (Math.hypot(mx - marsX, my - marsY) <= marsR * 1.18) {
        this.setLayer('surface')
        return 'enter-surface'
      }
      this.triggerStarshipAction()
      return 'launch-wave'
    }

    for (const f of this.facilities) {
      const fx = f.nx * w
      const fy = f.ny * h
      if (Math.hypot(mx - fx, my - fy) <= 48) {
        if (this.selectedFacilityId === f.id) {
          this.upgradeFacility(f.id)
        } else {
          this.selectedFacilityId = f.id
          this.pushHud(true)
        }
        return f.id
      }
    }

    this.roverTarget = {
      nx: Math.max(0.06, Math.min(0.94, mx / w)),
      ny: Math.max(0.27, Math.min(0.86, my / h))
    }
    this.spawnBurst(mx, my, '#fb923c', 10)
    return 'rover-move'
  }

  private spawnBurst(x: number, y: number, color: string, count = 16): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.2
      const spd = 1.5 + (i % 4) * 1.3
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 24 + (i % 8),
        color,
        r: 2.3
      })
    }
  }

  private computeTerraformingPct(): number {
    const levelSum = this.facilities.reduce((acc, f) => acc + f.level, 0)
    const popFrac = (this.population / this.targetPopulation) * 40
    const facFrac = ((levelSum - 10) / 20) * 30
    const satFrac = Math.min(12, this.starlinkCount * 0.08)
    return Math.min(100, Math.max(5, Math.round(popFrac + facFrac + satFrac + this.bonusTerraforming)))
  }

  private resolveCurrentChapter(): MarsChapterInfo {
    if (this.manualChapterOverride !== null) {
      return MARS_CHAPTERS[this.manualChapterOverride] ?? MARS_CHAPTERS[0]
    }
    let idx = 0
    for (let i = 0; i < MARS_CHAPTERS.length; i++) {
      if (this.population >= MARS_CHAPTERS[i].minPop) idx = i
    }
    return MARS_CHAPTERS[idx]
  }

  getSnapshot(): MarsHudSnapshot {
    const tfPct = this.computeTerraformingPct()
    const pressureKpa = Number((0.63 + (tfPct / 100) * 38.5).toFixed(2))
    const tempC = Math.round(-56 + (tfPct / 100) * 70)
    const o2Pct = Number((0.16 + (tfPct / 100) * 19.4).toFixed(1))
    const gridFac = this.facilities.find((f) => f.id === 'solar-megapack')
    const botFac = this.facilities.find((f) => f.id === 'optimus-hub')
    const stormMul = this.weather === 'dust-storm' ? 0.42 : 1.0
    const powerGw = Number((((gridFac?.level ?? 2) * 1.6 * stormMul) + (gridFac?.level ?? 2) * 0.9).toFixed(2))
    const optimusBots = (botFac?.level ?? 1) * 2400

    const mappedFacilities: MarsFacilityInfo[] = this.facilities.map((f) => ({
      ...f,
      ...buildFacilityDetails(f, f.level, this.weather)
    }))
    const selectedFacility = mappedFacilities.find((f) => f.id === this.selectedFacilityId) ?? null
    const chapter = this.resolveCurrentChapter()
    const weatherLabel =
      this.weather === 'dust-storm'
        ? '🌪 全球赤色沙尘暴'
        : this.weather === 'polar-aurora'
          ? '🌌 人工磁层极光夜'
          : '☀ 阿卡迪亚晴朗晨曦'

    return {
      layer: this.layer,
      weather: this.weather,
      weatherLabel,
      sol: Math.floor(this.sol),
      population: Math.floor(this.population),
      targetPopulation: this.targetPopulation,
      pressureKpa,
      tempC,
      o2Pct,
      ch4Tons: Math.floor(this.ch4Tons),
      powerGw,
      starlinkCount: this.starlinkCount,
      shipsInTransit: this.transitShips.reduce((a, s) => a + s.batchSize, 0),
      optimusBots,
      beaconsRescued: this.beaconsRescued,
      terraformingPct: tfPct,
      starshipState: this.starshipAnim ? this.starshipAnim.mode : 'idle',
      chapter,
      chapters: MARS_CHAPTERS,
      narrativeBanner: `${chapter.era}《${chapter.title}》— ${chapter.story}`,
      selectedFacility,
      facilities: mappedFacilities
    }
  }

  private pushHud(force = false): void {
    if (!this.onHudUpdate) return
    const now = performance.now()
    if (!force && now - this.lastHudPushMs < 110) return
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
    this.timeSec += 0.016 * dt
    this.sol += 0.009 * dt

    this.updateSimulation(dt)
    if (this.layer === 'orbital') this.drawOrbitalLayer()
    else this.drawSurfaceLayer()
    this.pushHud(false)
  }

  private updateSimulation(dt: number): void {
    const { w, h } = this.getUsableArea()

    for (let i = this.transitShips.length - 1; i >= 0; i--) {
      const s = this.transitShips[i]
      s.t += s.speed * dt
      if (s.t >= 1) {
        this.population = Math.min(this.targetPopulation, this.population + s.batchSize * 1200)
        this.ch4Tons += s.batchSize * 95
        this.checkChapterUnlock()
        if (this.transitShips.length > 3) this.transitShips.splice(i, 1)
        else s.t = 0.01
      }
    }

    for (const pod of this.hyperloopPods) {
      pod.u += pod.speed * pod.dir * dt
      if (pod.u >= 1) {
        pod.u = 1
        pod.dir = -1
      } else if (pod.u <= 0) {
        pod.u = 0
        pod.dir = 1
      }
    }
    for (const bot of this.optimusWalkers) {
      bot.u = (bot.u + bot.speed * dt) % 1
    }

    if (this.weather === 'dust-storm') {
      for (const ds of this.dustStreaks) {
        ds.x += ds.spd * dt
        ds.y += ds.spd * 0.24 * dt
        if (ds.x > 1.08) ds.x = -0.08
        if (ds.y > 1.05) ds.y = 0.05
      }
    }

    if (this.starshipAnim) {
      const pad = this.facilities[0]
      const px = pad.nx * w + 2
      if (this.starshipAnim.mode === 'descending') {
        this.starshipAnim.progress += 0.009 * dt
        const py = pad.ny * h - 18 - (1 - this.starshipAnim.progress) * 215
        if (this.starshipAnim.progress > 0.28) {
          this.particles.push({
            x: px + (Math.random() - 0.5) * 7,
            y: py + 24,
            vx: (Math.random() - 0.5) * 2.2,
            vy: 2.5 + Math.random() * 1.9,
            life: 0,
            maxLife: 15,
            color: Math.random() > 0.42 ? '#60a5fa' : '#fb923c',
            r: 2.9
          })
        }
        if (this.starshipAnim.progress >= 1) {
          this.starshipAnim = { mode: 'caught', progress: 1 }
          this.population = Math.min(this.targetPopulation, this.population + 16_000)
          this.checkChapterUnlock()
          this.spawnBurst(pad.nx * w, pad.ny * h, '#fb923c', 24)
          this.onPlayEvent?.(
            'starship-catch',
            '🥢 Mechazilla 筷子机械臂毫米级凌空夹住 Starship！1.6 万新公民与百吨晶片算力舱顺利入港！'
          )
          this.pushHud(true)
        }
      } else if (this.starshipAnim.mode === 'launching') {
        this.starshipAnim.progress += 0.011 * dt
        const py = pad.ny * h - 18 - this.starshipAnim.progress * 265
        this.particles.push({
          x: px + (Math.random() - 0.5) * 9,
          y: py + 28,
          vx: (Math.random() - 0.5) * 2.6,
          vy: 3.3,
          life: 0,
          maxLife: 16,
          color: Math.random() > 0.5 ? '#38bdf8' : '#fb923c',
          r: 3.2
        })
        if (this.starshipAnim.progress >= 1) {
          this.starshipAnim = null
        }
      }
    }

    if (this.layer === 'surface') {
      const spd = this.keys.boost ? 0.0048 : 0.003
      let ax = 0
      let ay = 0
      if (this.keys.left) ax -= spd
      if (this.keys.right) ax += spd
      if (this.keys.up) ay -= spd
      if (this.keys.down) ay += spd

      if (ax !== 0 || ay !== 0) {
        this.roverVx = ax
        this.roverVy = ay
      } else if (this.roverTarget) {
        const dx = this.roverTarget.nx - this.roverNx
        const dy = this.roverTarget.ny - this.roverNy
        const dist = Math.hypot(dx, dy)
        if (dist < 0.012) {
          this.roverTarget = null
          this.roverVx = 0
          this.roverVy = 0
        } else {
          this.roverVx = (dx / dist) * 0.0028
          this.roverVy = (dy / dist) * 0.0028
        }
      } else {
        this.roverVx *= 0.84
        this.roverVy *= 0.84
      }

      this.roverNx = Math.max(0.06, Math.min(0.94, this.roverNx + this.roverVx * dt))
      this.roverNy = Math.max(0.27, Math.min(0.85, this.roverNy + this.roverVy * dt))
      const speedMag = Math.hypot(this.roverVx, this.roverVy)
      if (speedMag > 0.0003) {
        this.roverAngle = Math.atan2(this.roverVy * h, this.roverVx * w)
        if (Math.random() < 0.45) {
          this.roverTracks.push({
            x: this.roverNx * w - Math.cos(this.roverAngle) * 12,
            y: this.roverNy * h - Math.sin(this.roverAngle) * 12,
            life: 0
          })
          if (this.roverTracks.length > 55) this.roverTracks.shift()
        }
      }

      for (let i = 0; i < this.iceVeins.length; i++) {
        const v = this.iceVeins[i]
        if (Math.hypot((v.nx - this.roverNx) * w, (v.ny - this.roverNy) * h) <= 32) {
          const isRescue = Boolean(v.emergency)
          this.ch4Tons += v.richness * (isRescue ? 1300 : 720)
          if (isRescue) this.beaconsRescued += 1
          this.bonusTerraforming = Math.min(58, this.bonusTerraforming + (isRescue ? 2.2 : 1.2))
          this.spawnBurst(v.nx * w, v.ny * h, isRescue ? '#facc15' : '#38bdf8', 18)
          this.respawnVein(i)
          this.onPlayEvent?.('ice-mined')
          this.pushHud(true)
        }
      }
    }

    for (let i = this.roverTracks.length - 1; i >= 0; i--) {
      this.roverTracks[i].life += dt
      if (this.roverTracks[i].life > 120) this.roverTracks.splice(i, 1)
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.life += dt
      if (p.life >= p.maxLife) this.particles.splice(i, 1)
    }
  }

  private drawOrbitalLayer(): void {
    const ctx = this.ctx
    const { w, h } = this.getUsableArea()

    const bg = ctx.createRadialGradient(w * 0.71, h * 0.48, 30, w * 0.5, h * 0.5, Math.max(this.W, this.H) * 0.85)
    bg.addColorStop(0, '#361308')
    bg.addColorStop(0.45, '#150807')
    bg.addColorStop(1, '#060408')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, this.W, this.H)

    // 银河红移尘埃星带 + 繁星
    for (let i = 0; i < 135; i++) {
      const sx = ((i * 173.7) % 1) * this.W
      const sy = ((i * 293.3) % 1) * this.H
      ctx.fillStyle = i % 4 === 0 ? 'rgba(251,146,60,0.72)' : 'rgba(241,245,249,0.52)'
      const sz = i % 7 === 0 ? 2.1 : 1.3
      ctx.fillRect(sx, sy, sz, sz)
    }

    const earthX = w * 0.15
    const earthY = h * 0.71
    const earthR = Math.min(w, h) * 0.078
    const marsX = w * 0.71
    const marsY = h * 0.47
    const marsR = Math.min(w, h) * 0.195
    const ctrlX = w * 0.41
    const ctrlY = h * 0.13

    // 1. 地球 + LEO 轨道推进剂加注母港 + 月球伴星
    const eHalo = ctx.createRadialGradient(earthX, earthY, earthR * 0.85, earthX, earthY, earthR * 1.45)
    eHalo.addColorStop(0, 'rgba(56, 189, 248, 0.35)')
    eHalo.addColorStop(1, 'rgba(56, 189, 248, 0)')
    ctx.fillStyle = eHalo
    ctx.beginPath()
    ctx.arc(earthX, earthY, earthR * 1.45, 0, Math.PI * 2)
    ctx.fill()

    const eGrad = ctx.createRadialGradient(earthX - earthR * 0.3, earthY - earthR * 0.3, 4, earthX, earthY, earthR)
    eGrad.addColorStop(0, '#7dd3fc')
    eGrad.addColorStop(0.55, '#2563eb')
    eGrad.addColorStop(1, '#09152e')
    ctx.fillStyle = eGrad
    ctx.beginPath()
    ctx.arc(earthX, earthY, earthR, 0, Math.PI * 2)
    ctx.fill()

    // LEO 轨道加注油轮环
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)'
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.arc(earthX, earthY, earthR * 1.36, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])

    const tankerAng = this.timeSec * 0.9
    ctx.fillStyle = '#f8fafc'
    ctx.beginPath()
    ctx.arc(
      earthX + Math.cos(tankerAng) * earthR * 1.36,
      earthY + Math.sin(tankerAng) * earthR * 1.36,
      3.2,
      0,
      Math.PI * 2
    )
    ctx.fill()

    ctx.fillStyle = '#fed7aa'
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('🌍 地球 LEO · 6次在轨低温加注港', earthX, earthY + earthR + 24)

    // 2. 地火霍曼椭圆转移走廊 & MarsLink 深空激光中继束
    ctx.save()
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)'
    ctx.lineWidth = 1.2
    ctx.setLineDash([3, 6])
    ctx.beginPath()
    ctx.moveTo(earthX + earthR, earthY - 6)
    ctx.lineTo(marsX - marsR, marsY + 12)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(251, 146, 60, 0.58)'
    ctx.lineWidth = 2.4
    ctx.setLineDash([9, 6])
    ctx.beginPath()
    ctx.moveTo(earthX, earthY - earthR)
    ctx.quadraticCurveTo(ctrlX, ctrlY, marsX - marsR * 0.92, marsY)
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = 'rgba(254, 215, 170, 0.78)'
    ctx.font = '11px "Microsoft YaHei", sans-serif'
    ctx.fillText('⟡ 26个月霍曼发射窗口 · 约2.1亿km · 单程航行 150~180 天', w * 0.41, h * 0.23)

    for (const s of this.transitShips) {
      const mt = 1 - s.t
      const sx = mt * mt * earthX + 2 * mt * s.t * ctrlX + s.t * s.t * (marsX - marsR * 0.92)
      const sy = mt * mt * (earthY - earthR) + 2 * mt * s.t * ctrlY + s.t * s.t * marsY
      const dx = 2 * mt * (ctrlX - earthX) + 2 * s.t * (marsX - marsR * 0.92 - ctrlX)
      const dy = 2 * mt * (ctrlY - (earthY - earthR)) + 2 * s.t * (marsY - ctrlY)
      const ang = Math.atan2(dy, dx)

      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(ang)
      ctx.fillStyle = '#60a5fa'
      ctx.beginPath()
      ctx.moveTo(-16, -3.2)
      ctx.lineTo(-4, 0)
      ctx.lineTo(-16, 3.2)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = '#f1f5f9'
      ctx.strokeStyle = '#fb923c'
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.moveTo(13, 0)
      ctx.lineTo(-4, -4.8)
      ctx.lineTo(-6, 0)
      ctx.lineTo(-4, 4.8)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()

      ctx.fillStyle = '#ffedd5'
      ctx.font = 'bold 10.5px "Cascadia Code", Consolas, monospace'
      ctx.textAlign = 'center'
      ctx.fillText(`🚀×${s.batchSize}艘`, sx, sy - 12)
    }

    // 3. 高细节火星 3D 球体（奥林帕斯火山口 + 水手号大裂谷 + 南北极冰冠 + 地球化海洋绿洲 + 火卫一/二）
    const tfPct = this.computeTerraformingPct()
    const mGrad = ctx.createRadialGradient(
      marsX - marsR * 0.34,
      marsY - marsR * 0.32,
      marsR * 0.08,
      marsX,
      marsY,
      marsR
    )
    mGrad.addColorStop(0, '#fb923c')
    mGrad.addColorStop(0.42, '#ea580c')
    mGrad.addColorStop(0.78, '#9a3412')
    mGrad.addColorStop(1, '#290c06')
    ctx.fillStyle = mGrad
    ctx.beginPath()
    ctx.arc(marsX, marsY, marsR, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.beginPath()
    ctx.arc(marsX, marsY, marsR, 0, Math.PI * 2)
    ctx.clip()

    const drift = Math.sin(this.timeSec * 0.25) * 22
    // 水手号大峡谷 (4,000km 巨型伤疤)
    ctx.strokeStyle = 'rgba(58, 16, 6, 0.68)'
    ctx.lineWidth = 9
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(marsX - marsR * 0.55 + drift, marsY + marsR * 0.14)
    ctx.quadraticCurveTo(marsX + drift, marsY + marsR * 0.24, marsX + marsR * 0.48 + drift, marsY + marsR * 0.06)
    ctx.stroke()

    // 奥林帕斯山巨型盾状火山环
    ctx.strokeStyle = 'rgba(254, 215, 170, 0.35)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(marsX - marsR * 0.34 + drift * 0.8, marsY - marsR * 0.18, marsR * 0.14, 0, Math.PI * 2)
    ctx.stroke()

    // 随地球化进度扩张的北方古海洋与翡翠植被带
    if (tfPct > 12) {
      ctx.fillStyle = `rgba(56, 189, 248, ${Math.min(0.46, (tfPct - 12) * 0.0055).toFixed(2)})`
      ctx.beginPath()
      ctx.ellipse(marsX, marsY - marsR * 0.58, marsR * 0.72, marsR * 0.26, 0, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = `rgba(74, 222, 128, ${Math.min(0.44, (tfPct - 12) * 0.005).toFixed(2)})`
      ctx.beginPath()
      ctx.ellipse(marsX - marsR * 0.16 + drift * 0.5, marsY - marsR * 0.22, marsR * 0.4, marsR * 0.18, -0.25, 0, Math.PI * 2)
      ctx.fill()
    }

    // 北极纯水与干冰极冠
    ctx.fillStyle = 'rgba(248, 250, 252, 0.82)'
    ctx.beginPath()
    ctx.ellipse(marsX, marsY - marsR * 0.9, marsR * 0.46, marsR * 0.13, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // 大气瑞利辉光 + 极光环
    ctx.strokeStyle =
      this.weather === 'polar-aurora'
        ? 'rgba(52, 211, 153, 0.62)'
        : tfPct > 42
          ? 'rgba(96, 165, 250, 0.55)'
          : 'rgba(251, 146, 60, 0.45)'
    ctx.lineWidth = 5 + (tfPct / 100) * 5
    ctx.beginPath()
    ctx.arc(marsX, marsY, marsR + 3, 0, Math.PI * 2)
    ctx.stroke()

    // 环火 MarsLink 星链网 + 火卫一 Phobos / 火卫二 Deimos
    const shownSats = Math.min(32, Math.max(10, Math.round(this.starlinkCount / 3)))
    for (let i = 0; i < shownSats; i++) {
      const ang = (i / shownSats) * Math.PI * 2 + this.timeSec * 0.55
      const tilt = i % 2 === 0 ? 0.42 : -0.36
      const ox = Math.cos(ang) * marsR * 1.32
      const oy = Math.sin(ang) * marsR * 0.52
      const sx = marsX + ox * Math.cos(tilt) - oy * Math.sin(tilt)
      const sy = marsY + ox * Math.sin(tilt) + oy * Math.cos(tilt)
      ctx.fillStyle = i % 3 === 0 ? '#fb923c' : '#38bdf8'
      ctx.beginPath()
      ctx.arc(sx, sy, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }

    const phobosAng = this.timeSec * 0.35
    const px = marsX + Math.cos(phobosAng) * marsR * 1.56
    const py = marsY + Math.sin(phobosAng) * marsR * 0.68
    ctx.fillStyle = '#cbd5e1'
    ctx.beginPath()
    ctx.ellipse(px, py, 6, 4.2, phobosAng, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#cbd5e1'
    ctx.font = '10px "Microsoft YaHei", sans-serif'
    ctx.fillText('火卫一 Phobos', px, py - 9)

    // 阿卡迪亚城市夜间灯火群与着陆准星
    const pinX = marsX - marsR * 0.22
    const pinY = marsY - marsR * 0.25
    ctx.fillStyle = '#fef08a'
    for (const [dx, dy] of [
      [0, 0],
      [7, 4],
      [-6, 5],
      [4, -6]
    ]) {
      ctx.fillRect(pinX + dx, pinY + dy, 2, 2)
    }
    ctx.strokeStyle = '#4ade80'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(pinX, pinY, 11 + Math.sin(this.timeSec * 4) * 3, 0, Math.PI * 2)
    ctx.stroke()

    ctx.fillStyle = '#fff3e8'
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'
    ctx.fillText('🎯 阿卡迪亚星舰首府（点击球体俯冲进入 2.5D 殖民城沙盘）', marsX, marsY + marsR + 30)
  }

  private drawSurfaceLayer(): void {
    const ctx = this.ctx
    const { w, h } = this.getUsableArea()
    const horizonY = Math.round(h * 0.235)

    // 1. 火星瑞利散射橙紫苍穹 + 双卫星凌空 + 极光/轨道反射镜
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY)
    if (this.weather === 'polar-aurora') {
      sky.addColorStop(0, '#071318')
      sky.addColorStop(0.55, '#132a2e')
      sky.addColorStop(1, '#4c2214')
    } else if (this.weather === 'dust-storm') {
      sky.addColorStop(0, '#3b180c')
      sky.addColorStop(0.6, '#6b2c14')
      sky.addColorStop(1, '#9a421c')
    } else {
      sky.addColorStop(0, '#120912')
      sky.addColorStop(0.52, '#341512')
      sky.addColorStop(1, '#7c3218')
    }
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, this.W, horizonY + 4)

    // 天空星点与近火轨道反光镜
    if (this.weather !== 'dust-storm') {
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 197.3) % 1) * w
        const sy = ((i * 89.1) % 1) * (horizonY * 0.72)
        ctx.fillStyle = i % 6 === 0 ? 'rgba(253, 224, 71, 0.75)' : 'rgba(241, 245, 249, 0.45)'
        ctx.fillRect(sx, sy, 1.5, 1.5)
      }
    }

    // 极光光幕
    if (this.weather === 'polar-aurora') {
      for (let b = 0; b < 3; b++) {
        const ay = horizonY * (0.3 + b * 0.16)
        const ag = ctx.createLinearGradient(0, ay - 22, 0, ay + 24)
        ag.addColorStop(0, 'rgba(52, 211, 153, 0)')
        ag.addColorStop(0.5, `rgba(52, 211, 153, ${0.18 - b * 0.04})`)
        ag.addColorStop(1, 'rgba(168, 85, 247, 0)')
        ctx.fillStyle = ag
        ctx.beginPath()
        ctx.moveTo(0, ay)
        for (let x = 0; x <= w; x += 60) {
          ctx.lineTo(x, ay + Math.sin(x * 0.008 + this.timeSec * 1.3 + b) * 14)
        }
        ctx.lineTo(w, ay + 34)
        ctx.lineTo(0, ay + 34)
        ctx.closePath()
        ctx.fill()
      }
    }

    // 火星远方小太阳落日辉光 + 火卫一剪影
    const sunX = w * 0.76
    const sunY = horizonY * 0.56
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 68)
    sunGlow.addColorStop(0, 'rgba(255, 247, 237, 0.95)')
    sunGlow.addColorStop(0.35, 'rgba(251, 146, 60, 0.42)')
    sunGlow.addColorStop(1, 'rgba(251, 146, 60, 0)')
    ctx.fillStyle = sunGlow
    ctx.beginPath()
    ctx.arc(sunX, sunY, 68, 0, Math.PI * 2)
    ctx.fill()

    // 远景：21.9km 奥林帕斯盾状巨型火山 + 水手号峡谷层叠赤岩山脉天际线
    ctx.fillStyle = '#2d110a'
    ctx.beginPath()
    ctx.moveTo(0, horizonY)
    ctx.lineTo(w * 0.08, horizonY - 18)
    ctx.lineTo(w * 0.22, horizonY - 54) // 奥林帕斯宽阔火山台地
    ctx.lineTo(w * 0.27, horizonY - 58)
    ctx.lineTo(w * 0.42, horizonY - 20)
    ctx.lineTo(w * 0.56, horizonY - 34)
    ctx.lineTo(w * 0.71, horizonY - 16)
    ctx.lineTo(w * 0.88, horizonY - 42)
    ctx.lineTo(this.W, horizonY - 14)
    ctx.lineTo(this.W, horizonY + 6)
    ctx.lineTo(0, horizonY + 6)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = 'rgba(254, 215, 170, 0.42)'
    ctx.font = '10px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('▲ 奥林帕斯山 Olympus Mons (21.9km)', w * 0.245, horizonY - 63)

    // 2. 阿卡迪亚赤铁矿平原立体地表 + 水手号峡谷断崖带 + 裸露冰川层
    const ground = ctx.createLinearGradient(0, horizonY, 0, this.H)
    ground.addColorStop(0, '#4a1d10')
    ground.addColorStop(0.38, '#33130b')
    ground.addColorStop(0.82, '#1f0b07')
    ground.addColorStop(1, '#120604')
    ctx.fillStyle = ground
    ctx.fillRect(0, horizonY, this.W, this.H - horizonY)

    // 2.5D 透视经纬测绘线（自地平线发散，营造纵深立体感）
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.08)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = -6; i <= 12; i++) {
      const topX = w * 0.5 + (i - 3) * 85
      const botX = w * 0.5 + (i - 3) * 230
      ctx.moveTo(topX, horizonY)
      ctx.lineTo(botX, this.H)
    }
    for (let r = 1; r <= 7; r++) {
      const t = Math.pow(r / 7, 1.45)
      const gy = horizonY + t * (this.H - horizonY)
      ctx.moveTo(0, gy)
      ctx.lineTo(this.W, gy)
    }
    ctx.stroke()

    // 阿卡迪亚浅表蓝色冰川裂隙带 & 水手号峡谷阶梯等高线
    ctx.save()
    ctx.fillStyle = 'rgba(56, 189, 248, 0.09)'
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(w * 0.08, h * 0.72)
    ctx.quadraticCurveTo(w * 0.26, h * 0.65, w * 0.44, h * 0.79)
    ctx.quadraticCurveTo(w * 0.28, h * 0.85, w * 0.08, h * 0.72)
    ctx.fill()
    ctx.stroke()

    // 立体阴影陨石坑群
    for (const [cxN, cyN, cr] of [
      [0.11, 0.38, 42],
      [0.88, 0.74, 56],
      [0.72, 0.31, 30],
      [0.48, 0.63, 26]
    ]) {
      const cxp = cxN * w
      const cyp = cyN * h
      const cGrad = ctx.createRadialGradient(cxp + cr * 0.22, cyp + cr * 0.2, 4, cxp, cyp, cr)
      cGrad.addColorStop(0, 'rgba(15, 5, 3, 0.55)')
      cGrad.addColorStop(0.8, 'rgba(68, 24, 12, 0.25)')
      cGrad.addColorStop(1, 'rgba(251, 146, 60, 0.22)')
      ctx.fillStyle = cGrad
      ctx.beginPath()
      ctx.ellipse(cxp, cyp, cr, cr * 0.62, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // 3. Cybertruck 历史车辙印
    for (const tr of this.roverTracks) {
      ctx.fillStyle = `rgba(251, 146, 60, ${Math.max(0, 0.24 - tr.life * 0.002).toFixed(2)})`
      ctx.fillRect(tr.x - 1.5, tr.y - 1.5, 3, 3)
    }

    // 4. Mars Hyperloop 真空磁浮高铁管网 + 穿梭胶囊列车 + Optimus 人形机器人施工队
    for (let idx = 0; idx < TUBE_EDGES.length; idx++) {
      const [ia, ib] = TUBE_EDGES[idx]
      const a = this.facilities[ia]
      const b = this.facilities[ib]
      const x1 = a.nx * w
      const y1 = a.ny * h
      const x2 = b.nx * w
      const y2 = b.ny * h

      ctx.strokeStyle = 'rgba(203, 213, 225, 0.26)'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()

      ctx.strokeStyle = idx < 4 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(251, 146, 60, 0.45)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }

    // Hyperloop 银色磁浮胶囊
    for (const pod of this.hyperloopPods) {
      const [ia, ib] = TUBE_EDGES[pod.edgeIdx]
      const a = this.facilities[ia]
      const b = this.facilities[ib]
      const px = (a.nx + (b.nx - a.nx) * pod.u) * w
      const py = (a.ny + (b.ny - a.ny) * pod.u) * h
      const ang = Math.atan2((b.ny - a.ny) * h, (b.nx - a.nx) * w)
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(ang)
      ctx.fillStyle = '#f8fafc'
      ctx.shadowColor = '#38bdf8'
      ctx.shadowBlur = 8
      ctx.fillRect(-7, -2.2, 14, 4.4)
      ctx.restore()
    }

    // Optimus 人形机器人行走光点
    for (const bot of this.optimusWalkers) {
      const [ia, ib] = TUBE_EDGES[bot.edgeIdx]
      const a = this.facilities[ia]
      const b = this.facilities[ib]
      const bx = (a.nx + (b.nx - a.nx) * bot.u) * w
      const by = (a.ny + (b.ny - a.ny) * bot.u) * h + 5
      ctx.fillStyle = '#e9d5ff'
      ctx.beginPath()
      ctx.arc(bx, by, 2.5, 0, Math.PI * 2)
      ctx.fill()
    }

    // 5. 水冰矿脉与沙尘暴抢修信标
    for (const v of this.iceVeins) {
      const vx = v.nx * w
      const vy = v.ny * h
      ctx.save()
      ctx.translate(vx, vy)
      const isEmg = Boolean(v.emergency)
      if (isEmg) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)'
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.arc(0, 0, 18 + Math.sin(this.timeSec * 6) * 4, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = isEmg ? 'rgba(250, 204, 21, 0.32)' : 'rgba(56, 189, 248, 0.3)'
      ctx.strokeStyle = isEmg ? '#facc15' : '#38bdf8'
      ctx.lineWidth = 1.7
      ctx.beginPath()
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2
        const rr = (11 + v.richness * 2.5) * (k % 2 === 0 ? 1 : 0.62)
        if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = isEmg ? '#fef08a' : '#bae6fd'
      ctx.font = 'bold 10px "Microsoft YaHei", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(isEmg ? `⚡ 抢修信标 +${v.richness * 1300}t` : `❄ 水冰晶脉×${v.richness}`, 0, 24)
      ctx.restore()
    }

    // 6. 6 大高精度马斯克殖民建筑群绘制
    for (const f of this.facilities) {
      const fx = f.nx * w
      const fy = f.ny * h
      const selected = this.selectedFacilityId === f.id
      const baseR = 28 + f.level * 2.8

      ctx.save()
      if (selected) {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)'
        ctx.setLineDash([5, 4])
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.arc(fx, fy, baseR + 10, this.timeSec, this.timeSec + Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
      }

      if (f.id === 'bio-domes') {
        for (const [dx, dy, dr] of [
          [-baseR * 0.92, 10, baseR * 0.56],
          [baseR * 0.92, 10, baseR * 0.56],
          [0, -baseR * 0.72, baseR * 0.48],
          [0, 0, baseR]
        ]) {
          const dGrad = ctx.createRadialGradient(fx + dx - 5, fy + dy - 5, 3, fx + dx, fy + dy, dr)
          dGrad.addColorStop(0, 'rgba(134, 239, 172, 0.75)')
          dGrad.addColorStop(0.65, 'rgba(22, 101, 52, 0.82)')
          dGrad.addColorStop(1, 'rgba(10, 42, 26, 0.92)')
          ctx.fillStyle = dGrad
          ctx.strokeStyle = selected ? '#ffffff' : '#4ade80'
          ctx.lineWidth = selected ? 2.4 : 1.5
          ctx.beginPath()
          ctx.arc(fx + dx, fy + dy, dr, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        }
        // 测地线三角网格线
        ctx.strokeStyle = 'rgba(220, 252, 231, 0.28)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(fx - baseR * 0.7, fy)
        ctx.lineTo(fx + baseR * 0.7, fy)
        ctx.moveTo(fx, fy - baseR * 0.7)
        ctx.lineTo(fx, fy + baseR * 0.7)
        ctx.stroke()
      } else if (f.id === 'solar-megapack') {
        // 追日光伏矩阵 + Megapack 储能墙 + 核聚变微堆蓝环
        const dim = this.weather === 'dust-storm' ? 0.55 : 1
        ctx.fillStyle = `rgba(30, 58, 138, ${dim})`
        ctx.strokeStyle = selected ? '#facc15' : '#60a5fa'
        ctx.lineWidth = 1.4
        for (let r = -1; r <= 1; r++) {
          ctx.fillRect(fx - 36, fy + r * 13 - 5, 44, 9)
          ctx.strokeRect(fx - 36, fy + r * 13 - 5, 44, 9)
        }
        ctx.fillStyle = '#f8fafc'
        ctx.fillRect(fx + 12, fy - 18, 9, 36)
        // 核聚变微堆核心（沙暴时高亮闪耀）
        ctx.strokeStyle = this.weather === 'dust-storm' ? '#38bdf8' : 'rgba(56,189,248,0.65)'
        ctx.fillStyle = this.weather === 'dust-storm' ? 'rgba(56,189,248,0.48)' : 'rgba(14,116,144,0.35)'
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.arc(fx + 32, fy, 11, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      } else if (f.id === 'sabatier-isru') {
        // 四座不锈钢深冷球罐 + 催化分馏塔
        ctx.fillStyle = 'rgba(22, 16, 22, 0.92)'
        ctx.strokeStyle = selected ? '#ffffff' : '#38bdf8'
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.arc(fx, fy, baseR, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        for (const [tx, ty] of [
          [-11, -9],
          [11, -9],
          [-11, 10],
          [11, 10]
        ]) {
          const sg = ctx.createRadialGradient(fx + tx - 2, fy + ty - 2, 1, fx + tx, fy + ty, 8.5)
          sg.addColorStop(0, '#f8fafc')
          sg.addColorStop(1, '#0284c7')
          ctx.fillStyle = sg
          ctx.beginPath()
          ctx.arc(fx + tx, fy + ty, 8.5, 0, Math.PI * 2)
          ctx.fill()
        }
      } else if (f.id === 'starbase-tower') {
        ctx.fillStyle = 'rgba(30, 15, 11, 0.94)'
        ctx.strokeStyle = selected ? '#fff3e8' : '#fb923c'
        ctx.lineWidth = selected ? 2.5 : 1.7
        ctx.beginPath()
        ctx.arc(fx, fy, baseR, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()

        // 导流槽与冷媒储罐 + Mechazilla 桁架塔 + 筷子夹臂
        ctx.fillStyle = '#e2e8f0'
        ctx.fillRect(fx - 20, fy - 42, 8, 50)
        ctx.strokeStyle = '#64748b'
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let ty = fy - 38; ty < fy + 4; ty += 8) {
          ctx.moveTo(fx - 20, ty)
          ctx.lineTo(fx - 12, ty + 6)
        }
        ctx.stroke()

        ctx.strokeStyle = '#fb923c'
        ctx.lineWidth = 2.6
        const chopSpread =
          this.starshipAnim?.mode === 'descending' && this.starshipAnim.progress < 0.92 ? 13 : 4
        ctx.beginPath()
        ctx.moveTo(fx - 12, fy - 22)
        ctx.lineTo(fx + 10, fy - 22 - chopSpread)
        ctx.moveTo(fx - 12, fy - 18)
        ctx.lineTo(fx + 10, fy - 18 + chopSpread)
        ctx.stroke()
      } else {
        ctx.fillStyle = 'rgba(26, 13, 12, 0.94)'
        ctx.strokeStyle = selected ? '#ffffff' : f.color
        ctx.lineWidth = selected ? 2.5 : 1.8
        ctx.beginPath()
        for (let k = 0; k < 6; k++) {
          const ka = (k / 6) * Math.PI * 2
          const px = fx + Math.cos(ka) * baseR
          const py = fy + Math.sin(ka) * baseR
          if (k === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.fill()
        ctx.stroke()

        // 内部动态旋转钻头 / 熔岩管拱门标识
        ctx.strokeStyle = f.color
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(fx, fy, baseR * 0.48, this.timeSec * 2, this.timeSec * 2 + Math.PI * 1.35)
        ctx.stroke()
      }

      const tag = `${f.code} ${f.name.split(' · ')[1] ?? f.name} [Lv.${f.level}]`
      ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif'
      ctx.textAlign = 'center'
      const tw = ctx.measureText(tag).width + 16
      ctx.fillStyle = 'rgba(16, 7, 5, 0.93)'
      ctx.fillRect(fx - tw / 2, fy + baseR + 7, tw, 19)
      ctx.strokeStyle = selected ? '#fb923c' : 'rgba(251, 146, 60, 0.42)'
      ctx.lineWidth = 1
      ctx.strokeRect(fx - tw / 2, fy + baseR + 7, tw, 19)
      ctx.fillStyle = '#fff3e8'
      ctx.fillText(tag, fx, fy + baseR + 20)
      ctx.restore()
    }

    // 7. Starship S42 实体飞船 + 蓝色甲烷马赫环尾焰
    const pad = this.facilities[0]
    const shipX = pad.nx * w + 2
    let shipY = pad.ny * h - 18
    const firing =
      this.starshipAnim?.mode === 'descending' || this.starshipAnim?.mode === 'launching'
    if (this.starshipAnim?.mode === 'descending') {
      shipY = pad.ny * h - 18 - (1 - this.starshipAnim.progress) * 215
    } else if (this.starshipAnim?.mode === 'launching') {
      shipY = pad.ny * h - 18 - this.starshipAnim.progress * 265
    }
    this.drawStarshipRocket(shipX, shipY, firing)

    for (const p of this.particles) {
      ctx.save()
      ctx.fillStyle = p.color
      ctx.globalAlpha = 1 - p.life / p.maxLife
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // 8. 地表可驾驶不锈钢 Cybertruck 火星勘探车
    this.drawCybertruckRover(this.roverNx * w, this.roverNy * h)

    // 9. 全球沙尘暴前景粒子幕布
    if (this.weather === 'dust-storm') {
      ctx.save()
      ctx.fillStyle = 'rgba(194, 65, 12, 0.14)'
      ctx.fillRect(0, 0, this.W, this.H)
      ctx.lineWidth = 1.6
      for (const ds of this.dustStreaks) {
        ctx.strokeStyle = `rgba(253, 186, 116, ${ds.alpha})`
        const sx = ds.x * this.W
        const sy = ds.y * this.H
        ctx.beginPath()
        ctx.moveTo(sx, sy)
        ctx.lineTo(sx + ds.len, sy + ds.len * 0.24)
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  private drawStarshipRocket(x: number, y: number, firing: boolean): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)

    if (firing) {
      // 猛禽液氧甲烷标志性蓝紫马赫环尾焰
      const plume = ctx.createLinearGradient(0, 16, 0, 56)
      plume.addColorStop(0, '#ffffff')
      plume.addColorStop(0.3, '#60a5fa')
      plume.addColorStop(0.7, '#fb923c')
      plume.addColorStop(1, 'rgba(251, 146, 60, 0)')
      ctx.fillStyle = plume
      ctx.beginPath()
      ctx.moveTo(-5, 16)
      ctx.lineTo(5, 16)
      ctx.lineTo(0, 54 + Math.sin(this.timeSec * 35) * 6)
      ctx.closePath()
      ctx.fill()
    }

    ctx.fillStyle = '#1e293b'
    ctx.beginPath()
    ctx.moveTo(-9, 10)
    ctx.lineTo(-15, 18)
    ctx.lineTo(15, 18)
    ctx.lineTo(9, 10)
    ctx.closePath()
    ctx.fill()

    const hull = ctx.createLinearGradient(-7, 0, 7, 0)
    hull.addColorStop(0, '#94a3b8')
    hull.addColorStop(0.45, '#f8fafc')
    hull.addColorStop(1, '#334155')
    ctx.fillStyle = hull
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, -26)
    ctx.quadraticCurveTo(7.5, -14, 7.5, 16)
    ctx.lineTo(-7.5, 16)
    ctx.quadraticCurveTo(-7.5, -14, 0, -26)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  private drawCybertruckRover(x: number, y: number): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(this.roverAngle)

    const beam = ctx.createLinearGradient(12, 0, 68, 0)
    beam.addColorStop(0, 'rgba(254, 240, 138, 0.42)')
    beam.addColorStop(1, 'rgba(254, 240, 138, 0)')
    ctx.fillStyle = beam
    ctx.beginPath()
    ctx.moveTo(12, -3)
    ctx.lineTo(68, -20)
    ctx.lineTo(68, 20)
    ctx.lineTo(12, 3)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = '#0f172a'
    for (const [wx, wy] of [
      [-11, -10],
      [9, -10],
      [-11, 7],
      [9, 7]
    ]) {
      ctx.fillRect(wx, wy, 7.5, 3.6)
    }

    ctx.fillStyle = '#e2e8f0'
    ctx.strokeStyle = '#fb923c'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(17, 0)
    ctx.lineTo(6, -8.5)
    ctx.lineTo(-14, -7.5)
    ctx.lineTo(-14, 7.5)
    ctx.lineTo(6, 8.5)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.strokeStyle = '#fef08a'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(15, -5.5)
    ctx.lineTo(15, 5.5)
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = '#ffedd5'
    ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('🛻 Cybertruck 先锋号 (WASD采冰/抢修)', x, y - 17)
  }
}
