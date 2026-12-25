// 星桥 · OneBrain Bridge v4 共享类型（主进程 / 渲染层 / 测试共用）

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

export type UtilSlotId = 'obsidian' | 'githubDesktop' | 'feishuMinutes'
export type FocusToolSlotId = 'doubao' | 'gemini' | 'obsidian' | 'githubDesktop' | 'feishuMinutes'
export const UTIL_SLOTS: UtilSlotId[] = ['obsidian', 'githubDesktop', 'feishuMinutes']
export const AI_STAGE_SLOTS: NativeSlotId[] = ['doubao', 'gemini']
export const FOCUS_TOOL_SLOTS: FocusToolSlotId[] = ['doubao', 'gemini', 'obsidian', 'githubDesktop', 'feishuMinutes']

export type RegionId =
  | 'ticker'
  | 'status'
  | 'sidebarProjects'
  | 'sidebarMini'
  | 'sidebarGuide'
  | 'sidebarRail'
  | 'focusDockStrip'

export type LayoutMode = 'deck' | 'panorama' | 'dual'
export type ShellRole = 'single' | 'primary' | 'secondary'
export type DeckId = 1 | 2 | 3 | 4
export type PresetId = 'default' | 'focus-code' | 'meeting'

export type ThemeId = 'deep-space' | 'holo-blueprint' | 'mars-outpost'
export type FxTier = 'high' | 'mid' | 'low'
export type CompanionStyle = 'auto' | 'astronaut' | 'mech-bot' | 'off'
export type EffectiveCompanion = 'astronaut' | 'mech-bot' | 'off'
export type StageLayoutPref = 'focus' | 'tabs' | 'split'
export type UtilLayoutPref = 'tabs' | 'split'

export interface LayoutInput {
  width: number
  height: number
  mode: LayoutMode
  role: ShellRole
  deck: DeckId
  preset: PresetId
  focus: SlotId | null
  stageViewMode?: StageLayoutPref
  activeStageSlot?: Partial<Record<DeckId, SlotId>>
  activeFocusTool?: FocusToolSlotId
  utilViewMode?: UtilLayoutPref
  activeUtilSlot?: UtilSlotId
  sidebarCollapsed?: boolean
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

export const COMPANION_LABELS: Record<CompanionStyle, string> = {
  auto: '伴飞:自动',
  astronaut: '🧑‍🚀 宇航员',
  'mech-bot': '🤖 机器人',
  off: '伴飞:关'
}

export type BootStatus = 'pending' | 'running' | 'ok' | 'warn' | 'fail'

export interface BootItem {
  id: string
  label: string
  status: BootStatus
  detail?: string
}

export type DockStatus = 'docked' | 'missing' | 'overflow' | 'hidden' | 'free' | 'maximized' | 'portal' | 'popout'

export interface DockInfo {
  status: DockStatus
  title?: string
  detail?: string
  minSize?: { w: number; h: number }
}

export interface MagnetPreview {
  targetSlot: SlotId | null
  draggedSlot: NativeSlotId | null
  kind: 'return' | 'swap' | null
}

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
  changedFiles?: string[]
  lastFetchedAt?: string
  needsFetch?: boolean
  lastCommit?: { hash: string; subject: string; date: string }
  error?: string
}

export type GitRepoActionKind = 'fetch' | 'pull' | 'commit' | 'push' | 'open-desktop'

export interface GitRepoActionResult {
  ok: boolean
  action: GitRepoActionKind
  repoPath: string
  detail: string
  blockedFiles?: string[]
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

export type BoardStatus = 'queued' | 'pasted' | 'running' | 'review' | 'done'

export const BOARD_STATUS_LABELS: Record<BoardStatus, string> = {
  queued: '待派发',
  pasted: '待确认',
  running: '执行中',
  review: '待验收',
  done: '已结案'
}

export const BOARD_NEXT_STATUS: Record<BoardStatus, BoardStatus> = {
  queued: 'pasted',
  pasted: 'running',
  running: 'review',
  review: 'done',
  done: 'done'
}

export type BoardRiskLevel = 'L1' | 'L2' | 'L3'

export interface BoardEntry {
  id: string
  ts: string
  from: string
  to: string
  ensembleId?: string
  kind: 'dispatch' | 'continue' | 'intel' | 'minutes' | 'review' | 'system'
  title?: string
  text: string
  status: BoardStatus
  riskLevel?: BoardRiskLevel
  resolution?: string
  artifacts?: string[]
  link?: string
}

export type EnsembleRole = 'main' | 'specialist' | 'shared'

export interface EnsembleDef {
  id: string
  name: string
  shortLabel: string
  role: EnsembleRole
  description: string
  targetSlot?: NativeSlotId
  deck?: DeckId
  action?: 'minutes' | 'radar' | 'm8-review' | 'git-check' | 'dispatch'
  promptTemplate?: string
}

export interface NoiseItem {
  id: string
  ts: string
  category: 'intel' | 'boot' | 'shortcut' | 'git' | 'system'
  title: string
  detail: string
  url?: string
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

export interface ObsidianNoteBrief {
  name: string
  relPath: string
  fullPath: string
  mtimeMs: number
}

export interface ObsidianVaultInfo {
  name: string
  path: string
  recentNotes?: ObsidianNoteBrief[]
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
  popoutSlot: NativeSlotId | null
  stageViewMode: StageLayoutPref
  activeStageSlot: Partial<Record<DeckId, SlotId>>
  activeFocusTool: FocusToolSlotId
  utilViewMode: UtilLayoutPref
  activeUtilSlot: UtilSlotId
  sidebarCollapsed: boolean
  magnet: MagnetPreview
  magnetTarget: SlotId | null
  hasMaximizedApp: boolean
  observatoryMode: boolean
  hasActivatedDock: boolean
  slotSnapshots: Partial<Record<NativeSlotId, string>>
  slotRepoBindings: Partial<Record<NativeSlotId, string[]>>
  layout: LayoutResult
  boot: BootItem[]
  booted: boolean
  dock: Partial<Record<NativeSlotId, DockInfo>>
  vpn: VpnState
  repos: RepoStatus[]
  projects: ProjectCardData[]
  intel: IntelBundle
  board: BoardEntry[]
  ensembles: EnsembleDef[]
  noise: NoiseItem[]
  miniSlot: SlotId | null
  theme: ThemeId
  fxTier: 'auto' | FxTier
  effectiveFxTier: FxTier
  companionStyle: CompanionStyle
  effectiveCompanion: EffectiveCompanion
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
