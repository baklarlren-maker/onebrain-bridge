// 星桥 · 共享类型（主进程 / 渲染层 / 测试共用）

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** 原生窗口格位 */
export type NativeSlotId =
  | 'command' // 反重力主窗口 = 总控
  | 'antigravity2' // 反重力第二窗口
  | 'doubao'
  | 'gemini'
  | 'obsidian'
  | 'githubDesktop'
  | 'feishuMinutes' // 飞书桌面原生窗口（妙记）

/** 网页 / HUD 格位 */
export type WebSlotId = 'feishuWiki' | 'githubHome' | 'xList' | 'trending' | 'radar'

export type SlotId = NativeSlotId | WebSlotId

export type RegionId = 'ticker' | 'status' | 'sidebarProjects' | 'sidebarMini' | 'sidebarGuide'

export type LayoutMode = 'deck' | 'panorama' | 'dual'
export type ShellRole = 'single' | 'primary' | 'secondary'
export type DeckId = 1 | 2 | 3 | 4
export type PresetId = 'default' | 'focus-code' | 'meeting'

export type ThemeId = 'deep-space' | 'holo-blueprint' | 'mars-outpost'
export type FxTier = 'high' | 'mid' | 'low'

export interface LayoutInput {
  width: number
  height: number
  mode: LayoutMode
  role: ShellRole
  deck: DeckId
  preset: PresetId
  focus: SlotId | null
  /** 小屏（stage.w < 1050）下原生多窗口甲板（①/②）优先单格大窗切标签，避免超出应用最小宽度 */
  stageViewMode?: 'tabs' | 'split'
  activeStageSlot?: Partial<Record<DeckId, SlotId>>
}

export interface LayoutResult {
  slots: Partial<Record<SlotId, Rect>>
  regions: Partial<Record<RegionId, Rect>>
}

export const NATIVE_SLOTS: NativeSlotId[] = [
  'command',
  'antigravity2',
  'doubao',
  'gemini',
  'obsidian',
  'githubDesktop',
  'feishuMinutes'
]

export const SLOT_LABELS: Record<SlotId, string> = {
  command: '反重力 · 总控',
  antigravity2: '反重力 · 窗口 2',
  doubao: '豆包',
  gemini: 'Gemini',
  obsidian: 'Obsidian',
  githubDesktop: 'GitHub Desktop',
  feishuMinutes: '飞书妙记 · 实时转写',
  feishuWiki: '飞书知识库',
  githubHome: 'GitHub 主页',
  xList: 'X 关注列表',
  trending: 'GitHub 飙升仓库',
  radar: '前沿科技雷达'
}

export const DECK_LABELS: Record<DeckId, string> = {
  1: 'AI 指挥',
  2: '知识与代码',
  3: '情报雷达',
  4: '会议转写'
}

export const PRESET_LABELS: Record<PresetId, string> = {
  default: '全景',
  'focus-code': '专注写代码',
  meeting: '会议转写'
}

export const THEME_LABELS: Record<ThemeId, string> = {
  'deep-space': '深空舰桥',
  'holo-blueprint': '全息蓝图',
  'mars-outpost': '火星基地'
}

export type BootStatus = 'pending' | 'running' | 'ok' | 'warn' | 'fail'

export interface BootItem {
  id: string
  label: string
  status: BootStatus
  detail?: string
}

export type DockStatus = 'docked' | 'missing' | 'overflow' | 'hidden' | 'free' | 'maximized'

export interface DockInfo {
  status: DockStatus
  title?: string
  detail?: string
}

export type StageLayoutPref = 'tabs' | 'split'

export interface VpnState {
  status: 'unknown' | 'connecting' | 'ok' | 'fail'
  node?: string
  delay?: number
  detail?: string
}

export interface RepoStatus {
  name: string
  path: string
  branch?: string
  ahead: number
  behind: number
  changes: number
  lastCommit?: { hash: string; subject: string; date: string }
  error?: string
}

export interface ProjectCardData {
  id: string
  name: string
  repoPath: string
  vaultName?: string
  branch?: string
  ahead: number
  behind: number
  changes: number
  commits: Array<{ hash: string; subject: string; date: string }>
  lastActive?: string
  stageSummary?: string
  inboxCount?: number
  continuePrompt: string
  error?: string
}

export type IntelSourceKind = 'trending' | 'github-rising' | 'hn' | 'hf' | 'arxiv' | 'local-insight'

export interface IntelItem {
  id: string
  source: IntelSourceKind
  title: string
  url: string
  summary?: string
  meta?: string
  score: number
  escalated: boolean
  fetchedAt: string
}

export interface IntelBundle {
  trending: IntelItem[]
  radar: IntelItem[]
  updatedAt?: string
  errors: Record<string, string>
}

export interface BoardEntry {
  id: string
  ts: string
  from: string
  to: string
  kind: 'dispatch' | 'continue' | 'intel' | 'minutes' | 'system'
  text: string
  status: 'queued' | 'pasted' | 'sent' | 'done'
  link?: string
}

export interface RadarSettings {
  keywords: string[]
  escalateThreshold: number
  maxEscalated: number
  sources: {
    hackerNews: boolean
    huggingFaceDailyPapers: boolean
    arxiv: boolean
    localInsights: boolean
  }
}

export interface ObsidianVaultInfo {
  name: string
  path: string
}

export interface FxEvent {
  id: number
  type: 'beam' | 'warp' | 'teleport' | 'handoff'
  fromSlot?: SlotId
  toSlot?: SlotId
  label?: string
  ts: number
}

export interface ShellState {
  mode: LayoutMode
  role: ShellRole
  deck: DeckId
  preset: PresetId
  focus: SlotId | null
  stageViewMode: StageLayoutPref
  activeStageSlot: Partial<Record<DeckId, SlotId>>
  magnetTarget: SlotId | null
  hasMaximizedApp: boolean
  layout: LayoutResult
  boot: BootItem[]
  booted: boolean
  dock: Partial<Record<NativeSlotId, DockInfo>>
  vpn: VpnState
  repos: RepoStatus[]
  projects: ProjectCardData[]
  intel: IntelBundle
  board: BoardEntry[]
  miniSlot: SlotId | null
  theme: ThemeId
  fxTier: 'auto' | FxTier
  effectiveFxTier: FxTier
  sound: boolean
  onBattery: boolean
  webUrls: { feishuWiki: string; githubHome: string; xList: string }
  radarSettings: RadarSettings
  obsidianVaults: ObsidianVaultInfo[]
  projectRoot: string
  folderRenamed: boolean
  bridgePort?: number
  lastFx: FxEvent | null
  tagline: string
  machine: string
}
