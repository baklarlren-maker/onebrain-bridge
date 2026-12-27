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
export type Row1SlotId = 'doubao' | 'gemini' | 'feishuWiki' | 'githubHome'
export type Row3SlotId = 'xList' | 'trending' | 'radar'
export type FocusToolSlotId = 'doubao' | 'gemini' | 'obsidian' | 'githubDesktop' | 'feishuMinutes'
export const ROW1_SLOTS: Row1SlotId[] = ['doubao', 'gemini', 'feishuWiki', 'githubHome']
export const UTIL_SLOTS: UtilSlotId[] = ['obsidian', 'githubDesktop', 'feishuMinutes']
export const ROW3_SLOTS: Row3SlotId[] = ['xList', 'trending', 'radar']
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
  | 'rowSplitter12'
  | 'rowSplitter23'
  | 'colSplitterCmd'

export type LayoutMode = 'deck' | 'panorama' | 'dual'
export type ShellRole = 'single' | 'primary' | 'secondary'
export type DeckId = 1 | 2 | 3 | 4
export type PresetId = 'default' | 'focus-code' | 'meeting'

export type ThemeId = 'deep-space' | 'cyber-mech' | 'mars-outpost'
export type LegacyThemeId = ThemeId | 'holo-blueprint'
export type ObservatoryWorld = 'cosmos' | 'cyber-mech' | 'mars-colony'
export type TintShieldLevel = 'off' | 'soft' | 'deep'
export type RowLayoutPref = 'accordion' | 'split'
export type FxTier = 'high' | 'mid' | 'low'
export type CompanionStyle = 'auto' | 'astronaut' | 'mech-bot' | 'off'
export type EffectiveCompanion = 'astronaut' | 'mech-bot' | 'off'
export type StageLayoutPref = 'focus' | 'tabs' | 'split'
export type UtilLayoutPref = 'tabs' | 'split'

export function normalizeThemeId(raw?: string | null): ThemeId {
  if (raw === 'mars-outpost') return 'mars-outpost'
  if (raw === 'cyber-mech' || raw === 'holo-blueprint') return 'cyber-mech'
  return 'deep-space'
}

export function defaultWorldForTheme(theme: ThemeId): ObservatoryWorld {
  if (theme === 'cyber-mech') return 'cyber-mech'
  if (theme === 'mars-outpost') return 'mars-colony'
  return 'cosmos'
}

export function defaultThemeForWorld(world: ObservatoryWorld): ThemeId {
  if (world === 'cyber-mech') return 'cyber-mech'
  if (world === 'mars-colony') return 'mars-outpost'
  return 'deep-space'
}

export interface CustomAvatarAssets {
  avatarDir: string
  commanderModel: string | null
  femaleAiModel: string | null
}

export interface LocalAiEngineHealth {
  whisperReady: boolean
  whisperPath: string
  doclingReady: boolean
  doclingPath: string
  ffmpegReady: boolean
  ffmpegPath: string
  ollamaInstalled: boolean
  ollamaPath: string
  ollamaOnline: boolean
  ollamaModels: string[]
  gpuAccelerated: boolean
}

export interface WhisperTranscribeResult {
  ok: boolean
  text: string
  markdown: string
  sourceName: string
  engine: string
  detail: string
}

export interface DoclingIngestResult {
  ok: boolean
  title: string
  markdownPreview: string
  notePath?: string
  relPath?: string
  obsidianUri?: string
  vaultName?: string
  engine: string
  detail: string
}

export interface SmartCommitSuggestion {
  ok: boolean
  message: string
  engine: 'ollama' | 'diff-heuristic'
  summary: string
}

export interface WorldNamedBeacon {
  id: string
  title: string
  vaultName: string
  createdAt: string
}

export interface WorldWorkEventLog {
  id: string
  ts: string
  kind: 'git' | 'task' | 'note' | 'ai'
  label: string
  reward: string
}

export interface WorldProgressSave {
  version: 1
  updatedAt: string
  gitCommitsCount: number
  tasksCompletedCount: number
  obsidianNotesSavedCount: number
  transcriptionsCount: number
  doclingIngestsCount: number
  marsColonistsBonus: number
  marsPropellantBonusTons: number
  marsFacilityLevels: Record<string, number>
  mechSyncBonusPct: number
  mechBonusCores: number
  cosmosNamedBeacons: WorldNamedBeacon[]
  recentWorkEvents: WorldWorkEventLog[]
}

export interface ShortcutAuditInfo {
  registered: string[]
  conflicts: string[]
}

export interface PlainActionOption {
  id: string
  titleZh: string
  descZh: string
  recommended?: boolean
  tone?: 'primary' | 'safe' | 'warn' | 'neutral'
  stepsPreviewZh: string[]
}

export interface PlainGitFileChangeZh {
  file: string
  statusZh: string
  meaningZh: string
  group: 'core' | 'config'
}

export interface PlainGitDiagnosis {
  repoName: string
  repoPath: string
  branch: string
  isPublicHint?: boolean
  changesCount: number
  aheadCount: number
  behindCount: number
  coreCount: number
  configCount: number
  categorySummaryZh: string
  headlineZh: string
  detailExplanationZh: string
  riskLevel: 'safe' | 'behind-remote' | 'sensitive-blocked' | 'clean'
  riskLabelZh: string
  blockedFiles: string[]
  changedFilesZh: PlainGitFileChangeZh[]
  suggestedCommitZh: string
  options: PlainActionOption[]
}

export interface GuidedGitExecResult {
  ok: boolean
  optionId: string
  headlineZh: string
  stepsLogZh: string[]
}

export interface BatchGitPlanItem {
  repoPath: string
  optionId: string
  customCommitZh?: string
}

export interface BatchGuidedGitResult {
  ok: boolean
  totalExecuted: number
  succeededCount: number
  headlineZh: string
  results: Array<{
    repoName: string
    repoPath: string
    ok: boolean
    headlineZh: string
    stepsLogZh: string[]
  }>
}

export interface IngestDraftPayload {
  title: string
  url: string
  source: string
  markdownBody: string
  summary?: string
  categoryHint?: string
}

export interface DoclingPreviewResult {
  ok: boolean
  canceled?: boolean
  title: string
  sourceFileName: string
  markdownBody: string
  engine: string
  detail: string
}

export interface PlainIngestDiagnosis {
  itemTitle: string
  itemUrl: string
  contentSummaryZh: string
  duplicateFound: boolean
  duplicateNotePath?: string
  duplicateVaultName?: string
  recommendedVaultPath: string
  recommendedVaultName: string
  recommendedFolder: string
  suggestedTags: string[]
  reasonZh: string
  canAutoGitSync: boolean
  matchedGitRepoName?: string
  matchedGitRepoPath?: string
  options: PlainActionOption[]
}

export interface GuidedIngestExecResult {
  ok: boolean
  headlineZh: string
  detailZh: string
  vaultName?: string
  notePath?: string
  obsidianUri?: string
  gitSynced?: boolean
  gitSyncHeadlineZh?: string
}

export interface VerifiedReferenceLink {
  title: string
  url: string
  publisher: string
}

export interface CognitiveQuestion {
  id: string
  question: string
  hint: string
  userAnswer?: string
  aiFeedback?: string
}

export interface CognitiveArticle {
  id: string
  kind: 'weekly-deep' | 'three-day-curiosity'
  createdAt: string
  topicKey: string
  domainTag: string
  difficultyLevel: number
  title: string
  subtitle: string
  executiveSummary: string[]
  shareOneLiner: string
  sections: Array<{ heading: string; bodyMarkdown: string }>
  crossDisciplineLinks: string[]
  openQuestions: CognitiveQuestion[]
  references: VerifiedReferenceLink[]
  generatedBy: string
}

export interface RichKnowledgeCard {
  id: string
  bucket: 'trending' | 'daily-radar'
  sourceLabel: string
  rawTitle: string
  zhTitle: string
  whatItDoesZh: string
  summaryBulletsZh: string[]
  keyModulesZh: string[]
  starsTotal?: number
  starsDeltaZh?: string
  language?: string
  updatedAtZh: string
  score: number
  escalated: boolean
  url: string
  references: VerifiedReferenceLink[]
}

export interface CognitiveMemorySummary {
  exploredTopicsCount: number
  masteredConcepts: string[]
  difficultyLevel: number
  reflectionsCount: number
  lastWeeklyAt?: string
  nextWeeklyDueAt: string
  lastCuriosityAt?: string
  nextCuriosityDueAt: string
  lastDailyDigestAt?: string
  schedulerActive: boolean
}

export interface CognitiveHubBundle {
  memory: CognitiveMemorySummary
  weeklyArticles: CognitiveArticle[]
  curiosityArticles: CognitiveArticle[]
  dailyDigestHeadlineZh: string
  dailyDigestBulletsZh: string[]
  richTrendingCards: RichKnowledgeCard[]
  richRadarCards: RichKnowledgeCard[]
}

export interface LiveWorkflowFileChange {
  id: string
  ts: string
  scope: 'obsidian' | 'repo'
  ownerName: string
  relPath: string
  fullPath: string
  obsidianUri?: string
  wordCount: number
  previewMarkdown: string
}

export interface LiveBilingualSegment {
  id: string
  ts: string
  sourceText: string
  zhTranslation: string
  engine: string
}

export interface CopilotMirrorSnapshot {
  updatedAt: string
  activeProjectName: string
  agentPulseZh: string
  recentFileFlows: LiveWorkflowFileChange[]
  featuredMarkdownTitle: string
  featuredMarkdownSource: string
  featuredMarkdownBody: string
  featuredObsidianUri?: string
  feishuWikiUrl: string
  liveSummaryBulletsZh: string[]
  bilingualSegments: LiveBilingualSegment[]
}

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
  row1ViewMode?: RowLayoutPref
  activeRow1Slot?: Row1SlotId
  utilViewMode?: UtilLayoutPref
  activeUtilSlot?: UtilSlotId
  row3ViewMode?: RowLayoutPref
  activeRow3Slot?: Row3SlotId
  sidebarCollapsed?: boolean
  panoRowWeights?: [number, number, number]
  commandWidthFrac?: number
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
  githubHome: 'GitHub · 我的仓库主页',
  xList: '破界认知与未知奇闻',
  trending: 'GitHub 飙升识字卡',
  radar: '每日前沿速览卡'
}

export const DECK_LABELS: Record<DeckId, string> = {
  1: 'AI 指挥',
  2: '知识与代码',
  3: '认知与情报',
  4: '总控联动'
}

export const PRESET_LABELS: Record<PresetId, string> = {
  default: '全景',
  'focus-code': '专注写代码',
  meeting: '🔗 总控联动'
}

export const THEME_LABELS: Record<ThemeId, string> = {
  'deep-space': '深空舰桥',
  'cyber-mech': '机甲纪元',
  'mars-outpost': '火星殖民'
}

export const WORLD_LABELS: Record<ObservatoryWorld, string> = {
  cosmos: '🌌 深空星海',
  'cyber-mech': '🤖 机甲纪元',
  'mars-colony': '🚀 火星殖民'
}

export const TINT_SHIELD_LABELS: Record<TintShieldLevel, string> = {
  off: '融色:关',
  soft: '融色:柔光',
  deep: '融色:深压白'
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
  remoteUrl?: string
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
  remoteUrl?: string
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
  cachedSources?: string[]
  errors: Record<string, string>
}

export interface WebSlotNavInfo {
  canGoBack: boolean
  canGoForward: boolean
  loading?: boolean
  error?: string
  currentUrl?: string
  zoomFactor?: number
  webEnabled?: boolean
  smartTint?: boolean
}

export interface AppHealthInfo {
  id: string
  label: string
  slot?: NativeSlotId | 'vpn'
  exe: string
  exists: boolean
  running: boolean
  detail?: string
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
  row1ViewMode: RowLayoutPref
  activeRow1Slot: Row1SlotId
  utilViewMode: UtilLayoutPref
  activeUtilSlot: UtilSlotId
  row3ViewMode: RowLayoutPref
  activeRow3Slot: Row3SlotId
  sidebarCollapsed: boolean
  magnet: MagnetPreview
  magnetTarget: SlotId | null
  hasMaximizedApp: boolean
  observatoryMode: boolean
  observatoryWorld: ObservatoryWorld
  tintShield: TintShieldLevel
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
  hasSwappedSlots?: boolean
  theme: ThemeId
  fxTier: 'auto' | FxTier
  effectiveFxTier: FxTier
  companionStyle: CompanionStyle
  effectiveCompanion: EffectiveCompanion
  sound: boolean
  onBattery: boolean
  webUrls: { feishuWiki: string; githubHome: string; xList: string; minutesUrl?: string }
  webNavState?: Partial<Record<'feishuWiki' | 'githubHome' | 'xList', WebSlotNavInfo>>
  appsHealth?: AppHealthInfo[]
  radarSettings: RadarSettings
  obsidianVaults: ObsidianVaultInfo[]
  customAvatars?: CustomAvatarAssets
  panoRowWeights?: [number, number, number]
  commandWidthFrac?: number
  localAiHealth?: LocalAiEngineHealth
  worldProgress?: WorldProgressSave
  shortcutAudit?: ShortcutAuditInfo
  cognitiveHub?: CognitiveHubBundle
  copilotMirror?: CopilotMirrorSnapshot
  projectRoot: string
  folderRenamed: boolean
  bridgePort?: number
  lastFx: FxEvent | null
  tagline: string
  machine: string
}
