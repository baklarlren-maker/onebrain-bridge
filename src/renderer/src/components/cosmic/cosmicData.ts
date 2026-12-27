// 星桥 · OneBrain Bridge v4.7 全景 12 级深空宇宙尺度数据、黑洞相对论透镜数学与星舰百科（纯 Canvas 2D、零 WebGL、零编造天文常量）
import type { DeckId, ThemeId } from '../../../../shared/types'

export type CosmicScaleId =
  | 'leo-aurora'
  | 'earth-moon'
  | 'sun'
  | 'inner-solar'
  | 'outer-solar'
  | 'oort-cloud'
  | 'nearby-stars'
  | 'black-hole'
  | 'milky-way'
  | 'local-group'
  | 'laniakea'
  | 'cosmic-web'

export const COSMIC_MIN_S = 0
export const COSMIC_MAX_S = 10.25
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
    id: 'leo-aurora',
    s: 0.08,
    name: '① 近地极光与空间站',
    shortLabel: '极光近轨',
    sub: '轨道高度 ~408 km · 极光磁层与空间站',
    pitch: 0.18,
    yaw: 0.28,
    body: 'iss',
    guide: '掠过地球高层电离层：翠绿与紫罗兰极光椭圆带在极区舞动，空间站双翼太阳能阵列在 408 km 轨道运行，暗面万家灯火沿晨昏线铺展。'
  },
  {
    id: 'earth-moon',
    s: 0.55,
    name: '② 地球与月球',
    shortLabel: '地月',
    sub: '跨度约 80 万 km · 地月引力系统',
    pitch: 0.30,
    yaw: 0.42,
    body: 'earth',
    guide: 'NASA 真实蓝大理石昼面、柔化 MODIS 气旋云影与海洋太阳镜面高光清晰可辨，月球在 38.44 万公里外潮汐锁定公转。'
  },
  {
    id: 'sun',
    s: 1.45,
    name: '③ 太阳与日冕',
    shortLabel: '太阳',
    sub: '跨度约 300 万 km · SDO 光球与磁环日珥',
    pitch: 0.22,
    yaw: 0.56,
    body: 'sun',
    guide: 'SDO 实拍光球米粒组织与临边昏暗，日冕磁力线拱环动态喷发；右侧真实比例微粒直观对照地球 1/109 尺度。'
  },
  {
    id: 'inner-solar',
    s: 2.65,
    name: '④ 内太阳系',
    shortLabel: '内行星',
    sub: '约 4 AU · 水金地火、主小行星带与双尾彗星',
    pitch: 0.48,
    yaw: 0.35,
    body: 'mars',
    guide: '四颗岩石行星绕日疾行，高偏心率长周期彗星拖曳背日蓝色离子尾与弯曲尘埃尾掠过近日点，外围环绕主小行星带。'
  },
  {
    id: 'outer-solar',
    s: 3.90,
    name: '⑤ 外太阳系',
    shortLabel: '外行星',
    sub: '约 90 AU · 气态/冰巨星与柯伊伯带',
    pitch: 0.45,
    yaw: 0.78,
    body: 'saturn',
    guide: '木星条带风暴与四颗伽利略卫星、土星卡西尼环缝与行星环影、横躺公转的天王星与海王星外接柯伊伯冰封天体带。'
  },
  {
    id: 'oort-cloud',
    s: 5.05,
    name: '⑥ 日球层与奥尔特云',
    shortLabel: '奥尔特',
    sub: '约 2.5 光年 · 旅行者双星与原生彗星壳',
    pitch: 0.36,
    yaw: 0.52,
    body: 'voyager',
    guide: '太阳风在此撞击星际介质形成日球层顶激波弧；旅行者 1 号（~166 AU）与 2 号孤身驶向深空，外层包裹数万亿颗冰核构成的奥尔特云球壳。'
  },
  {
    id: 'nearby-stars',
    s: 6.10,
    name: '⑦ Gaia 真实恒星邻域',
    shortLabel: 'Gaia星图',
    sub: '约 300 光年 · ESA Gaia DR3 3,500 颗实测恒星',
    pitch: 0.34,
    yaw: 0.62,
    body: 'nearby',
    guide: '基于欧洲空间局 Gaia DR3 真实视差三维坐标与 BP-RP 色温渲染 3,500 颗邻域恒星，智能防重叠标注比邻星、天狼星、织女星与大角星。'
  },
  {
    id: 'black-hole',
    s: 7.05,
    name: '⑧ 黑洞视界 · 卡冈图雅',
    shortLabel: '🕳️黑洞',
    sub: '史瓦西视界与爱因斯坦环 · 可交互虫洞穿越',
    pitch: 0.20,
    yaw: 0.46,
    body: 'blackhole',
    guide: '强引力场将吸积盘背面光线弯折为上下双拱光环，左侧迎面等离子体因相对论多普勒聚束炽白增亮；驾驶星舰冲入事件视界或按 B 键即可穿越虫洞！'
  },
  {
    id: 'milky-way',
    s: 7.90,
    name: '⑨ 银河系 4 旋臂',
    shortLabel: '银河系',
    sub: '直径约 10 万光年 · 棒旋星系与猎户臂',
    pitch: 0.56,
    yaw: 0.38,
    body: 'milkyway',
    guide: '约 2,000~4,000 亿颗恒星与粉红电离氢星云构成四旋臂棒旋星系，太阳系位于距银心 2.6 万光年的猎户座次级旋臂内侧。'
  },
  {
    id: 'local-group',
    s: 8.68,
    name: '⑩ 本星系群',
    shortLabel: '本星系群',
    sub: '跨度约 1,000 万光年 · 银河×仙女座 M31 引力交汇',
    pitch: 0.42,
    yaw: 0.64,
    body: 'andromeda',
    guide: '银河系、254 万光年外的仙女座大星系（M31）、三角座星系（M33）与大小麦哲伦星云共同组成引力束缚群落，银仙双星系正以 110 km/s 相向靠近。'
  },
  {
    id: 'laniakea',
    s: 9.42,
    name: '⑪ 拉尼亚凯亚超星系团',
    shortLabel: '超星系团',
    sub: '跨度约 5.2 亿光年 · 10 万星系流向巨引源',
    pitch: 0.46,
    yaw: 0.50,
    body: 'laniakea',
    guide: '夏威夷语意为“无垠的天堂”：十万座星系沿羽毛状引力本动速度流线，跨越数亿光年汇聚向神秘的引力谷底——巨引源（Great Attractor）。'
  },
  {
    id: 'cosmic-web',
    s: 10.10,
    name: '⑫ 可观测宇宙纤维网',
    shortLabel: '宇宙网',
    sub: '共动直径 930 亿光年 · 暗物质纤维网与 CMB 视界',
    pitch: 0.38,
    yaw: 0.32,
    body: 'cosmicweb',
    guide: '人类认知的终极宏观边界：超星系团如神经元节点交织成暗物质宇宙纤维网，最外层环绕着宇宙大爆炸后 38 万年留下的微波背景辐射（CMB）退耦视界。'
  }
]

export const DECK_COSMIC_TARGETS: Record<
  DeckId,
  { s: number; pitch: number; yaw: number; label: string }
> = {
  1: { s: 0.52, pitch: 0.28, yaw: 0.40, label: '地月近轨' },
  2: { s: 3.85, pitch: 0.45, yaw: 0.72, label: '太阳系八大行星' },
  3: { s: 7.88, pitch: 0.56, yaw: 0.38, label: '银河系旋臂全景' },
  4: { s: 0.12, pitch: 0.18, yaw: 0.96, label: '近地极光晨昏线' }
}

export const THEME_OBSERVATORY_DEFAULT: Record<
  ThemeId,
  { s: number; pitch: number; yaw: number; body: string }
> = {
  'deep-space': { s: 0.55, pitch: 0.30, yaw: 0.42, body: 'earth' },
  'cyber-mech': { s: 7.05, pitch: 0.20, yaw: 0.46, body: 'blackhole' },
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
  iss: {
    key: 'iss',
    name: '近地空间站 & 极光磁层 (LEO & Aurora)',
    type: '近地载人轨道前哨 · 高度 ~408 km',
    sTarget: 0.08,
    desc: '在稀薄热层大气上方以 7.66 km/s 第一宇宙速度绕地飞行，下方高纬电离层受太阳风磁层注入激发出 100~300 km 高的绿色氧原子极光帷幕。',
    kv: [
      ['轨道高度', '400 ~ 420 km'],
      ['轨道速度', '7.66 km/s (27,600 km/h)'],
      ['绕地周期', '92.7 分钟 / 圈'],
      ['每日日出', '约 16 次日出日落']
    ],
    aha: '空间站距地表仅 400 公里——相当于北京到太原的直线距离，宇航员每 90 分钟就能亲眼见证一次极光与蓝色大气弧线！'
  },
  earth: {
    key: 'earth',
    name: '地球 (Earth)',
    type: '岩石行星 · 太阳系第 3 颗',
    sTarget: 0.55,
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
    sTarget: 0.55,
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
  comet: {
    key: 'comet',
    name: '长周期双尾彗星 (Halley / Oort Comet)',
    type: '高偏心率冰尘天体',
    sTarget: 2.68,
    desc: '由水冰、干冰与硅酸盐尘埃凝结而成的“脏雪球”，接近太阳时升华喷流，在太阳风与辐射压吹拂下展开壮丽双尾。',
    kv: [
      ['蓝色直尾', '电离气体离子尾 (恒背太阳)'],
      ['金白弯尾', '微米级硅酸盐尘埃尾'],
      ['近日速度', '~54 km/s'],
      ['远日来源', '柯伊伯带 / 奥尔特云']
    ],
    aha: '彗星尾巴并不是朝运动反方向拖出的，而是永远被太阳风与光压吹向背离太阳的一侧！'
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
  voyager: {
    key: 'voyager',
    name: '日球层顶 & 旅行者 1 号 (Voyager 1)',
    type: '人类最远深空探测器 · 奥尔特云内缘',
    sTarget: 5.05,
    desc: '1977 年发射的旅行者 1 号已跨越 120 AU 日球层顶激波进入星际介质，携带镀金铜质地球之音唱片驶向奥尔特冰封彗星云。',
    kv: [
      ['当前距离', '~166 AU (约 249 亿 km)'],
      ['单程无线电', '约 23 小时'],
      ['飞行速度', '17.0 km/s'],
      ['奥尔特外缘', '约 1.0 ~ 1.8 光年']
    ],
    aha: '即便以每秒 17 公里高速疾驰，旅行者 1 号也要再飞约 3 万年才能真正穿出太阳系的奥尔特彗星云壳！'
  },
  nearby: {
    key: 'nearby',
    name: '太阳邻域 · ESA Gaia DR3 真实星图',
    type: '3,500 颗实测视差恒星 · ~165 光年球域',
    sTarget: 6.10,
    desc: '基于欧洲空间局 Gaia DR3 卫星三角视差三维坐标与 BP-RP 光谱色温实测渲染，精准还原比邻星、天狼星、织女星等恒星真实三维空间分布。',
    kv: [
      ['实测星表', 'ESA Gaia DR3 (3,500 颗)'],
      ['最近恒星', '比邻星 4.24 光年'],
      ['最亮恒星', '天狼星 Sirius 8.6 光年'],
      ['色温映射', 'O蓝白 → G黄白 → M橙红']
    ],
    aha: '夜空中看似相邻的星座亮星其实相隔数十光年纵深；按住鼠标 360° 旋转即可打破地球视角，俯瞰真实三维恒星森林。'
  },
  blackhole: {
    key: 'blackhole',
    name: '超大质量黑洞 · 人马座 A* / 卡冈图雅',
    type: '相对论强引力视界 · 可穿越爱因斯坦-罗森虫洞',
    sTarget: 7.05,
    desc: '质量达 430 万倍太阳质量，曲率极端弯曲：光子在 1.5 倍史瓦西半径处绕行形成炽亮光子环，吸积盘背面辐射经引力透镜弯折成上下双拱光冕。',
    kv: [
      ['事件视界', 'R_s = 2GM/c² (~1,270万 km)'],
      ['光子球层', '1.5 R_s (光线闭合轨道)'],
      ['多普勒聚束', '迎面侧炽蓝白 / 背离侧暗红'],
      ['交互玩法', '飞入视界或按 B 键穿越虫洞']
    ],
    aha: '当你看到黑洞“上方”和“下方”的两道发光拱桥时，其实看到的都是吸积盘背面同一圈等离子体被时空弯曲投射出的上下双重海市蜃楼！'
  },
  milkyway: {
    key: 'milkyway',
    name: '银河系 (Milky Way Galaxy)',
    type: '棒旋星系 (SBbc) · 四主旋臂',
    sTarget: 7.90,
    desc: '直径约 10 万光年，拥有矩尺臂、盾牌-半人马臂、人马臂与英仙臂四条主旋臂，太阳系以 230 km/s 位于猎户支臂绕银心公转。',
    kv: [
      ['星系直径', '~100,000 光年'],
      ['恒星总量', '2,000 ~ 4,000 亿颗'],
      ['太阳距银心', '26,000 光年'],
      ['银河公转年', '约 2.25 亿地球年']
    ],
    aha: '上一次太阳系转到今天这个银河位置时，地球上正值三叠纪——恐龙刚刚在泛大陆上诞生。'
  },
  andromeda: {
    key: 'andromeda',
    name: '本星系群 & 仙女座大星系 (M31)',
    type: '本星系群霸主 · 约 1 万亿颗恒星',
    sTarget: 8.68,
    desc: '距我们 254 万光年，是肉眼可见最遥远的深空天体；正以每秒 110 公里蓝移速度向银河系奔袭，约 45 亿年后将与银河系交融为椭圆巨星系。',
    kv: [
      ['本星系群跨度', '~1,000 万光年'],
      ['M31 距离', '254 万光年'],
      ['逼近速度', '110 km/s (引力蓝移)'],
      ['成员星系', '银河 / M31 / M33 等 ~80 个']
    ],
    aha: '虽然两大星系将迎面相撞，但因恒星间距极其空旷，两星系内几乎不会有任何两颗恒星发生直接物理碰撞！'
  },
  laniakea: {
    key: 'laniakea',
    name: '拉尼亚凯亚超星系团 & 巨引源',
    type: '本超星系团 · 跨度 5.2 亿光年',
    sTarget: 9.42,
    desc: '2014 年通过星系本动速度流线测绘确立的宏伟结构，包含室女座超星系团、长蛇-半人马超星系团等约 10 万个星系，共同流向引力盆地中心“巨引源”。',
    kv: [
      ['空间跨度', '5.2 亿光年'],
      ['包含星系', '~100,000 座大型星系'],
      ['总质量', '~10^17 太阳质量'],
      ['引力汇聚点', '矩尺座星系团 / 巨引源']
    ],
    aha: '在这幅 5.2 亿光年的流线图上，整座直径 10 万光年的银河系仅仅是其中一条纤维末梢上不足半个像素的微尘。'
  },
  cosmicweb: {
    key: 'cosmicweb',
    name: '可观测宇宙纤维网 & CMB 视界',
    type: '共动直径 930 亿光年 · 暗物质大尺度结构',
    sTarget: 10.10,
    desc: '暗物质引力在百亿年间编织出立体蛛网般的超星系团纤维与直径数亿光年的超级空洞；最外侧球壳为大爆炸后 38 万年光子退耦留下的 2.725K 微波背景辐射。',
    kv: [
      ['共动视界直径', '930 亿光年'],
      ['宇宙年龄', '137.87 亿年'],
      ['质能构成', '68%暗能量 / 27%暗物质 / 5%普通物质'],
      ['星系估计总数', '约 2 万亿座星系']
    ],
    aha: '为什么宇宙才 138 亿岁，直径却有 930 亿光年？因为光子在飞向我们的 138 亿年里，空间本身一直在超光速膨胀拉伸！'
  },
  carrier: {
    key: 'carrier',
    name: '星桥号 · 曲速星舰 (SF-01)',
    type: '阿库别瑞曲速环星际母舰 · AI 护航指挥中枢',
    sTarget: 0.55,
    desc: '纯正太空科幻构型：前伸双叉超距磁轨颚（内嵌等离子电弧加速槽）、中段环绕式阿库别瑞全息曲速环、前掠菱形装甲主翼、六边形能量护盾与四联矢量聚变引擎，统领 6 架 AI 无人机编队。',
    kv: [
      ['键盘驾驶', 'WASD / 方向键自由矢量推进'],
      ['脉冲探索', 'Space 发射脉冲光束采集奇点'],
      ['曲速加力', 'Shift 过载冲刺 · F 鼠标伴飞'],
      ['视界穿越', '飞入黑洞或按 B 键穿越虫洞']
    ],
    aha: '试试按 WASD 亲自驾驶星舰、按 Space 发射超光速脉冲激光击碎深空奇点晶簇，或者直接驾舰冲进黑洞事件视界体验五维虫洞穿越！'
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
  { key: 'mercury', name: '水星', visR: 0.55, sz: 4.4, speed: 4.15, col: '#b5a99a', col2: '#7e7468', inc: 0.12, phase: 0.4 },
  { key: 'venus', name: '金星', visR: 0.86, sz: 6.6, speed: 1.62, col: '#e8c987', col2: '#c49347', inc: 0.06, phase: 1.9 },
  { key: 'earth', name: '地球', visR: 1.22, sz: 7.2, speed: 1.00, col: '#3898ff', col2: '#2ecc71', inc: 0.00, phase: 3.1, hasMoon: true },
  { key: 'mars', name: '火星', visR: 1.65, sz: 5.5, speed: 0.53, col: '#e06b42', col2: '#9e3b20', inc: 0.03, phase: 4.6 },
  { key: 'jupiter', name: '木星', visR: 2.75, sz: 16.8, speed: 0.084, col: '#dfb589', col2: '#b87143', inc: 0.02, phase: 0.9, banded: true, moons: 4 },
  { key: 'saturn', name: '土星', visR: 3.95, sz: 14.0, speed: 0.034, col: '#ecd39e', col2: '#bda068', inc: 0.04, phase: 2.5, rings: true },
  { key: 'uranus', name: '天王星', visR: 5.15, sz: 9.4, speed: 0.012, col: '#8be4f0', col2: '#58b5c8', inc: 0.01, phase: 4.0, urRing: true },
  { key: 'neptune', name: '海王星', visR: 6.35, sz: 9.1, speed: 0.006, col: '#4876ff', col2: '#2548b8', inc: 0.03, phase: 5.3 }
]

/** 真实天文测距的 14 颗太阳邻域著名恒星地标（单位：光年，Y-up 赤道直角坐标，带防重叠优先级） */
export interface NearbyStarLandmark {
  name: string
  x: number
  y: number
  z: number
  color: string
  r: number
  priority: number
}

export const REAL_NEARBY_STARS: NearbyStarLandmark[] = [
  { name: '☉ 太阳系 (Sun)', x: 0, y: 0, z: 0, color: '#fbbf24', r: 4.5, priority: 100 },
  { name: '★ 比邻星 Proxima (4.24 ly)', x: -1.5, y: -3.7, z: -1.3, color: '#34d399', r: 3.4, priority: 95 },
  { name: '★ 天狼星 Sirius (8.6 ly)', x: -1.6, y: -2.5, z: 8.1, color: '#8ed4ff', r: 4.6, priority: 92 },
  { name: '★ 织女星 Vega (25.0 ly)', x: 2.9, y: 15.6, z: -19.4, color: '#a8d8ff', r: 4.1, priority: 88 },
  { name: '★ 大角星 Arcturus (36.7 ly)', x: -29.0, y: 12.1, z: -18.5, color: '#ffb86c', r: 4.3, priority: 86 },
  { name: '★ 牛郎星 Altair (16.7 ly)', x: 7.6, y: 2.6, z: -14.6, color: '#bfe6ff', r: 3.7, priority: 84 },
  { name: '★ 五车二 Capella (42.9 ly)', x: 6.2, y: 30.8, z: 29.2, color: '#ffe5a3', r: 3.8, priority: 82 },
  { name: '★ 北落师门 Fomalhaut (25.1 ly)', x: 20.6, y: -12.4, z: -6.9, color: '#c4e2ff', r: 3.4, priority: 80 },
  { name: '★ 北河三 Pollux (33.8 ly)', x: -13.1, y: 15.8, z: 26.8, color: '#ffd08f', r: 3.5, priority: 78 },
  { name: '★ 天仓五 Tau Ceti (11.9 ly)', x: 10.3, y: -3.3, z: 5.0, color: '#ffe0a8', r: 3.0, priority: 76 },
  { name: '★ 南河三 Procyon (11.5 ly)', x: -4.8, y: 1.0, z: 10.4, color: '#fff4d6', r: 3.5, priority: 74 },
  { name: '★ 巴纳德星 Barnard (5.96 ly)', x: -0.1, y: 0.5, z: -5.9, color: '#ff9f68', r: 2.8, priority: 70 },
  { name: '★ 轩辕十四 Regulus (79.3 ly)', x: -49.2, y: 16.8, z: 59.8, color: '#9ecbff', r: 3.8, priority: 68 },
  { name: '★ 毕宿五 Aldebaran (65.3 ly)', x: 18.6, y: 18.4, z: 59.8, color: '#ff9e5e', r: 4.0, priority: 66 }
]

/** 本星系群主要真实星系三维分布（单位：百万光年相对坐标） */
export interface LocalGroupGalaxy {
  key: string
  name: string
  x: number
  y: number
  z: number
  sz: number
  tilt: number
  col: string
  spiral?: boolean
}

export const LOCAL_GROUP_GALAXIES: LocalGroupGalaxy[] = [
  { key: 'milkyway', name: '银河系 (Milky Way · 我们的家园)', x: 0, y: 0, z: 0, sz: 1.05, tilt: 0.28, col: '#7dd3fc', spiral: true },
  { key: 'andromeda', name: '仙女座大星系 (M31 · 254万光年)', x: 1.55, y: 0.42, z: -0.95, sz: 1.58, tilt: -0.52, col: '#fde68a', spiral: true },
  { key: 'triangulum', name: '三角座星系 (M33 · 273万光年)', x: 1.95, y: -0.22, z: -0.35, sz: 0.68, tilt: 0.58, col: '#93c5fd', spiral: true },
  { key: 'lmc', name: '大麦哲伦星云 (LMC · 16万光年)', x: -0.18, y: -0.15, z: 0.14, sz: 0.28, col: '#bae6fd', tilt: 0.2 },
  { key: 'smc', name: '小麦哲伦星云 (SMC · 20万光年)', x: -0.26, y: -0.21, z: 0.22, sz: 0.20, col: '#bae6fd', tilt: -0.3 },
  { key: 'ngc6822', name: '巴纳德星系 (NGC 6822 · 160万光年)', x: -1.05, y: 0.35, z: 0.75, sz: 0.25, col: '#cbd5e1', tilt: 0.1 },
  { key: 'ic10', name: 'IC 10 星暴星系 (220万光年)', x: 0.85, y: 0.82, z: -0.55, sz: 0.24, col: '#f472b6', tilt: -0.2 },
  { key: 'm110', name: 'M110 & M32 (仙女座伴星系)', x: 1.72, y: 0.56, z: -1.08, sz: 0.23, col: '#fef08a', tilt: 0.4 }
]

const SCALE_ANCHORS: Array<[number, number]> = [
  [0.0, 6.18],   // ~1,500 km (近地极光与空间站特写)
  [0.08, 6.45],  // ~2,800 km (近地低轨弧线)
  [0.55, 8.90],  // ~80 万 km (地月系统)
  [1.45, 9.48],  // ~300 万 km (太阳与日冕)
  [2.65, 11.78], // ~4 AU (内太阳系)
  [3.90, 13.13], // ~90 AU (外太阳系与柯伊伯带)
  [5.05, 16.38], // ~2.5 光年 (日球层与奥尔特云)
  [6.10, 18.45], // ~300 光年 (Gaia DR3 真实恒星邻域)
  [7.05, 19.65], // ~0.47 万光年 / 银心黑洞强引力视界战区
  [7.90, 21.00], // ~10.5 万光年 (银河系全景)
  [8.68, 23.00], // ~1,050 万光年 (本星系群)
  [9.42, 24.692], // ~5.2 亿光年 (拉尼亚凯亚超星系团)
  [10.10, 26.9444], // ~930 亿光年 (可观测宇宙共动视界)
  [10.25, 26.98]
]

export function clampScale(s: number): number {
  if (!Number.isFinite(s)) return 0.55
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
  if (km < 20000) {
    spanText = `约 ${Math.max(100, Math.round(km / 50) * 50).toLocaleString()} 公里`
  } else if (km < 1e7) {
    spanText = `约 ${Math.max(1, Math.round(km / 10000)).toLocaleString()} 万公里`
  } else if (AU < 5000) {
    spanText = `约 ${AU < 10 ? AU.toFixed(1) : Math.round(AU).toLocaleString()} AU`
  } else if (ly < 1e4) {
    spanText = `约 ${ly < 10 ? ly.toFixed(1) : Math.round(ly).toLocaleString()} 光年`
  } else if (ly < 1e8) {
    const wanLy = ly / 1e4
    spanText = `约 ${wanLy >= 100 ? Math.round(wanLy).toLocaleString() : wanLy.toFixed(1)} 万光年`
  } else {
    const yiLy = ly / 1e8
    spanText = `约 ${yiLy >= 100 ? Math.round(yiLy).toLocaleString() : yiLy.toFixed(1)} 亿光年`
  }

  const lightSec = meters / 2.998e8
  let ltText = ''
  if (lightSec < 60) ltText = `${lightSec < 1 ? lightSec.toFixed(2) : lightSec.toFixed(1)} 秒`
  else if (lightSec < 3600) ltText = `${(lightSec / 60).toFixed(1)} 分钟`
  else if (lightSec < 86400) ltText = `${(lightSec / 3600).toFixed(1)} 小时`
  else if (lightSec < 86400 * 365) ltText = `${(lightSec / 86400).toFixed(1)} 天`
  else if (ly < 1e4) ltText = `${ly < 10 ? ly.toFixed(1) : Math.round(ly).toLocaleString()} 年`
  else if (ly < 1e8) {
    const wanY = ly / 1e4
    ltText = `${wanY >= 100 ? Math.round(wanY).toLocaleString() : wanY.toFixed(1)} 万年`
  } else {
    // 超过 138 亿光年进入宇宙膨胀共动视界区间，光行上限标注宇宙年龄 138 亿年
    const yiY = Math.min(138.0, ly / 1e8)
    ltText = `${yiY.toFixed(1)} 亿年`
  }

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

/**
 * 广义相对论爱因斯坦环引力透镜二维径向偏折纯函数（参考 Eric Bruneton / oseiskar 史瓦西弱-强场解析式）
 * 给定屏幕星点 (px, py) 与黑洞中心 (bhX, bhY)、事件视界半径 rsPx、爱因斯坦半径 rePx：
 * - 若落入光子捕获阴影内则返回 occluded = true；
 * - 否则按 θ = 0.5 * (β + sqrt(β² + 4·θ_E²)) 向外偏折并输出引力透镜增亮放大率 magnification。
 */
export function applyEinsteinLensing(
  px: number,
  py: number,
  bhX: number,
  bhY: number,
  rsPx: number,
  rePx: number
): { x: number; y: number; magnification: number; occluded: boolean } {
  if (rePx <= 1) return { x: px, y: py, magnification: 1, occluded: false }
  const dx = px - bhX
  const dy = py - bhY
  const distSq = dx * dx + dy * dy
  const maxInfluence = rePx * 5.2
  if (distSq > maxInfluence * maxInfluence) {
    return { x: px, y: py, magnification: 1, occluded: false }
  }
  const beta = Math.sqrt(distSq)
  if (beta < rsPx * 0.42) {
    return { x: px, y: py, magnification: 0, occluded: true }
  }
  const theta = 0.5 * (beta + Math.sqrt(distSq + 4 * rePx * rePx))
  if (theta < rsPx * 1.02) {
    return { x: px, y: py, magnification: 0, occluded: true }
  }
  const scale = beta > 1e-3 ? theta / beta : 1
  const u = beta / Math.max(1, rePx)
  const mag = Math.min(2.6, (u * u + 2) / Math.max(0.35, u * Math.sqrt(u * u + 4)))
  return {
    x: bhX + dx * scale,
    y: bhY + dy * scale,
    magnification: mag,
    occluded: false
  }
}

/** 史瓦西黑洞引力时间膨胀比 dτ/dt = sqrt(1 - R_s / r)，越逼近事件视界本征时间越慢 */
export function computeTimeDilation(distPx: number, rsPx: number): number {
  if (rsPx <= 0 || distPx <= rsPx * 1.01) return 0.08
  const ratio = rsPx / distPx
  return Math.max(0.08, Math.min(1, Math.sqrt(Math.max(0, 1 - ratio))))
}
