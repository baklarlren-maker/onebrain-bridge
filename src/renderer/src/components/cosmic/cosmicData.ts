// 星桥 · OneBrain Bridge v4.4 精炼 6 级深空宇宙尺度数据与纯数学工具（零 WebGL、零编造天文常量）
import type { DeckId, ThemeId } from '../../../../shared/types'

export type CosmicScaleId =
  | 'earth-moon'
  | 'sun'
  | 'inner-solar'
  | 'outer-solar'
  | 'nearby-stars'
  | 'milky-way'

export const COSMIC_MIN_S = 0
export const COSMIC_MAX_S = 6.0
export const COSMIC_SPEED_STEPS = [0, 1, 2, 3, 4, 5] as const
export type CosmicSpeedStep = (typeof COSMIC_SPEED_STEPS)[number]

export interface CosmicPortalDef {
  id: CosmicScaleId
  s: number
  name: string
  shortLabel: string
  sub: string
  pitch: number
  yaw: number
  body: string
  guide: string
}

export const COSMIC_PORTALS: CosmicPortalDef[] = [
  {
    id: 'earth-moon',
    s: 0.45,
    name: '① 地球与月球',
    shortLabel: '地月',
    sub: '跨度约 80 万 km · 地月轨道',
    pitch: 0.30,
    yaw: 0.42,
    body: 'earth',
    guide: '蓝色大气层、自转大陆与极冰清晰可见，空间站在 408km 近地轨道运行，月球在 38.4 万公里外公转。'
  },
  {
    id: 'sun',
    s: 1.45,
    name: '② 太阳与日冕',
    shortLabel: '太阳',
    sub: '跨度约 300 万 km · 恒星核心',
    pitch: 0.22,
    yaw: 0.56,
    body: 'sun',
    guide: '太阳直径为地球的 109 倍，占据整个太阳系 99.86% 的质量，右侧标尺直观对照地球真实大小。'
  },
  {
    id: 'inner-solar',
    s: 2.65,
    name: '③ 内太阳系',
    shortLabel: '内行星',
    sub: '约 4 AU · 水金地火与主小行星带',
    pitch: 0.48,
    yaw: 0.35,
    body: 'mars',
    guide: '四颗岩石类地行星绕日运行，火星轨道外侧环绕着主小行星带。'
  },
  {
    id: 'outer-solar',
    s: 3.90,
    name: '④ 外太阳系',
    shortLabel: '外行星',
    sub: '约 90 AU · 气态巨星与柯伊伯带',
    pitch: 0.45,
    yaw: 0.78,
    body: 'saturn',
    guide: '木星大红斑与伽利略卫星、土星立体光环、倾斜 97.8° 的天王星与海王星外接柯伊伯冰冻带。'
  },
  {
    id: 'nearby-stars',
    s: 4.95,
    name: '⑤ 奥尔特云 & 近邻恒星',
    shortLabel: '近邻星域',
    sub: '约 150 光年 · 日球层与真实近距亮星',
    pitch: 0.34,
    yaw: 0.62,
    body: 'nearby',
    guide: '旅行者 1 号已冲出日球层，跨越 1.5 光年奥尔特彗星壳后即可看到比邻星、天狼星、织女星与大角星的三维真实方位。'
  },
  {
    id: 'milky-way',
    s: 5.85,
    name: '⑥ 银河系 4 旋臂',
    shortLabel: '银河系',
    sub: '直径约 10 万光年 · 人马座 A* 黑洞',
    pitch: 0.56,
    yaw: 0.38,
    body: 'milkyway',
    guide: '约 2,000~4,000 亿颗恒星构成棒旋星系，太阳系位于距银心 2.6 万光年的猎户座次级旋臂内侧。'
  }
]

export const DECK_COSMIC_TARGETS: Record<
  DeckId,
  { s: number; pitch: number; yaw: number; label: string }
> = {
  1: { s: 0.48, pitch: 0.30, yaw: 0.42, label: '地月近轨' },
  2: { s: 3.75, pitch: 0.45, yaw: 0.72, label: '太阳系八大行星' },
  3: { s: 5.80, pitch: 0.56, yaw: 0.38, label: '银河系旋臂全景' },
  4: { s: 0.36, pitch: 0.24, yaw: 1.08, label: '地球晨昏线' }
}

export const THEME_OBSERVATORY_DEFAULT: Record<
  ThemeId,
  { s: number; pitch: number; yaw: number; body: string }
> = {
  'deep-space': { s: 0.45, pitch: 0.30, yaw: 0.42, body: 'earth' },
  'holo-blueprint': { s: 3.85, pitch: 0.46, yaw: 0.72, body: 'saturn' },
  'mars-outpost': { s: 2.72, pitch: 0.44, yaw: 0.36, body: 'mars' }
}

export interface CosmicBodyInfo {
  key: string
  name: string
  type: string
  sTarget: number
  desc: string
  kv: Array<[string, string]>
  aha: string
}

export const COSMIC_BODIES: Record<string, CosmicBodyInfo> = {
  earth: {
    key: 'earth',
    name: '地球 (Earth)',
    type: '岩石行星 · 太阳系第 3 颗',
    sTarget: 0.45,
    desc: '太阳系密度最大的岩石行星，拥有液态水海洋、板块构造与全球偶极磁场，以及比例异常庞大的天然卫星——月球。',
    kv: [
      ['直径', '12,742 km'],
      ['距太阳', '1.00 AU'],
      ['公转周期', '365.25 天'],
      ['表面均温', '15 °C']
    ],
    aha: '若地球缩成直径 1 厘米的玻璃珠，月球就在 30 厘米外，太阳则是一个直径 1.09 米的火球远在 117 米之外。'
  },
  moon: {
    key: 'moon',
    name: '月球 (Moon)',
    type: '地球天然卫星',
    sTarget: 0.45,
    desc: '月球潮汐力稳定了地球 23.5° 的自转倾角，造就温和稳定的四季循环；永远以同一面朝向地球。',
    kv: [
      ['直径', '3,474 km'],
      ['距地球', '38.44 万 km'],
      ['公转周期', '27.32 天'],
      ['光速单程', '1.28 秒']
    ],
    aha: '地月之间 38.4 万公里的空隙，刚好可以把太阳系其余七大行星肩并肩全部塞进去。'
  },
  sun: {
    key: 'sun',
    name: '太阳 (Sun)',
    type: 'G2V 型黄矮星',
    sTarget: 1.45,
    desc: '核心温度 1,500 万 °C，每秒将约 6 亿吨氢聚变为氦释放光热，支撑整个太阳系引力架构。',
    kv: [
      ['直径', '139.2 万 km'],
      ['质量占比', '99.86%'],
      ['表面温度', '5,500 °C'],
      ['光到地球', '8 分 20 秒']
    ],
    aha: '太阳体积能装下 130 万个地球，但在银河系中只是 2,000 多亿颗恒星里一颗稳健的中等恒星。'
  },
  mercury: {
    key: 'mercury',
    name: '水星 (Mercury)',
    type: '岩石行星 · 第 1 颗',
    sTarget: 2.55,
    desc: '太阳系最小且最靠近太阳的行星，铁核占半径 85%，昼夜温差高达 610 °C。',
    kv: [
      ['直径', '4,879 km'],
      ['距太阳', '0.39 AU'],
      ['公转周期', '88 地球日'],
      ['相对论验证', '近日点进动']
    ],
    aha: '水星轨道每世纪多出 43 角秒的近日点进动，首次在观测上证实了广义相对论。'
  },
  venus: {
    key: 'venus',
    name: '金星 (Venus)',
    type: '岩石行星 · 第 2 颗',
    sTarget: 2.62,
    desc: '浓密二氧化碳造成失控温室效应，地表气压为地球 92 倍、温度 465 °C，且自东向西逆向自转。',
    kv: [
      ['直径', '12,104 km'],
      ['距太阳', '0.72 AU'],
      ['公转 / 自转', '225 / -243 天'],
      ['地表温度', '465 °C']
    ],
    aha: '在金星上“一天”比“一年”还长，而且太阳是从西边升起的。'
  },
  mars: {
    key: 'mars',
    name: '火星 (Mars)',
    type: '岩石行星 · 第 4 颗',
    sTarget: 2.72,
    desc: '富含氧化铁的锈红沙漠世界，坐拥 21.9 公里高的奥林帕斯火山与 4,000 公里水手谷，是深空前哨首选。',
    kv: [
      ['直径', '6,779 km'],
      ['距太阳', '1.52 AU'],
      ['公转周期', '687 地球日'],
      ['自转一天', '24 小时 37 分']
    ],
    aha: '干涸河床与含水矿物证明数十亿年前火星表面曾奔涌过液态海洋。'
  },
  jupiter: {
    key: 'jupiter',
    name: '木星 (Jupiter)',
    type: '气态巨行星 · 第 5 颗',
    sTarget: 3.75,
    desc: '质量为其余七大行星总和的 2.5 倍，标志性大红斑是一场已肆虐超过 350 年的反气旋风暴。',
    kv: [
      ['直径', '139,820 km'],
      ['距太阳', '5.20 AU'],
      ['公转 / 自转', '11.86 年 / 9.9 时'],
      ['已知卫星', '95 颗']
    ],
    aha: '木星强引力替内太阳系弹开大量彗星，其卫星木卫二冰壳下藏有深邃液态海洋。'
  },
  saturn: {
    key: 'saturn',
    name: '土星 (Saturn)',
    type: '气态巨行星 · 第 6 颗',
    sTarget: 3.92,
    desc: '光环宽达 28 万公里却薄如纸片（厚 10~100 米），平均密度仅 0.687 g/cm³，比水还轻。',
    kv: [
      ['直径', '116,460 km'],
      ['距太阳', '9.58 AU'],
      ['公转周期', '29.45 年'],
      ['著名卫星', '土卫六泰坦']
    ],
    aha: '如果有足够大的超级海洋，土星是太阳系唯一能浮在水面上的行星。'
  },
  uranus: {
    key: 'uranus',
    name: '天王星 (Uranus)',
    type: '冰巨星 · 第 7 颗',
    sTarget: 4.10,
    desc: '大气甲烷吸收红光呈淡青色，自转轴倾斜 97.8°，几乎横躺在轨道平面上滚动公转。',
    kv: [
      ['直径', '50,724 km'],
      ['距太阳', '19.2 AU'],
      ['公转周期', '84 年'],
      ['大气低温', '-224 °C']
    ],
    aha: '由于“躺着公转”，天王星两极各自会经历长达 42 年的连续极昼与 42 年极夜。'
  },
  neptune: {
    key: 'neptune',
    name: '海王星 (Neptune)',
    type: '冰巨星 · 第 8 颗',
    sTarget: 4.22,
    desc: '人类首颗先由纯数学力学方程预言位置、再被望远镜发现的行星，刮着每小时 2,100 公里超音速风暴。',
    kv: [
      ['直径', '49,244 km'],
      ['距太阳', '30.05 AU'],
      ['公转周期', '164.8 年'],
      ['光行时间', '4.16 小时']
    ],
    aha: '1846 年勒维耶仅凭天王星轨道微弱摄动便推算出海王星坐标，实测误差不到 1 度。'
  },
  nearby: {
    key: 'nearby',
    name: '奥尔特云 & 太阳邻域',
    type: '太阳系外边界 · 150 光年星图',
    sTarget: 4.95,
    desc: '外侧 1~1.5 光年是球壳状奥尔特彗星云；跨越星际真空即可抵达比邻星、天狼星、织女星等真实近距恒星。',
    kv: [
      ['旅行者 1 号', '~165 AU'],
      ['最近恒星', '比邻星 4.24 光年'],
      ['夜空最亮星', '天狼星 8.6 光年'],
      ['三维实测', '12 颗真实亮星坐标']
    ],
    aha: '抬头看到的平面星座实为 2D 投影，360° 拖动旋转即可直观还原它们真实的纵深距离。'
  },
  milkyway: {
    key: 'milkyway',
    name: '银河系 & 人马座 A*',
    type: '棒旋星系 (SBbc)',
    sTarget: 5.85,
    desc: '直径约 10 万光年，中心潜伏着 430 万倍太阳质量的人马座 A* 黑洞，太阳系以 230 km/s 绕银心公转。',
    kv: [
      ['星系直径', '~100,000 光年'],
      ['中心黑洞', '人马座 A* (430万M☉)'],
      ['太阳距银心', '26,000 光年'],
      ['银河年', '约 2.3 亿年']
    ],
    aha: '上一次太阳系转到今天这个银河位置时，地球上正值三叠纪——恐龙刚刚诞生。'
  },
  carrier: {
    key: 'carrier',
    name: '星桥号 · 深空航空母舰 (CVN-01)',
    type: '旗舰级双体斜角航母 · AI 舰队指挥中枢',
    sTarget: 0.45,
    desc: '双体破冰舰首、双电磁弹射沟槽、-13° 斜角拦阻着舰跑道、暖光舷侧机库、三座升降机、三层雷达舰岛、四角近防炮塔与四联离子主引擎，统领 6 架 AI 护航截击机。',
    kv: [
      ['左键直飞', '点击星海任意处即刻飞赴'],
      ['鼠标伴飞', '开启「跟随鼠标」或按 F 键'],
      ['右键侦察', '指派黄金航点 + 雷达扫描波'],
      ['护航编队', '6 架 AI 截击机电磁弹射']
    ],
    aha: '单点深空空白处即可指挥星桥号转向加力直飞该点；开启「🎯 跟随鼠标」后，母舰与 6 架 AI 舰载机会实时侧倾追随你的光标巡弋星海！'
  }
}

export interface PlanetDef {
  key: string
  name: string
  visR: number
  sz: number
  speed: number
  col: string
  col2: string
  inc: number
  phase: number
  hasMoon?: boolean
  banded?: boolean
  moons?: number
  rings?: boolean
  urRing?: boolean
}

export const PLANETS: PlanetDef[] = [
  { key: 'mercury', name: '水星', visR: 0.55, sz: 4.2, speed: 4.15, col: '#b5a99a', col2: '#7e7468', inc: 0.12, phase: 0.4 },
  { key: 'venus', name: '金星', visR: 0.86, sz: 6.5, speed: 1.62, col: '#e8c987', col2: '#c49347', inc: 0.06, phase: 1.9 },
  { key: 'earth', name: '地球', visR: 1.22, sz: 7.0, speed: 1.00, col: '#3898ff', col2: '#2ecc71', inc: 0.00, phase: 3.1, hasMoon: true },
  { key: 'mars', name: '火星', visR: 1.65, sz: 5.3, speed: 0.53, col: '#e06b42', col2: '#9e3b20', inc: 0.03, phase: 4.6 },
  { key: 'jupiter', name: '木星', visR: 2.75, sz: 16.5, speed: 0.084, col: '#dfb589', col2: '#b87143', inc: 0.02, phase: 0.9, banded: true, moons: 4 },
  { key: 'saturn', name: '土星', visR: 3.95, sz: 13.8, speed: 0.034, col: '#ecd39e', col2: '#bda068', inc: 0.04, phase: 2.5, rings: true },
  { key: 'uranus', name: '天王星', visR: 5.15, sz: 9.2, speed: 0.012, col: '#8be4f0', col2: '#58b5c8', inc: 0.01, phase: 4.0, urRing: true },
  { key: 'neptune', name: '海王星', visR: 6.35, sz: 8.9, speed: 0.006, col: '#4876ff', col2: '#2548b8', inc: 0.03, phase: 5.3 }
]

/** 真实天文测距的 12 颗太阳邻域著名恒星（单位：光年，赤道直角坐标换算） */
export interface NearbyStarLandmark {
  name: string
  x: number
  y: number
  z: number
  color: string
  r: number
}

export const REAL_NEARBY_STARS: NearbyStarLandmark[] = [
  { name: '☉ 太阳系', x: 0, y: 0, z: 0, color: '#f5b74c', r: 4.2 },
  { name: '★ 比邻星 (4.24 ly)', x: -1.5, y: -3.7, z: -1.3, color: '#38d39f', r: 3.2 },
  { name: '★ 巴纳德星 (5.96 ly)', x: -0.1, y: 0.5, z: -5.9, color: '#ff9f68', r: 2.6 },
  { name: '★ 天狼星 Sirius (8.6 ly)', x: -1.6, y: -2.5, z: 8.1, color: '#8ed4ff', r: 4.5 },
  { name: '★ 南河三 (11.5 ly)', x: -4.8, y: 1.0, z: 10.4, color: '#fff4d6', r: 3.4 },
  { name: '★ 天仓五 (11.9 ly)', x: 10.3, y: -3.3, z: 5.0, color: '#ffe0a8', r: 2.8 },
  { name: '★ 牛郎星 Altair (16.7 ly)', x: 7.6, y: 2.6, z: -14.6, color: '#bfe6ff', r: 3.6 },
  { name: '★ 织女星 Vega (25.0 ly)', x: 2.9, y: 15.6, z: -19.4, color: '#a8d8ff', r: 4.0 },
  { name: '★ 北落师门 (25.1 ly)', x: 20.6, y: -12.4, z: -6.9, color: '#c4e2ff', r: 3.3 },
  { name: '★ 北河三 (33.8 ly)', x: -13.1, y: 15.8, z: 26.8, color: '#ffd08f', r: 3.4 },
  { name: '★ 大角星 Arcturus (36.7 ly)', x: -29.0, y: 12.1, z: -18.5, color: '#ffb86c', r: 4.2 },
  { name: '★ 五车二 (42.9 ly)', x: 6.2, y: 30.8, z: 29.2, color: '#ffe5a3', r: 3.6 }
]

const SCALE_ANCHORS: Array<[number, number]> = [
  [0.0, 7.60],  // 4 万 km (近地轨道特写)
  [0.45, 8.90], // 80 万 km (地月系统)
  [1.45, 9.48], // 300 万 km (太阳与日冕)
  [2.65, 11.78], // ~4 AU (内太阳系)
  [3.90, 13.13], // ~90 AU (外太阳系与柯伊伯带)
  [4.95, 18.18], // ~160 光年 (奥尔特云与近邻恒星)
  [5.85, 21.05], // ~12 万光年 (银河系全景)
  [6.0, 21.25]
]

export function clampScale(s: number): number {
  if (!Number.isFinite(s)) return 0.45
  return Math.max(COSMIC_MIN_S, Math.min(COSMIC_MAX_S, s))
}

/** 梯形平滑淡入淡出权重 (0..1) */
export function layerWeight(s: number, a: number, b: number, c: number, d: number): number {
  if (s <= a || s >= d) return 0
  if (s >= b && s <= c) return 1
  if (s < b) {
    const t = (s - a) / Math.max(1e-6, b - a)
    return t * t * (3 - 2 * t)
  }
  const t = (d - s) / Math.max(1e-6, d - c)
  return t * t * (3 - 2 * t)
}

export function sToLogMeters(rawS: number): number {
  const s = clampScale(rawS)
  if (s <= SCALE_ANCHORS[0][0]) return SCALE_ANCHORS[0][1]
  for (let i = 0; i < SCALE_ANCHORS.length - 1; i++) {
    const [s0, l0] = SCALE_ANCHORS[i]
    const [s1, l1] = SCALE_ANCHORS[i + 1]
    if (s <= s1) return l0 + ((s - s0) / (s1 - s0)) * (l1 - l0)
  }
  return SCALE_ANCHORS[SCALE_ANCHORS.length - 1][1]
}

export function formatPhysicalSpan(rawS: number): {
  spanText: string
  meta: string
  logMeters: number
} {
  const logM = sToLogMeters(rawS)
  const meters = Math.pow(10, logM)
  const km = meters / 1e3
  const AU = meters / 1.496e11
  const ly = meters / 9.461e15

  let spanText = ''
  if (km < 1e7) spanText = `约 ${Math.max(1, Math.round(km / 10000)).toLocaleString()} 万公里`
  else if (AU < 5000) spanText = `约 ${AU < 10 ? AU.toFixed(1) : Math.round(AU).toLocaleString()} AU`
  else if (ly < 1e4) spanText = `约 ${ly < 10 ? ly.toFixed(1) : Math.round(ly).toLocaleString()} 光年`
  else spanText = `约 ${(ly / 1e4).toFixed(1)} 万光年`

  const lightSec = meters / 2.998e8
  let ltText = ''
  if (lightSec < 60) ltText = `${lightSec.toFixed(1)} 秒`
  else if (lightSec < 3600) ltText = `${(lightSec / 60).toFixed(1)} 分钟`
  else if (lightSec < 86400) ltText = `${(lightSec / 3600).toFixed(1)} 小时`
  else if (lightSec < 86400 * 365) ltText = `${(lightSec / 86400).toFixed(1)} 天`
  else if (ly < 1e4) ltText = `${Math.round(ly).toLocaleString()} 年`
  else ltText = `${(ly / 1e4).toFixed(1)} 万年`

  return {
    spanText,
    meta: `10^${logM.toFixed(1)} m · 光行 ${ltText}`,
    logMeters: logM
  }
}

export function getNearestPortal(rawS: number): CosmicPortalDef {
  const s = clampScale(rawS)
  let best = COSMIC_PORTALS[0]
  let bestDist = Infinity
  for (const p of COSMIC_PORTALS) {
    const d = Math.abs(p.s - s)
    if (d < bestDist) {
      bestDist = d
      best = p
    }
  }
  return best
}

export interface ProjectedPoint {
  x: number
  y: number
  z: number
  f: number
}

/** 3D 透视投影纯函数（防除零 / NaN 保护） */
export function proj3(
  x: number,
  y: number,
  z: number,
  scalePx: number,
  yaw: number,
  pitch: number,
  w: number,
  h: number
): ProjectedPoint {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  const x1 = x * cy - z * sy
  const z1 = x * sy + z * cy
  const y2 = y * cp - z1 * sp
  const z2 = y * sp + z1 * cp
  const cam = 5.2
  const denom = Math.max(0.45, cam - z2)
  const f = cam / denom
  return {
    x: w * 0.5 + x1 * scalePx * f,
    y: h * 0.48 - y2 * scalePx * f,
    z: z2,
    f
  }
}
