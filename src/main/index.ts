import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, desktopCapturer, dialog, powerMonitor, screen, shell } from 'electron'
import {
  diagnoseAllGitReposInPlainChinese,
  diagnoseGitRepoInPlainChinese,
  diagnoseObsidianIngestInPlainChinese,
  executeBatchGuidedGitOptions,
  executeGuidedGitOption,
  executeGuidedObsidianIngestWithOptionalGit
} from './advisor'
import { MessageBoard } from './board'
import {
  loadConfig,
  loadDisplayPrefs,
  saveDisplayPrefs,
  saveLocalAppExe,
  saveLocalRepos,
  saveLocalWebUrls,
  type LoadedConfig
} from './config'
import { CopilotMirrorManager } from './copilotMirror'
import { LocalBridgeServer } from './dispatch/bridge'
import { safePasteToFocusedWindow } from './dispatch/paste'
import { buildDisplaySignature, type DisplayDescriptor } from './dock/displays'
import { DockEngine } from './dock/engine'
import { focusWindow, getForegroundHwnd, hwndFromBuffer } from './dock/win32'
import { loadEnsembles } from './ensembles'
import { executeGitRepoAction, openRepoInGitHubDesktop, scanAllRepos } from './git/status'
import {
  askCardAiQuestion,
  buildCognitiveHubBundle,
  enrichTopCardsWithOllamaInBackground,
  ensureScheduledCognitiveContent,
  generateThreeDayCuriosityArticle,
  generateWeeklyDeepArticle,
  submitCognitiveReflection
} from './intel/cognitiveEngine'
import { fetchAllIntel, loadCachedIntelBundle, readRadarSettings, saveRadarSettings } from './intel/fetcher'
import { registerBridgeIpc } from './ipc'
import { launchSingleApp } from './launcher'
import {
  extractDocumentToMarkdownWithDocling,
  generateSmartCommitMessage,
  getCachedLocalAiHealth,
  ingestDocumentToObsidianWithDocling,
  probeLocalAiHealth,
  startLocalOllamaDaemon,
  transcribeMediaWithWhisper,
  transcribeMicBufferWithWhisper
} from './localAiTools'
import { buildObsidianFileUri, discoverObsidianVaults, saveIntelNoteToVault } from './obsidian'
import { scanAllProjectCards } from './projects'
import { registerBridgeShortcuts, unregisterBridgeShortcuts } from './shortcuts'
import { BridgeTray } from './tray'
import { syncExternalAppsToDark, syncThemeAcrossEcosystem } from './themeSync'
import { connectPreferredVpn, getVpnStatus, wakeStandaloneVpnApp } from './vpn/clash'
import { WebViewManager } from './webviews'
import {
  createDefaultWorldProgress,
  loadWorldProgress,
  persistMarsFacilityUpgrade,
  recordWorkFlywheelEvent
} from './worldProgress'
import { computeLayout, DECK_SLOTS, pickMode } from '../shared/layout'
import {
  defaultThemeForWorld,
  defaultWorldForTheme,
  FOCUS_TOOL_SLOTS,
  NATIVE_SLOTS,
  normalizeThemeId,
  SLOT_LABELS,
  type AppHealthInfo,
  type BoardEntry,
  type BoardStatus,
  type BootItem,
  type CompanionStyle,
  type CustomAvatarAssets,
  type DeckId,
  type DockInfo,
  type EffectiveCompanion,
  type EnsembleDef,
  type FocusToolSlotId,
  type FxEvent,
  type FxTier,
  type GitRepoActionKind,
  type GitRepoActionResult,
  type IntelBundle,
  type LayoutMode,
  type LayoutResult,
  type MagnetPreview,
  type NativeSlotId,
  type NoiseItem,
  type ObservatoryWorld,
  type ObsidianVaultInfo,
  type PresetId,
  type ProjectCardData,
  type RadarSettings,
  type RepoStatus,
  type Row1SlotId,
  type Row3SlotId,
  type RowLayoutPref,
  type ShellRole,
  type ShellState,
  type ShortcutAuditInfo,
  type SlotId,
  type StageLayoutPref,
  type ThemeId,
  type TintShieldLevel,
  type UtilLayoutPref,
  type UtilSlotId,
  type VpnState,
  type WorldProgressSave
} from '../shared/types'

interface ShellInstance {
  role: ShellRole
  displayId: number
  win: BrowserWindow
  hwnd: number
  layout: LayoutResult
}

const dockEngine = new DockEngine()
const webViews = new WebViewManager()
const bridgeServer = new LocalBridgeServer()
const tray = new BridgeTray()

let board: MessageBoard
let loaded: LoadedConfig
let projectRoot = process.cwd()
let ensembles: EnsembleDef[] = []
let quitting = false

let mode: LayoutMode = 'deck'
let modeOverride: 'auto' | LayoutMode = 'auto'
let deck: DeckId = 1
let preset: PresetId = 'default'
let focus: SlotId | null = null
let popoutSlot: NativeSlotId | null = null
let stageViewMode: StageLayoutPref = 'focus'
let activeStageSlot: Partial<Record<DeckId, SlotId>> = { 1: 'doubao', 2: 'feishuWiki' }
let activeFocusTool: FocusToolSlotId = 'doubao'
let row1ViewMode: RowLayoutPref = 'accordion'
let activeRow1Slot: Row1SlotId = 'doubao'
let utilViewMode: UtilLayoutPref = 'tabs'
let activeUtilSlot: UtilSlotId = 'obsidian'
let row3ViewMode: RowLayoutPref = 'accordion'
let activeRow3Slot: Row3SlotId = 'radar'
let sidebarCollapsed = false
let panoRowWeights: [number, number, number] | undefined = undefined
let commandWidthFrac: number | undefined = undefined
let worldProgress: WorldProgressSave = createDefaultWorldProgress()
let shortcutAudit: ShortcutAuditInfo = { registered: [], conflicts: [] }
let pillPos: { x: number; y: number } | null = null
let pillDismissed = false
let miniSlot: SlotId | null = null
let magnet: MagnetPreview = { targetSlot: null, draggedSlot: null, kind: null }
let hasMaximizedApp = false
let observatoryMode = true
let observatoryWorld: ObservatoryWorld = 'cosmos'
let tintShield: TintShieldLevel = 'off'
let tintShieldExplicit = false
let cachedCustomAvatars: CustomAvatarAssets | null = null
let hasActivatedDock = false
let slotSnapshots: Partial<Record<NativeSlotId, string>> = {}
let slotRepoBindings: Partial<Record<NativeSlotId, string[]>> = {}
let passiveScanTicks = 0
let assemblePollTimers: NodeJS.Timeout[] = []
const pausedSenders = new Set<number>()
const isModalOpen = (): boolean => pausedSenders.size > 0
let displaySig = ''
let slotSwapHistory: Array<[SlotId, SlotId]> = []
let bootRunToken = 0
let lastRestoreAt = 0
let cachedRadarSettings: RadarSettings = {
  keywords: [],
  escalateThreshold: 55,
  maxEscalated: 6,
  sources: { hackerNews: true, huggingFaceDailyPapers: true, arxiv: true, localInsights: true }
}
let cachedObsidianVaults: ObsidianVaultInfo[] = []
let activeTrayCallbacks: {
  onShowBridge: () => void
  onAssembleBridge: () => void
  onToggleObservatory: () => void
  onRedockAll: () => void
  onToggleSound: () => void
  onQuit: () => void
} | null = null

let theme: ThemeId = 'deep-space'
let fxTier: 'auto' | FxTier = 'auto'
let companionStyle: CompanionStyle = 'auto'
let sound = true
let onBattery = false
let lowFpsDetected = false
let fxCounter = 0
let lastFx: FxEvent | null = null

let bootItems: BootItem[] = []
let booted = false
let dockStatuses: Partial<Record<NativeSlotId, DockInfo>> = {}
let vpnState: VpnState = { status: 'unknown' }
let repoStatuses: RepoStatus[] = []
let projectCards: ProjectCardData[] = []
let intelBundle: IntelBundle = { trending: [], radar: [], errors: {} }
let noisePool: NoiseItem[] = []

const shells: ShellInstance[] = []
let fxOverlayWin: BrowserWindow | null = null
let fxHideTimer: NodeJS.Timeout | null = null
let returnPillWin: BrowserWindow | null = null
let resizeDebounce: NodeJS.Timeout | null = null
let focusRaiseTimer: NodeJS.Timeout | null = null
const copilotMirror = new CopilotMirrorManager()
let cognitiveInterval: NodeJS.Timeout | null = null
let magnetInterval: NodeJS.Timeout | null = null
let gitInterval: NodeJS.Timeout | null = null
let vpnInterval: NodeJS.Timeout | null = null
let intelInterval: NodeJS.Timeout | null = null
let magnetTickBusy = false

const isSmokeMode = process.argv.includes('--smoke')
const isNoLaunchMode = process.argv.includes('--no-launch')
const isPassiveDockMode = process.argv.includes('--passive-dock')
const testCfgIdx = process.argv.indexOf('--test-config')
const testConfigPath = testCfgIdx >= 0 ? process.argv[testCfgIdx + 1] : ''
const smokeOutIdx = process.argv.indexOf('--smoke-out')
const smokeOutPath = smokeOutIdx >= 0 ? process.argv[smokeOutIdx + 1] : ''
const smokeShotIdx = process.argv.indexOf('--smoke-shot')
const smokeShotPath = smokeShotIdx >= 0 ? process.argv[smokeShotIdx + 1] : ''

function resolveProjectRoot(): string {
  const candidates = [process.cwd(), app.getAppPath(), path.resolve(app.getAppPath(), '..')]
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'config.example.json'))) return dir
  }
  return process.cwd()
}

function getEffectiveFxTier(): FxTier {
  if (fxTier !== 'auto') return fxTier
  if (lowFpsDetected) return 'low'
  if (onBattery) return 'mid'
  return 'high'
}

function getEffectiveCompanion(): EffectiveCompanion {
  if (companionStyle !== 'auto') return companionStyle
  return theme === 'deep-space' ? 'astronaut' : 'mech-bot'
}

function pushNoise(category: NoiseItem['category'], title: string, detail: string, url?: string): void {
  const item: NoiseItem = {
    id: crypto.randomBytes(3).toString('hex'),
    ts: new Date().toISOString(),
    category,
    title,
    detail,
    url
  }
  noisePool = [item, ...noisePool.filter((x) => x.title !== title)].slice(0, 50)
}

function getDisplayDescriptors(): DisplayDescriptor[] {
  const primaryId = screen.getPrimaryDisplay().id
  return screen
    .getAllDisplays()
    .map((d) => ({
      id: d.id,
      bounds: { x: d.bounds.x, y: d.bounds.y, w: d.bounds.width, h: d.bounds.height },
      workArea: { x: d.workArea.x, y: d.workArea.y, w: d.workArea.width, h: d.workArea.height },
      scaleFactor: d.scaleFactor,
      isPrimary: d.id === primaryId
    }))
    .sort((a, b) => (a.isPrimary === b.isPrimary ? a.id - b.id : a.isPrimary ? -1 : 1))
}

function buildAppsHealth(): AppHealthInfo[] {
  const out: AppHealthInfo[] = []
  for (const [id, entry] of Object.entries(loaded.config.apps)) {
    const exe = (entry.exe || '').trim()
    const exists = Boolean(exe && fs.existsSync(exe))
    const st = dockStatuses[entry.slot]?.status
    const running = Boolean(st && st !== 'missing')
    out.push({
      id,
      label: entry.label,
      slot: entry.slot,
      exe,
      exists,
      running,
      detail: running ? '运行中' : exists ? '就绪待启' : '未找到路径'
    })
  }
  const vpnExe = (loaded.config.vpn.exe || '').trim()
  const vpnExists = Boolean(vpnExe && fs.existsSync(vpnExe))
  const vpnRunning = vpnState.status === 'ok'
  out.push({
    id: 'vpn',
    label: vpnExe ? `网络代理 (${path.basename(vpnExe)})` : '网络代理',
    slot: 'vpn',
    exe: vpnExe,
    exists: vpnExists,
    running: vpnRunning,
    detail: vpnRunning
      ? `${vpnState.node ?? '在线'}${vpnState.delay ? ` · ${vpnState.delay}ms` : ''}`
      : vpnExists
        ? '已安装未连接'
        : '系统代理模式'
  })
  return out
}

function getShellState(shellInst: ShellInstance): ShellState {
  const foldedIntelNoise: NoiseItem[] = [
    ...intelBundle.trending.filter((x) => !x.escalated).slice(0, 8),
    ...intelBundle.radar.filter((x) => !x.escalated).slice(0, 10)
  ].map((it) => ({
    id: `ni:${it.id}`,
    ts: it.fetchedAt,
    category: 'intel',
    title: it.title,
    detail: `${it.meta ?? it.source} · 相关性 ${it.score} 分（已降噪折叠）`,
    url: it.url
  }))

  return {
    mode,
    role: shellInst.role,
    deck,
    preset,
    focus,
    popoutSlot,
    stageViewMode,
    activeStageSlot,
    activeFocusTool,
    row1ViewMode,
    activeRow1Slot,
    utilViewMode,
    activeUtilSlot,
    row3ViewMode,
    activeRow3Slot,
    sidebarCollapsed,
    magnet,
    magnetTarget: magnet.targetSlot,
    hasMaximizedApp,
    observatoryMode,
    observatoryWorld,
    tintShield,
    hasActivatedDock,
    slotSnapshots,
    slotRepoBindings,
    layout: shellInst.layout,
    boot: bootItems,
    booted,
    dock: dockStatuses,
    vpn: vpnState,
    repos: repoStatuses,
    projects: projectCards,
    intel: intelBundle,
    board: board ? board.list(40) : [],
    ensembles,
    noise: [...noisePool, ...foldedIntelNoise].slice(0, 60),
    miniSlot,
    hasSwappedSlots: slotSwapHistory.length > 0,
    theme,
    fxTier,
    effectiveFxTier: getEffectiveFxTier(),
    companionStyle,
    effectiveCompanion: getEffectiveCompanion(),
    sound,
    onBattery,
    webUrls: {
      ...loaded.config.web,
      minutesUrl: loaded.config.apps.feishu?.minutesUrl ?? ''
    },
    webNavState: webViews.getNavState(),
    appsHealth: buildAppsHealth(),
    radarSettings: cachedRadarSettings,
    obsidianVaults: cachedObsidianVaults,
    customAvatars: cachedCustomAvatars ?? scanCustomAvatars(),
    panoRowWeights,
    commandWidthFrac,
    localAiHealth: getCachedLocalAiHealth(),
    worldProgress,
    shortcutAudit,
    cognitiveHub: buildCognitiveHubBundle(projectRoot, intelBundle, true),
    copilotMirror: copilotMirror.getSnapshot({
      boardEntries: board ? board.list(12) : [],
      feishuWikiUrl: loaded.config.web.feishuWiki,
      defaultRepoName: loaded.config.repos[0]?.name || '星桥工作区'
    }),
    projectRoot,
    folderRenamed: path.basename(projectRoot).includes('星桥'),
    bridgePort: bridgeServer.getPort() || undefined,
    lastFx,
    tagline: loaded.config.tagline,
    machine: loaded.machine
  }
}

function scanCustomAvatars(): CustomAvatarAssets {
  const avatarDir = path.join(projectRoot, '.starbridge-state', 'avatars')
  try {
    fs.mkdirSync(avatarDir, { recursive: true })
    const guideFile = path.join(avatarDir, 'README_3D双角色模型挂载说明.md')
    if (!fs.existsSync(guideFile)) {
      fs.writeFileSync(
        guideFile,
        [
          '# 星桥 · 机甲纪元 3D 双角色模型直挂仓 (.glb / .gltf / .vrm)',
          '',
          '将你在另一窗口建模导出的 3D 人物文件放入本目录，星桥「🤖 机甲纪元」将自动识别挂载状态：',
          '- 指挥官（我）：文件名包含 `commander`、`me`、`hero` 或 `male`（如 `commander_me.glb`）',
          '- 女 AI 机器人分身：文件名包含 `valkyrie`、`ai`、`female`、`twin` 或 `avatar`（如 `valkyrie_female_ai.vrm` / `.glb`）',
          '- 推荐格式：glTF 2.0 二进制 `.glb`（Draco 压缩）或标准人形 `.vrm`（支持 three-vrm 骨骼与表情口型驱动）。',
          ''
        ].join('\n'),
        'utf-8'
      )
    }
    const files = fs
      .readdirSync(avatarDir)
      .filter((f) => /\.(glb|gltf|vrm)$/i.test(f))
      .sort()
    const commander =
      files.find((f) => /commander|hero|\bme\b|male|prime/i.test(f)) ?? null
    const femaleAi =
      files.find((f) => f !== commander && /valkyrie|ai|female|twin|girl|bot|avatar/i.test(f)) ??
      files.find((f) => f !== commander) ??
      null
    cachedCustomAvatars = {
      avatarDir,
      commanderModel: commander,
      femaleAiModel: femaleAi
    }
  } catch {
    cachedCustomAvatars = { avatarDir, commanderModel: null, femaleAiModel: null }
  }
  return cachedCustomAvatars
}

function isBridgeOrDockedForeground(): boolean {
  const fg = getForegroundHwnd()
  if (!fg) return true
  if (shells.some((s) => !s.win.isDestroyed() && s.hwnd === fg)) return true
  if (fxOverlayWin && !fxOverlayWin.isDestroyed() && hwndFromBuffer(fxOverlayWin.getNativeWindowHandle()) === fg) {
    return true
  }
  for (const slot of NATIVE_SLOTS) {
    if (dockStatuses[slot]?.status === 'docked' && dockEngine.getHwnd(slot) === fg) {
      return true
    }
  }
  return false
}

function shouldKeepTintOverlayVisible(): boolean {
  if (isSmokeMode) return false
  const primary = shells[0]
  if (!primary || primary.win.isDestroyed() || !primary.win.isVisible() || primary.win.isMinimized()) {
    return false
  }
  return (
    booted &&
    !observatoryMode &&
    !isModalOpen() &&
    !hasMaximizedApp &&
    popoutSlot === null &&
    tintShield !== 'off' &&
    isBridgeOrDockedForeground()
  )
}

function syncTintOverlayWindow(): void {
  if (!fxOverlayWin || fxOverlayWin.isDestroyed() || !shells[0]) return
  if (shouldKeepTintOverlayVisible()) {
    fxOverlayWin.setBounds(shells[0].win.getContentBounds(), false)
    if (!fxOverlayWin.isVisible()) fxOverlayWin.showInactive()
  } else if (!fxHideTimer && fxOverlayWin.isVisible()) {
    fxOverlayWin.hide()
  }
}

function broadcastState(): void {
  for (const s of shells) {
    if (!s.win.isDestroyed()) s.win.webContents.send('bridge:state', getShellState(s))
  }
  if (fxOverlayWin && !fxOverlayWin.isDestroyed() && shells[0]) {
    syncTintOverlayWindow()
    fxOverlayWin.webContents.send('bridge:state', {
      layout: shells[0].layout,
      dock: dockStatuses,
      theme,
      tintShield,
      observatoryMode,
      hasMaximizedApp
    })
  }
  syncReturnPill()
}

function emitFx(event: Omit<FxEvent, 'id' | 'ts'>): void {
  const fx: FxEvent = { ...event, id: ++fxCounter, ts: Date.now() }
  lastFx = fx
  for (const s of shells) {
    if (!s.win.isDestroyed()) s.win.webContents.send('bridge:fx', fx)
  }
  if (fxOverlayWin && !fxOverlayWin.isDestroyed() && getEffectiveFxTier() !== 'low') {
    const primary = shells[0]
    if (primary && !primary.win.isDestroyed() && primary.win.isVisible() && !primary.win.isMinimized()) {
      fxOverlayWin.setBounds(primary.win.getContentBounds(), false)
      if (!fxOverlayWin.isVisible()) fxOverlayWin.showInactive()
      fxOverlayWin.webContents.send('bridge:fx', fx)
      if (fxHideTimer) clearTimeout(fxHideTimer)
      fxHideTimer = setTimeout(() => {
        fxHideTimer = null
        if (fxOverlayWin && !fxOverlayWin.isDestroyed() && !shouldKeepTintOverlayVisible()) {
          fxOverlayWin.hide()
        }
      }, fx.type === 'handoff' ? 1150 : 750)
    }
  }
}

function applySlotSwaps(layout: LayoutResult): LayoutResult {
  if (slotSwapHistory.length === 0) return layout
  const slots = { ...layout.slots }
  for (const [a, b] of slotSwapHistory) {
    if (slots[a] && slots[b]) {
      const tmp = slots[a]
      slots[a] = slots[b]
      slots[b] = tmp
    }
  }
  return { ...layout, slots }
}

function recomputeLayouts(): void {
  for (const s of shells) {
    if (s.win.isDestroyed()) continue
    const cb = s.win.getContentBounds()
    const base = computeLayout({
      width: cb.width,
      height: cb.height,
      mode,
      role: s.role,
      deck,
      preset,
      focus,
      stageViewMode,
      activeStageSlot,
      activeFocusTool,
      row1ViewMode,
      activeRow1Slot,
      utilViewMode,
      activeUtilSlot,
      row3ViewMode,
      activeRow3Slot,
      sidebarCollapsed,
      panoRowWeights,
      commandWidthFrac
    })
    s.layout = applySlotSwaps(base)
  }
}

const PILL_W = 272
const PILL_H = 34

function clampPillPos(x: number, y: number): { x: number; y: number } {
  const wa = screen.getPrimaryDisplay().workArea
  return {
    x: Math.max(wa.x + 8, Math.min(wa.x + wa.width - PILL_W - 8, Math.round(x))),
    y: Math.max(wa.y + 8, Math.min(wa.y + wa.height - PILL_H - 8, Math.round(y)))
  }
}

function defaultPillPos(): { x: number; y: number } {
  // 默认停靠在工作区右下安全空白角（绝不挡住顶部 Chrome 标签栏、软件标题栏和最小化/关闭键）
  const wa = screen.getPrimaryDisplay().workArea
  return clampPillPos(wa.x + wa.width - PILL_W - 18, wa.y + wa.height - PILL_H - 14)
}

function syncReturnPill(): void {
  if (!returnPillWin || returnPillWin.isDestroyed()) return
  const primaryVisible = shells[0] && !shells[0].win.isDestroyed() && shells[0].win.isVisible()
  const shouldShow =
    booted &&
    !observatoryMode &&
    Boolean(primaryVisible) &&
    (hasMaximizedApp || focus !== null || popoutSlot !== null)
  if (!shouldShow) {
    pillDismissed = false
    if (returnPillWin.isVisible()) returnPillWin.hide()
    return
  }
  if (pillDismissed) {
    if (returnPillWin.isVisible()) returnPillWin.hide()
    return
  }
  const pos = pillPos ? clampPillPos(pillPos.x, pillPos.y) : defaultPillPos()
  returnPillWin.setBounds({ x: pos.x, y: pos.y, width: PILL_W, height: PILL_H }, false)
  if (!returnPillWin.isVisible()) returnPillWin.showInactive()
}

/** Windows 前景脉冲破顶（focus=false 时仅破顶不抢 Chromium 异步焦点，杜绝归位后外壳晚到盖住实窗） */
function pulseShellToForeground(win: BrowserWindow, focusShell = true): void {
  if (win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.setAlwaysOnTop(true, 'screen-saver')
  if (focusShell) {
    win.show()
    win.focus()
  } else {
    win.showInactive()
  }
  win.setAlwaysOnTop(false)
}

function clearAllModalLocks(): void {
  pausedSenders.clear()
  webViews.setOverlayPaused(popoutSlot !== null)
  for (const s of shells) {
    if (!s.win.isDestroyed()) s.win.webContents.send('bridge:close-overlays')
  }
}

/** 破除 Windows 11 外部前台窗口 Z 序锁：在缩回弹起窗或退出单框全屏前先把星桥主壳脉冲提至顶层 */
function pulsePrimaryShellBeforeRetract(): void {
  if (shells[0] && !shells[0].win.isDestroyed() && shells[0].win.isVisible()) {
    pulseShellToForeground(shells[0].win, false)
  }
}

/**
 * 缩回前 / 切小格前抓拍真实原生窗高清快照（PNG DataURL），
 * 彻底消灭 Chromium/Electron 窗口藏壳后因 WindowOcclusionTracker 停绘导致的 DWM 空白框！
 */
async function captureSlotSnapshot(slot: NativeSlotId): Promise<void> {
  if (isSmokeMode) return
  const managed = dockEngine.getManaged(slot)
  if (!managed) return
  try {
    const sources = await desktopCapturer.getSources({
      types: ['window'],
      thumbnailSize: { width: 960, height: 600 }
    })
    const hwndPrefix = `window:${managed.hwnd}:`
    const found =
      sources.find((s) => s.id.startsWith(hwndPrefix)) ??
      sources.find((s) => managed.title && s.name && s.name.toLowerCase() === managed.title.toLowerCase()) ??
      sources.find((s) => managed.title && s.name && s.name.toLowerCase().includes(managed.title.toLowerCase().slice(0, 16)))
    if (!found) return
    const size = found.thumbnail.getSize()
    if (size.width < 40 || size.height < 40) return
    // 过滤因 Chromium WindowOcclusionTracker 停绘产生的纯黑 / 纯深灰(#24292e)单色死帧，绝不把黑屏存为预览图
    const sample = found.thumbnail.resize({ width: 32, height: 20 }).toBitmap()
    if (sample.length >= 16) {
      const b0 = sample[0]
      const g0 = sample[1]
      const r0 = sample[2]
      let variedPixels = 0
      const totalPixels = Math.floor(sample.length / 4)
      for (let i = 0; i < sample.length; i += 4) {
        if (
          Math.abs(sample[i] - b0) > 14 ||
          Math.abs(sample[i + 1] - g0) > 14 ||
          Math.abs(sample[i + 2] - r0) > 14
        ) {
          variedPixels += 1
        }
      }
      if (variedPixels < totalPixels * 0.06) return
    }
    const url = found.thumbnail.toDataURL()
    if (url && url.length > 256) {
      slotSnapshots = { ...slotSnapshots, [slot]: url }
    }
  } catch {
    // 忽略抓拍权限或瞬时窗口失效异常
  }
}

function clearAssembleTimers(): void {
  for (const t of assemblePollTimers) clearTimeout(t)
  assemblePollTimers = []
}

function launchSlotWithPoll(slot: NativeSlotId): { ok: boolean; error?: string } {
  const entry = Object.values(loaded.config.apps).find((a) => a.slot === slot)
  if (!entry) return { ok: false, error: '未找到应用配置' }
  const res = launchSingleApp(entry)
  if (res.ok) {
    const delays = [1500, 3500, 5000, 8000, 11500, 14500]
    let docked = false
    let retried = false
    for (const ms of delays) {
      const t = setTimeout(() => {
        if (docked || !booted || observatoryMode) return
        syncDocking({ force: true })
        const st = dockStatuses[slot]?.status
        if (st && st !== 'missing') {
          docked = true
          emitFx({ type: 'teleport', toSlot: slot, label: `⚡ ${entry.label} 已自动入位` })
        } else if (ms >= 5000 && !retried) {
          retried = true
          launchSingleApp(entry)
        }
      }, ms)
      assemblePollTimers.push(t)
    }
  }
  return res
}

function syncDocking(options: { force?: boolean } = {}): void {
  if (shells.length === 0) return
  recomputeLayouts()
  const isCopilotMirrorMode =
    preset === 'meeting' || (mode === 'deck' && preset === 'default' && deck === 4)
  const activeShells = shells
    .filter((s) => !s.win.isDestroyed() && s.win.isVisible() && !s.win.isMinimized())
    .map((s) => {
      const cb = s.win.getContentBounds()
      const disp = screen.getDisplayMatching(cb)
      // 在「🔗 总控联动」模式下，右侧整块大舞台由星桥原生四联流动镜/同声翻译舱接管，不让外部飞书窗口覆盖右侧舞台
      const dockLayout = isCopilotMirrorMode
        ? {
            ...s.layout,
            slots: Object.fromEntries(
              Object.entries(s.layout.slots).filter(([k]) => k !== 'feishuMinutes')
            )
          }
        : s.layout
      return {
        hwnd: s.hwnd,
        originDip: { x: cb.x, y: cb.y },
        sizeDip: { w: cb.width, h: cb.height },
        scaleFactor: disp.scaleFactor,
        layout: dockLayout
      }
    })

  // 开机深空待命态 / 🌌 星海观景态：绝不挪动或抢占外部软件，仅被动探测在线态并保持外壳在前
  if (observatoryMode) {
    if (booted) {
      dockStatuses = dockEngine.getPassiveStatuses(loaded.config.apps)
      hasMaximizedApp = false
      if (hasActivatedDock && activeShells[0]) {
        dockEngine.elevateShellOverAll(activeShells[0].hwnd)
      }
    }
    webViews.setOverlayPaused(true)
    broadcastState()
    return
  }

  if (activeShells.length > 0 && booted && !isPassiveDockMode) {
    dockStatuses = dockEngine.applyLayout(loaded.config.apps, activeShells, {
      force: options.force,
      suppressRaise: isModalOpen(),
      popoutSlot,
      theme
    })
    hasMaximizedApp = Object.values(dockStatuses).some((d) => d?.status === 'maximized')
  } else if (isPassiveDockMode && booted) {
    dockStatuses = dockEngine.getPassiveStatuses(loaded.config.apps)
  }
  webViews.setThemeAndTint(theme, tintShield)
  webViews.setOverlayPaused(isModalOpen() || popoutSlot !== null)
  webViews.sync(
    loaded.config.web,
    shells.map((s) => ({ win: s.win, layout: s.layout })),
    booted && activeShells.length > 0
  )
  broadcastState()
}

function scheduleMoveResizeSync(): void {
  recomputeLayouts()
  webViews.sync(
    loaded.config.web,
    shells.map((s) => ({ win: s.win, layout: s.layout })),
    booted
  )
  if (resizeDebounce) clearTimeout(resizeDebounce)
  resizeDebounce = setTimeout(() => {
    resizeDebounce = null
    syncDocking()
  }, 180)
}

function loadRendererUrl(win: BrowserWindow, query = ''): void {
  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}${query}`)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'), {
      search: query.replace(/^\?/, '')
    })
  }
}

function createAuxiliaryWindows(primary: ShellInstance): void {
  if (isSmokeMode) return
  if (fxOverlayWin && !fxOverlayWin.isDestroyed()) fxOverlayWin.destroy()
  if (returnPillWin && !returnPillWin.isDestroyed()) returnPillWin.destroy()

  const cb = primary.win.getContentBounds()
  fxOverlayWin = new BrowserWindow({
    x: cb.x,
    y: cb.y,
    width: cb.width,
    height: cb.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  fxOverlayWin.setIgnoreMouseEvents(true)
  fxOverlayWin.setAlwaysOnTop(true, 'screen-saver')
  dockEngine.registerShellHwnd(hwndFromBuffer(fxOverlayWin.getNativeWindowHandle()))
  loadRendererUrl(fxOverlayWin, '?overlay=1')

  returnPillWin = new BrowserWindow({
    width: PILL_W,
    height: PILL_H,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    focusable: true,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  returnPillWin.setAlwaysOnTop(true, 'floating')
  returnPillWin.on('moved', () => {
    if (!returnPillWin || returnPillWin.isDestroyed()) return
    const b = returnPillWin.getBounds()
    pillPos = clampPillPos(b.x, b.y)
    persistPrefs()
  })
  dockEngine.registerShellHwnd(hwndFromBuffer(returnPillWin.getNativeWindowHandle()))
  loadRendererUrl(returnPillWin, '?pill=1')
}

function hideToTray(): void {
  dockEngine.resetDragState()
  magnet = { targetSlot: null, draggedSlot: null, kind: null }
  if (fxOverlayWin && !fxOverlayWin.isDestroyed()) fxOverlayWin.hide()
  if (returnPillWin && !returnPillWin.isDestroyed()) returnPillWin.hide()
  for (const s of shells) {
    if (!s.win.isDestroyed()) s.win.hide()
  }
}

function restoreEverythingToBridge(forceRedock = true): void {
  const now = Date.now()
  if (now - lastRestoreAt < 350) return
  lastRestoreAt = now
  clearAllModalLocks()
  focus = null
  popoutSlot = null
  hasMaximizedApp = false
  pillDismissed = false
  for (let i = 0; i < shells.length; i++) {
    const s = shells[i]
    if (!s.win.isDestroyed()) {
      if (i === 0) pulseShellToForeground(s.win, false)
      else {
        if (s.win.isMinimized()) s.win.restore()
        s.win.showInactive()
      }
    }
  }
  syncDocking({ force: forceRedock })
  const topHwnd = dockEngine.getTopSnappedHwnd()
  if (topHwnd) focusWindow(topHwnd)
  setTimeout(() => {
    if (booted && !isModalOpen()) {
      dockEngine.ensureBridgeZOrder()
      const h = dockEngine.getTopSnappedHwnd()
      if (h) focusWindow(h)
    }
  }, 150)
  emitFx({ type: 'teleport', label: '已归位星桥' })
}

async function setObservatoryMode(open: boolean): Promise<void> {
  if (open) {
    if (focusRaiseTimer) {
      clearTimeout(focusRaiseTimer)
      focusRaiseTimer = null
    }
    if (!observatoryMode) {
      if (popoutSlot) await captureSlotSnapshot(popoutSlot)
      else if (
        stageViewMode === 'focus' &&
        (activeFocusTool === 'githubDesktop' || activeFocusTool === 'obsidian' || activeFocusTool === 'feishuMinutes')
      ) {
        await captureSlotSnapshot(activeFocusTool)
      }
    }
    clearAssembleTimers()
    observatoryMode = true
    focus = null
    popoutSlot = null
    hasMaximizedApp = false
    clearAllModalLocks()
    if (shells[0] && !shells[0].win.isDestroyed()) {
      pulseShellToForeground(shells[0].win, true)
      if (hasActivatedDock) dockEngine.elevateShellOverAll(shells[0].hwnd)
    }
    syncDocking()
    setTimeout(() => {
      if (observatoryMode && shells[0] && !shells[0].win.isDestroyed()) {
        pulseShellToForeground(shells[0].win, true)
        if (hasActivatedDock) dockEngine.elevateShellOverAll(shells[0].hwnd)
      }
    }, 90)
    return
  }

  // 退出观景态：若本次尚未激活过实战吸附，则按默认「归位星桥」拉起并吸附全部工具；已激活过则 0ms 无损恢复
  if (!hasActivatedDock) {
    await assembleFullBridge({ launchMissing: true })
    return
  }
  observatoryMode = false
  restoreEverythingToBridge(true)
}

async function activateSingleTool(slot: NativeSlotId): Promise<{ ok: boolean; error?: string }> {
  observatoryMode = false
  hasActivatedDock = true
  clearAllModalLocks()
  focus = null
  popoutSlot = null
  if (mode === 'panorama') {
    preset = 'default'
    if (slot === 'doubao' || slot === 'gemini') {
      row1ViewMode = 'accordion'
      activeRow1Slot = slot
    } else if (slot === 'obsidian' || slot === 'githubDesktop' || slot === 'feishuMinutes') {
      utilViewMode = 'tabs'
      activeUtilSlot = slot
    }
  } else if (FOCUS_TOOL_SLOTS.includes(slot as FocusToolSlotId)) {
    deck = 1
    preset = 'default'
    stageViewMode = 'focus'
    activeFocusTool = slot as FocusToolSlotId
  }
  if (shells[0] && !shells[0].win.isDestroyed()) {
    pulseShellToForeground(shells[0].win, false)
  }
  persistPrefs()
  syncDocking({ force: true })
  const st = dockStatuses[slot]?.status
  if (!st || st === 'missing') {
    return launchSlotWithPoll(slot)
  }
  if (st === 'portal') {
    popoutSlot = slot
    pillDismissed = false
    syncDocking()
    return { ok: true }
  }
  dockEngine.focusSlot(slot)
  setTimeout(() => {
    if (booted && !isModalOpen() && !observatoryMode && popoutSlot === null) {
      dockEngine.ensureBridgeZOrder()
      dockEngine.focusSlot(slot)
    }
  }, 160)
  return { ok: true }
}

/**
 * 一键召唤回并整理归位完整星桥（Summon & Assemble）：
 * 1. 解除深空待命态与一切浮层/全屏/弹起/脱壳状态，回到完整主甲板形态；
 * 2. 立即把所有已运行工具 0ms 吸附入位，并默认自动启动所有尚未启动的核心工具（右键可仅吸已开）；
 * 3. 对新启动工具采用多档位渐进吸附探测（含飞书单实例锁自动补偿重唤），全部就位自动收尾。
 */
async function assembleFullBridge(opts: { launchMissing?: boolean } = {}): Promise<{
  ok: boolean
  summonedCount: number
  names: string[]
  missingCount: number
}> {
  const launchMissing = opts.launchMissing ?? true
  clearAssembleTimers()
  clearAllModalLocks()
  observatoryMode = false
  hasActivatedDock = true
  focus = null
  popoutSlot = null
  hasMaximizedApp = false
  pillDismissed = false
  slotSwapHistory = []
  preset = 'default'
  deck = 1

  const displays = getDisplayDescriptors()
  for (let i = 0; i < shells.length; i++) {
    const s = shells[i]
    if (s.win.isDestroyed()) continue
    if (s.win.isMinimized()) s.win.restore()
    if (s.win.isMaximized()) s.win.unmaximize()
    const d = displays[i] ?? displays[0]
    if (d) {
      s.win.setBounds(
        { x: d.workArea.x, y: d.workArea.y, width: d.workArea.w, height: d.workArea.h },
        false
      )
    }
    if (i === 0) pulseShellToForeground(s.win, false)
    else s.win.showInactive()
  }

  emitFx({ type: 'warp', label: '🧲 星桥一键集结归位' })
  syncDocking({ force: true })
  const topHwnd = dockEngine.getTopSnappedHwnd()
  if (topHwnd) focusWindow(topHwnd)
  setTimeout(() => {
    if (booted && !isModalOpen() && !observatoryMode) {
      dockEngine.ensureBridgeZOrder()
      const h = dockEngine.getTopSnappedHwnd()
      if (h) focusWindow(h)
    }
  }, 150)

  const summonedNames: string[] = []
  const missingEntries: Array<{ key: string; entry: LoadedConfig['config']['apps'][string] }> = []

  for (const [key, entry] of Object.entries(loaded.config.apps)) {
    const st = dockStatuses[entry.slot]
    if (st && st.status !== 'missing') {
      summonedNames.push(entry.label)
    } else if (!entry.windowIndex && entry.autoLaunch !== false) {
      missingEntries.push({ key, entry })
    }
  }

  if (launchMissing && missingEntries.length > 0 && !isNoLaunchMode && !isSmokeMode) {
    for (const m of missingEntries) {
      launchSingleApp(m.entry)
    }
    const remaining = new Set(missingEntries.map((m) => m.entry.slot))
    const retried = new Set<NativeSlotId>()
    const delays = [1800, 3800, 5500, 8200, 11500, 14800]
    for (const ms of delays) {
      const t = setTimeout(() => {
        if (remaining.size === 0 || !booted || observatoryMode) return
        syncDocking({ force: true })
        for (const slot of [...remaining]) {
          const st = dockStatuses[slot]?.status
          if (st && st !== 'missing') {
            remaining.delete(slot)
          } else if (ms >= 5500 && !retried.has(slot)) {
            retried.add(slot)
            const entry = missingEntries.find((m) => m.entry.slot === slot)?.entry
            if (entry) launchSingleApp(entry)
          }
        }
        if (remaining.size === 0) {
          emitFx({ type: 'teleport', label: '⚡ 全部核心工具已自动启动并吸附入位' })
          clearAssembleTimers()
        }
      }, ms)
      assemblePollTimers.push(t)
    }
  }

  persistPrefs()
  return {
    ok: true,
    summonedCount: summonedNames.length,
    names: summonedNames,
    missingCount: missingEntries.length
  }
}

function toggleBridgeVisibility(): void {
  const primary = shells[0]
  if (!primary || primary.win.isDestroyed()) return
  if (primary.win.isVisible() && !primary.win.isMinimized()) hideToTray()
  else restoreEverythingToBridge(true)
}

function createShellWindow(desc: DisplayDescriptor, role: ShellRole): ShellInstance {
  const win = new BrowserWindow({
    x: desc.workArea.x,
    y: desc.workArea.y,
    width: desc.workArea.w,
    height: desc.workArea.h,
    minWidth: 1024,
    minHeight: 640,
    frame: false,
    backgroundColor: '#050914',
    title: role === 'secondary' ? '星桥 · OneBrain Bridge · 副舰桥' : '星桥 · OneBrain Bridge',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  const hwnd = hwndFromBuffer(win.getNativeWindowHandle())
  dockEngine.registerShellHwnd(hwnd)

  const cb = win.getContentBounds()
  const layout = computeLayout({
    width: cb.width,
    height: cb.height,
    mode,
    role,
    deck,
    preset,
    focus,
    stageViewMode,
    activeStageSlot,
    activeFocusTool,
    utilViewMode,
    activeUtilSlot,
    row3ViewMode,
    activeRow3Slot,
    sidebarCollapsed,
    panoRowWeights,
    commandWidthFrac
  })

  const inst: ShellInstance = { role, displayId: desc.id, win, hwnd, layout }
  const showNow = (): void => {
    if (win.isDestroyed()) return
    if (!win.isVisible()) win.show()
    if (role !== 'secondary') win.focus()
  }
  win.once('ready-to-show', showNow)
  win.webContents.once('did-finish-load', showNow)

  win.on('move', scheduleMoveResizeSync)
  win.on('resize', scheduleMoveResizeSync)
  win.on('maximize', scheduleMoveResizeSync)
  win.on('unmaximize', scheduleMoveResizeSync)
  win.on('minimize', () => dockEngine.resetDragState())
  win.on('restore', scheduleMoveResizeSync)
  const scheduleZGuard = (delayMs = 45): void => {
    if (!booted || isModalOpen() || observatoryMode) return
    if (focusRaiseTimer) clearTimeout(focusRaiseTimer)
    focusRaiseTimer = setTimeout(() => {
      focusRaiseTimer = null
      if (
        !booted ||
        isModalOpen() ||
        observatoryMode ||
        win.isDestroyed() ||
        win.isMinimized() ||
        !win.isVisible()
      ) {
        return
      }
      dockEngine.ensureBridgeZOrder()
    }, delayMs)
  }

  win.on('focus', () => scheduleZGuard(45))
  // 捕获已聚焦状态下的再次点击（WM_MOUSEACTIVATE=0x0021），防止点击侧栏/顶部按钮时外壳盖住已吸附实窗
  try {
    win.hookWindowMessage(0x0021, () => scheduleZGuard(45))
  } catch {
    // 非 Windows 平台忽略
  }
  win.on('close', (e) => {
    if (!quitting && !isSmokeMode) {
      e.preventDefault()
      hideToTray()
    }
  })
  win.on('closed', () => {
    dockEngine.unregisterShellHwnd(hwnd)
    const idx = shells.indexOf(inst)
    if (idx >= 0) shells.splice(idx, 1)
  })

  loadRendererUrl(win)
  return inst
}

function rebuildShellsForDisplays(): void {
  const displays = getDisplayDescriptors()
  displaySig = buildDisplaySignature(displays)
  const saved = loadDisplayPrefs(projectRoot, displaySig, loaded.machine)
  if (saved?.deck) deck = saved.deck
  if (saved?.preset) preset = saved.preset
  if (saved?.modeOverride) modeOverride = saved.modeOverride
  if (saved?.stageViewMode) stageViewMode = saved.stageViewMode
  if (saved?.activeFocusTool) activeFocusTool = saved.activeFocusTool
  if (saved?.row1ViewMode) row1ViewMode = saved.row1ViewMode
  if (saved?.activeRow1Slot) activeRow1Slot = saved.activeRow1Slot
  if (saved?.utilViewMode) utilViewMode = saved.utilViewMode
  if (saved?.activeUtilSlot) activeUtilSlot = saved.activeUtilSlot
  if (saved?.row3ViewMode) row3ViewMode = saved.row3ViewMode
  if (saved?.activeRow3Slot) activeRow3Slot = saved.activeRow3Slot
  if (typeof saved?.sidebarCollapsed === 'boolean') sidebarCollapsed = saved.sidebarCollapsed
  if (
    Array.isArray(saved?.panoRowWeights) &&
    saved.panoRowWeights.length === 3 &&
    saved.panoRowWeights.every((x) => typeof x === 'number' && Number.isFinite(x) && x > 0)
  ) {
    panoRowWeights = [saved.panoRowWeights[0], saved.panoRowWeights[1], saved.panoRowWeights[2]]
  }
  if (typeof saved?.commandWidthFrac === 'number' && Number.isFinite(saved.commandWidthFrac)) {
    commandWidthFrac = Math.max(0.18, Math.min(0.36, saved.commandWidthFrac))
  }
  if (saved?.pillPos && Number.isFinite(saved.pillPos.x) && Number.isFinite(saved.pillPos.y)) {
    pillPos = saved.pillPos
  }
  if (saved?.slotRepoBindings && typeof saved.slotRepoBindings === 'object') {
    slotRepoBindings = saved.slotRepoBindings
  }
  if (saved?.theme) theme = normalizeThemeId(saved.theme)
  observatoryWorld = defaultWorldForTheme(theme)
  if (saved?.tintShieldExplicit && saved?.tintShield) {
    tintShield = saved.tintShield
    tintShieldExplicit = true
  } else {
    tintShield = 'soft'
    tintShieldExplicit = false
  }
  if (saved?.fxTier) fxTier = saved.fxTier
  if (saved?.companionStyle) companionStyle = saved.companionStyle
  if (typeof saved?.sound === 'boolean') sound = saved.sound
  if (saved?.xListUrl) loaded.config.web.xList = saved.xListUrl
  if (activeTrayCallbacks) tray.updateMenu(activeTrayCallbacks, sound)

  mode = pickMode(
    displays.map((d) => ({ width: d.workArea.w, height: d.workArea.h })),
    loaded.config.ui.panoramaMinWidth,
    modeOverride
  )

  webViews.setOverlayPaused(true)
  for (const s of [...shells]) {
    dockEngine.unregisterShellHwnd(s.hwnd)
    if (!s.win.isDestroyed()) s.win.destroy()
  }
  shells.length = 0

  if (mode === 'dual' && displays.length >= 2) {
    shells.push(createShellWindow(displays[0], 'primary'))
    shells.push(createShellWindow(displays[1], 'secondary'))
  } else {
    shells.push(createShellWindow(displays[0], 'single'))
  }
  webViews.setOverlayPaused(false)
  if (shells[0]) createAuxiliaryWindows(shells[0])
  recomputeLayouts()
}

function persistPrefs(): void {
  if (!displaySig) return
  saveDisplayPrefs(
    projectRoot,
    displaySig,
    {
      deck,
      preset,
      modeOverride,
      stageViewMode,
      activeFocusTool,
      row1ViewMode,
      activeRow1Slot,
      utilViewMode,
      activeUtilSlot,
      row3ViewMode,
      activeRow3Slot,
      sidebarCollapsed,
      panoRowWeights,
      commandWidthFrac,
      pillPos: pillPos ?? undefined,
      slotRepoBindings,
      theme,
      observatoryWorld,
      tintShield,
      tintShieldExplicit,
      fxTier,
      companionStyle,
      sound,
      xListUrl: loaded.config.web.xList
    },
    loaded.machine
  )
}

function findDeckForSlot(slot: SlotId): DeckId | null {
  for (const d of [1, 2, 3, 4] as DeckId[]) {
    if (DECK_SLOTS[d].includes(slot)) return d
  }
  return null
}

async function performDispatch(req: {
  to: NativeSlotId
  text: string
  from?: string
  ensembleId?: string
  kind?: BoardEntry['kind']
}): Promise<{ ok: boolean; entry?: BoardEntry; detail?: string }> {
  let switchedDeck = false
  if (observatoryMode) {
    observatoryMode = false
    hasActivatedDock = true
    switchedDeck = true
    if (shells[0] && !shells[0].win.isDestroyed()) {
      pulseShellToForeground(shells[0].win, false)
    }
    syncDocking({ force: true })
  }
  const targetDeck = findDeckForSlot(req.to)
  if (mode === 'panorama') {
    let changed = false
    if (preset !== 'default') {
      preset = 'default'
      changed = true
    }
    if ((req.to === 'doubao' || req.to === 'gemini') && (row1ViewMode !== 'accordion' || activeRow1Slot !== req.to)) {
      row1ViewMode = 'accordion'
      activeRow1Slot = req.to
      popoutSlot = null
      changed = true
      switchedDeck = true
    } else if (
      (req.to === 'obsidian' || req.to === 'githubDesktop' || req.to === 'feishuMinutes') &&
      (utilViewMode !== 'tabs' || activeUtilSlot !== req.to)
    ) {
      utilViewMode = 'tabs'
      activeUtilSlot = req.to
      popoutSlot = null
      changed = true
      switchedDeck = true
    }
    if (changed) {
      persistPrefs()
      syncDocking({ force: true })
    }
  } else if (mode === 'deck' && targetDeck) {
    let changed = false
    if (targetDeck !== deck) {
      deck = targetDeck
      preset = 'default'
      focus = null
      changed = true
      switchedDeck = true
    }
    if (targetDeck === 1 && stageViewMode === 'focus' && FOCUS_TOOL_SLOTS.includes(req.to as FocusToolSlotId)) {
      if (activeFocusTool !== req.to) {
        activeFocusTool = req.to as FocusToolSlotId
        changed = true
        switchedDeck = true
      }
    } else if ((targetDeck === 1 || targetDeck === 2) && activeStageSlot[targetDeck] !== req.to) {
      activeStageSlot = { ...activeStageSlot, [targetDeck]: req.to }
      changed = true
      switchedDeck = true
    }
    if (changed) syncDocking()
  }

  // 若展开对应手风琴格后目标仍因超高最小高度处于 portal（如小屏或超高窗），自动切入合法 popout 以便安全粘贴并提供缩回键
  if (dockStatuses[req.to]?.status === 'portal') {
    popoutSlot = req.to
    pillDismissed = false
    syncDocking()
    switchedDeck = true
  }

  emitFx({ type: 'beam', fromSlot: 'command', toSlot: req.to, label: `派单 → ${SLOT_LABELS[req.to]}` })
  const entry = board.append({
    from: req.from || '反重力 · 总控',
    to: SLOT_LABELS[req.to],
    ensembleId: req.ensembleId ?? req.to,
    kind: req.kind || 'dispatch',
    text: req.text.slice(0, 600),
    status: 'queued'
  })
  broadcastState()

  if (switchedDeck) {
    await new Promise((r) => setTimeout(r, 220))
  }

  // 若目标原生工具未运行，自动拉起并轮询等待主窗口句柄就绪（最长 10s），彻底解决未开工具派单落空
  let focused = dockEngine.focusSlot(req.to)
  if (!focused && !isNoLaunchMode && !isSmokeMode) {
    const appEntry = Object.values(loaded.config.apps).find((a) => a.slot === req.to)
    if (appEntry) {
      const launched = launchSingleApp(appEntry)
      if (launched.ok) {
        for (let attempt = 0; attempt < 25; attempt++) {
          await new Promise((r) => setTimeout(r, 400))
          syncDocking({ force: true })
          if (dockEngine.getHwnd(req.to)) {
            await new Promise((r) => setTimeout(r, 550))
            focused = dockEngine.focusSlot(req.to)
            if (focused) break
          }
        }
      }
    }
  }

  if (!focused) {
    // 即使窗口未拉起，仍将派单文本写入剪贴板兜底，用户打开任意窗口随手 Ctrl+V 即可粘贴
    try {
      const { clipboard } = await import('electron')
      clipboard.writeText(req.text)
    } catch {
      // ignore
    }
    broadcastState()
    return {
      ok: false,
      entry,
      detail: `${SLOT_LABELS[req.to]} 暂未就绪，指令已写入系统剪贴板并保留在任务板「待派发」（打开后按 Ctrl+V 即可粘贴）`
    }
  }

  const expectedHwnd = dockEngine.getHwnd(req.to)
  const paste = await safePasteToFocusedWindow(req.text, expectedHwnd)
  board.updateStatus(entry.id, paste.ok ? 'pasted' : 'queued')
  if (paste.ok) {
    emitFx({
      type: 'handoff',
      fromSlot: 'command',
      toSlot: req.to,
      label: `已粘贴到 ${SLOT_LABELS[req.to]}（请按回车确认）`
    })
  }
  broadcastState()
  return {
    ok: paste.ok,
    entry,
    detail: paste.detail ?? (paste.ok ? '已粘贴到目标输入框并保留剪贴板兜底（按回车发送）' : '模拟粘贴未生效，文本已保留在剪贴板')
  }
}

async function performDualAiDispatch(req: {
  text: string
  from?: string
}): Promise<{ ok: boolean; detail: string }> {
  const sender = req.from || 'STE 双发对比'
  const r1 = await performDispatch({
    to: 'doubao',
    text: req.text,
    from: sender,
    ensembleId: 'doubao',
    kind: 'dispatch'
  })
  const r2 = await performDispatch({
    to: 'gemini',
    text: req.text,
    from: sender,
    ensembleId: 'gemini',
    kind: 'dispatch'
  })
  const okCount = (r1.ok ? 1 : 0) + (r2.ok ? 1 : 0)
  if (okCount === 2) {
    return { ok: true, detail: '⚡ 已同步投递至「豆包 + Gemini」双引擎（剪贴板已保留兜底，各自按回车即可对比）' }
  }
  if (okCount === 1) {
    const okName = r1.ok ? '豆包' : 'Gemini'
    const waitName = r1.ok ? 'Gemini' : '豆包'
    return {
      ok: true,
      detail: `⚡ 已投递至 ${okName}；${waitName} 正在冷启动或未置前（指令已保留在剪贴板，点 ${waitName} 按 Ctrl+V 即可补贴）`
    }
  }
  return {
    ok: false,
    detail: '豆包与 Gemini 均未置前，指令已保留在系统剪贴板与任务板（打开窗口按 Ctrl+V 即可粘贴）'
  }
}

async function triggerEnsembleAction(ensembleId: string): Promise<{ ok: boolean; detail?: string }> {
  const ens = ensembles.find((e) => e.id === ensembleId)
  if (!ens) return { ok: false, detail: '未找到编队定义' }

  if (ens.action === 'radar') {
    deck = 3
    preset = 'default'
    syncDocking()
    await refreshIntelData()
    const top3 = [...intelBundle.trending, ...intelBundle.radar]
      .filter((x) => x.escalated)
      .slice(0, 3)
      .map((x, i) => `${i + 1}. [${x.meta ?? x.source}] ${x.title} (${x.url})`)
      .join('\n')
    const repoNames = loaded.config.repos.map((r) => r.name).join(' / ') || '当前工作区'
    const prompt = `【共享编队 · 情报价值排序】以下为最新呈报 Top 3 高价值情报，请给出对「${repoNames}」的启发与 1 条可落地动作：\n${top3 || '暂无新置顶条目'}`
    return performDispatch({ to: 'command', text: prompt, from: ens.name, ensembleId: ens.id, kind: 'intel' })
  }

  if (ens.action === 'git-check') {
    await refreshProjectData()
    const summary = repoStatuses
      .map((r) => `- ${r.name} (${r.branch ?? '?'}): ↑${r.ahead} ↓${r.behind} ✎${r.changes}`)
      .join('\n')
    const prompt = `【共享编队 · Git 同步与零泄露核验】当前各子项目状态如下，请梳理推送优先级并检查是否存在敏感文件：\n${summary}`
    return performDispatch({ to: 'command', text: prompt, from: ens.name, ensembleId: ens.id, kind: 'system' })
  }

  if (ens.action === 'minutes') {
    deck = 4
    preset = 'default'
    syncDocking()
    dockEngine.focusSlot('feishuMinutes')
    if (ens.promptTemplate) {
      return performDispatch({ to: 'command', text: ens.promptTemplate, from: ens.name, ensembleId: ens.id, kind: 'minutes' })
    }
    return { ok: true, detail: '已切至飞书妙记' }
  }

  if (ens.action === 'm8-review') {
    const target = ens.targetSlot ?? 'gemini'
    return performDispatch({
      to: target,
      text: ens.promptTemplate ?? '请以苛刻独立审稿人视角按 P0/P1 挑刺以下内容：\n',
      from: ens.name,
      ensembleId: ens.id,
      kind: 'review'
    })
  }

  if (ens.deck) {
    deck = ens.deck
    syncDocking()
  }
  if (ens.targetSlot) dockEngine.focusSlot(ens.targetSlot)
  return { ok: true, detail: `已聚焦 ${ens.name}` }
}

async function refreshIntelData(): Promise<void> {
  const insightDirs = loaded.config.repos
    .map((r) => path.join(r.path, '04-Insight'))
    .filter((d) => fs.existsSync(d))
  intelBundle = await fetchAllIntel(projectRoot, insightDirs)
  broadcastState()
  if (!isSmokeMode) {
    void enrichTopCardsWithOllamaInBackground(projectRoot, intelBundle, () => broadcastState())
  }
}

async function refreshProjectData(): Promise<void> {
  const [repos, projects] = await Promise.all([
    scanAllRepos(loaded.config.repos),
    scanAllProjectCards(loaded.config.repos)
  ])
  repoStatuses = repos
  projectCards = projects
  cachedObsidianVaults = discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? [])
  broadcastState()
}

async function dispatchAutoTriage(): Promise<{ ok: boolean; detail?: string }> {
  await refreshProjectData()
  const openTasks = board.listOpen(20)
  const taskLines =
    openTasks.length > 0
      ? openTasks
          .map(
            (t, idx) =>
              `${idx + 1}. [#${t.id}] [${t.status}] ${t.from}→${t.to}｜${t.title ?? t.text.slice(0, 36)}\n   摘要：${t.text.replace(/\s+/g, ' ').slice(0, 120)}`
          )
          .join('\n')
      : '（当前无未结案任务，请巡检下方各仓库状态并清理遗留问题）'
  const gitLines = repoStatuses
    .map(
      (r) =>
        `- ${r.name} (${r.branch ?? '?'}): ✎${r.changes} ↑${r.ahead} ↓${r.behind}${r.needsFetch ? ' [建议Fetch]' : ''}`
    )
    .join('\n')

  const prompt = [
    '【星桥主 Agent 自动接管分诊（L1/L2/L3 自治护栏）】',
    '请按以下规则合理处理当前任务板未结案工单与仓库状态，并调用 onebrain-bridge-dispatch 的 starbridge.ps1 自动回写每条工单状态（board-update / board-delete）：',
    '• L1 全自动执行：清理重复/过时工单、执行 git fetch 探测、读取项目进展与撰写草稿，处理完直接回写 status=done 并附一句话结论；',
    '• L2 跨引擎协同：需中文润色派给豆包，需独立挑刺(M8)派给 Gemini，并回写 status=running/review；',
    '• L3 不可逆/外发动作必须停下待人工确认：公开仓 git push、删真实文件等先做好零泄露核验与提交摘要，把工单标为 status=review + riskLevel=L3 等指挥官在底栏滚动条确认。',
    '',
    `当前未结案任务（${openTasks.length} 条）：`,
    taskLines,
    '',
    '当前仓库同步快照：',
    gitLines || '（无受管仓库）'
  ].join('\n')

  return performDispatch({
    to: 'command',
    text: prompt,
    from: '任务板 · 智能分诊',
    ensembleId: 'command',
    kind: 'system'
  })
}

function openRepoInDesktopManaged(repoPath: string): boolean {
  clearAllModalLocks()
  if (observatoryMode) {
    observatoryMode = false
    hasActivatedDock = true
  }
  if (mode === 'panorama') {
    preset = 'default'
    utilViewMode = 'tabs'
    activeUtilSlot = 'githubDesktop'
  }
  const ok = openRepoInGitHubDesktop(repoPath, loaded.config.apps.githubDesktop?.exe ?? '')
  syncDocking({ force: true })
  if (dockStatuses.githubDesktop?.status === 'portal' || dockEngine.getManaged('githubDesktop')) {
    popoutSlot = 'githubDesktop'
    pillDismissed = false
    emitFx({ type: 'teleport', toSlot: 'githubDesktop', label: '🖥 GitHub Desktop 实窗 Diff 审阅' })
    syncDocking()
  }
  for (const delay of [350, 950]) {
    setTimeout(() => {
      if (!booted || observatoryMode || isModalOpen()) return
      syncDocking()
      if (dockStatuses.githubDesktop?.status === 'portal') {
        popoutSlot = 'githubDesktop'
        pillDismissed = false
        syncDocking()
      }
    }, delay)
  }
  return ok
}

async function handleGitRepoAction(
  repoPath: string,
  action: GitRepoActionKind,
  message?: string
): Promise<GitRepoActionResult> {
  const norm = path.resolve(repoPath).toLowerCase()
  const matched = loaded.config.repos.find((r) => path.resolve(r.path).toLowerCase() === norm)
  if (!matched) {
    return { ok: false, action, repoPath, detail: '拒绝操作未登记在星桥白名单中的仓库路径' }
  }
  if (action === 'open-desktop') {
    const ok = openRepoInDesktopManaged(matched.path)
    return {
      ok,
      action,
      repoPath: matched.path,
      detail: ok ? `已在 GitHub Desktop 打开【${matched.name}】（点顶栏或空白处即可缩回星桥）` : '未找到 GitHub Desktop 可执行文件'
    }
  }
  const res = await executeGitRepoAction(matched, action, {
    message,
    githubDesktopExe: loaded.config.apps.githubDesktop?.exe ?? ''
  })
  await refreshProjectData()
  if (res.ok && (action === 'commit' || action === 'push' || action === 'pull')) {
    if (action === 'commit' || action === 'push') {
      const fly = recordWorkFlywheelEvent(projectRoot, {
        kind: 'git-commit',
        title: `${matched.name} (${action.toUpperCase()})`
      })
      worldProgress = fly.progress
      emitFx({ type: 'handoff', toSlot: 'githubDesktop', label: fly.rewardSummary })
    }
    board.append({
      from: matched.name,
      to: 'GitHub',
      ensembleId: 'shared-git',
      kind: 'system',
      title: `Git ${action.toUpperCase()} · ${matched.name}`,
      text: res.detail,
      status: 'done',
      riskLevel: action === 'push' ? 'L3' : 'L1',
      resolution: res.detail
    })
    broadcastState()
  }
  return res
}

function startMagnetWatcher(): void {
  if (isSmokeMode || magnetInterval) return
  magnetInterval = setInterval(async () => {
    const anyShellActive = shells.some(
      (s) => !s.win.isDestroyed() && s.win.isVisible() && !s.win.isMinimized()
    )
    if (!booted || !anyShellActive || magnetTickBusy) return
    if (observatoryMode) {
      passiveScanTicks += 1
      if (passiveScanTicks >= 10) {
        passiveScanTicks = 0
        const nextStatuses = dockEngine.getPassiveStatuses(loaded.config.apps)
        if (JSON.stringify(nextStatuses) !== JSON.stringify(dockStatuses)) {
          dockStatuses = nextStatuses
          broadcastState()
        }
      }
      return
    }
    magnetTickBusy = true
    try {
      // 外部任务栏 / Alt+Tab / URI (如 obsidian:// / GitHubDesktop) 强行唤醒后台 portal 源窗时的自愈接管：
      // ① 若在全景下可展开为 1:1 大框（豆包/Gemini/Obsidian），自动滑开对应手风琴大框；
      // ② 若仍属超高 portal 窗（如 GitHub Desktop / 飞书妙记），自动接管为官方 popoutSlot，立即呈现顶栏+横幅+空白遮罩+悬浮胶囊 4 重缩回键！
      if (!isModalOpen() && popoutSlot === null) {
        const fg = getForegroundHwnd()
        const fgPortal = dockEngine.findForegroundPortalSlot(fg)
        if (fgPortal) {
          if (
            mode === 'panorama' &&
            (fgPortal === 'doubao' || fgPortal === 'gemini') &&
            row1ViewMode === 'accordion' &&
            activeRow1Slot !== fgPortal
          ) {
            activeRow1Slot = fgPortal
            syncDocking({ force: true })
          } else if (
            mode === 'panorama' &&
            fgPortal === 'obsidian' &&
            utilViewMode === 'tabs' &&
            activeUtilSlot !== 'obsidian'
          ) {
            activeUtilSlot = 'obsidian'
            syncDocking({ force: true })
          }
          if (dockStatuses[fgPortal]?.status === 'portal') {
            popoutSlot = fgPortal
            pillDismissed = false
            syncDocking()
          } else {
            dockEngine.focusSlot(fgPortal)
          }
          return
        }
        if (shells[0] && dockEngine.hasLeakedTuckedAboveShell(shells[0].hwnd)) {
          pulsePrimaryShellBeforeRetract()
          dockEngine.ensureBridgeZOrder()
        }
      }

      const res = await dockEngine.tickMagnet()
      if (!isModalOpen()) {
        dockEngine.ensureBridgeZOrder()
      }
      const maxChanged = res.hasMaximizedApp !== hasMaximizedApp
      magnet = res.magnet
      hasMaximizedApp = res.hasMaximizedApp

      if (res.popoutReturned) {
        await Promise.race([
          captureSlotSnapshot(res.popoutReturned),
          new Promise<void>((r) => setTimeout(r, 220))
        ])
        popoutSlot = null
        pulsePrimaryShellBeforeRetract()
        syncDocking({ force: true })
        emitFx({
          type: 'teleport',
          toSlot: res.popoutReturned,
          label: `🧲 ${SLOT_LABELS[res.popoutReturned]} 已吸回自适应视口`
        })
        return
      }

      if (res.swappedPair) {
        const [a, b] = res.swappedPair
        const pair: [NativeSlotId, NativeSlotId] = [a, b]
        slotSwapHistory = [...slotSwapHistory, pair].slice(-24)
        syncDocking({ force: true })
        emitFx({
          type: 'teleport',
          fromSlot: a,
          toSlot: b,
          label: `⇄ ${SLOT_LABELS[a]} 与 ${SLOT_LABELS[b]} 已互换`
        })
        return
      } else if (res.snappedSlot) {
        emitFx({
          type: 'teleport',
          toSlot: res.snappedSlot,
          label: `🧲 ${SLOT_LABELS[res.snappedSlot]} 已磁吸归位`
        })
      }

      if (res.changed || maxChanged) {
        for (const appEntry of Object.values(loaded.config.apps)) {
          const m = dockEngine.getManaged(appEntry.slot)
          if (!m) continue
          if (m.attach === 'free') {
            dockStatuses[appEntry.slot] = {
              status: 'free',
              title: m.title,
              detail: '已自由脱壳（拖近格位自动磁吸，或点「吸回」）'
            }
          } else if (m.attach === 'maximized') {
            dockStatuses[appEntry.slot] = {
              status: 'maximized',
              title: m.title,
              detail: '原生全屏放大中（按 Ctrl+Alt+End 或点悬浮胶囊缩回星桥）'
            }
          } else if (m.attach === 'snapped' && m.lastTarget) {
            dockStatuses[appEntry.slot] = { status: 'docked', title: m.title }
          }
        }
        broadcastState()
      } else {
        syncTintOverlayWindow()
      }
    } finally {
      magnetTickBusy = false
    }
  }, 150)
}

async function runBootSequence(preserveActivation = false): Promise<void> {
  const myToken = ++bootRunToken
  const prevActivated = preserveActivation ? hasActivatedDock : false
  const prevObs = preserveActivation ? observatoryMode : true
  booted = false
  observatoryMode = true
  hasActivatedDock = prevActivated
  webViews.setOverlayPaused(true)

  const vpnExeBase = loaded.config.vpn.exe ? path.basename(loaded.config.vpn.exe) : ''
  const vpnBootLabel =
    vpnExeBase && !/clash|verge|mihomo/i.test(vpnExeBase)
      ? `网络代理巡检（${vpnExeBase} / 系统代理）`
      : '网络代理巡检（Clash / 系统代理）'

  bootItems = [
    { id: 'vpn', label: vpnBootLabel, status: 'pending' },
    { id: 'scan', label: '桌面协同工具被动巡检（不自动弹窗）', status: 'pending' },
    { id: 'bridge', label: '本地自治派单 Bridge + METR 任务板', status: 'pending' },
    { id: 'cosmic', label: '深空 12 级星海与曲速星舰 SF-01 就绪', status: 'pending' }
  ]
  broadcastState()

  const setItem = (id: string, patch: Partial<BootItem>): void => {
    bootItems = bootItems.map((it) => (it.id === id ? { ...it, ...patch } : it))
    broadcastState()
  }

  setItem('vpn', { status: 'running', detail: '正在探测代理节点...' })
  vpnState =
    isNoLaunchMode || isSmokeMode
      ? await getVpnStatus(loaded.config.vpn)
      : await connectPreferredVpn(loaded.config.vpn)
  setItem('vpn', {
    status: vpnState.status === 'ok' ? 'ok' : 'warn',
    detail: vpnState.node
      ? `${vpnState.node}${vpnState.delay ? ` · ${vpnState.delay}ms` : ''}`
      : vpnState.detail
  })

  // 开机深空待命态：绝不自动启动或挪动任何外部原生软件，仅做只读扫描反馈给轨道信标
  setItem('scan', { status: 'running', detail: '只读探测在线工具...' })
  dockStatuses = dockEngine.getPassiveStatuses(loaded.config.apps)
  const onlineCount = Object.values(dockStatuses).filter((d) => d && d.status !== 'missing').length
  const totalCore = Object.values(loaded.config.apps).filter((a) => !a.windowIndex).length
  setItem('scan', {
    status: 'ok',
    detail: `已在线 ${onlineCount}/${totalCore} 个工具（点「🧲 归位星桥」一键拉起并吸附）`
  })

  setItem('bridge', { status: 'running', detail: '启动本地环回自治桥接服务...' })
  try {
    const desc = await bridgeServer.start({
      getHealth: () => ({
        mode,
        deck,
        preset,
        observatoryMode,
        hasActivatedDock,
        popoutSlot,
        focus,
        slotSwapCount: slotSwapHistory.length,
        machine: loaded.machine,
        ...(testConfigPath
          ? {
              managedSnapshots: dockEngine.snapshot(shells[0]?.hwnd),
              returnPillVisible: Boolean(returnPillWin && !returnPillWin.isDestroyed() && returnPillWin.isVisible())
            }
          : {})
      }),
      dispatch: performDispatch,
      setDeck: (d) => {
        emitFx({ type: 'warp', label: `跃迁至甲板 ${d}` })
        deck = d
        preset = 'default'
        focus = null
        persistPrefs()
        syncDocking()
      },
      triggerFx: emitFx,
      listBoard: (openOnly) => (openOnly ? board.listOpen(40) : board.list(40)),
      postBoard: (entry) => {
        const saved = board.append(entry)
        broadcastState()
        return saved
      },
      updateBoard: (id, patch) => {
        const updated = board.updateEntry(id, patch)
        if (updated) broadcastState()
        return updated
      },
      deleteBoard: (id) => {
        const ok = board.deleteEntry(id)
        if (ok) broadcastState()
        return ok
      },
      clearDoneBoard: () => {
        const removed = board.clearDone()
        if (removed > 0) broadcastState()
        return removed
      },
      getGitSummary: () => repoStatuses
    })
    setItem('bridge', { status: 'ok', detail: `127.0.0.1:${desc.port} 已就绪` })
  } catch (err) {
    setItem('bridge', { status: 'warn', detail: err instanceof Error ? err.message : '启动失败' })
  }

  if (myToken !== bootRunToken) return

  setItem('cosmic', { status: 'ok', detail: '930 亿光年宇宙网 → 极光近轨 12 尺度通道开启' })
  booted = true
  if (preserveActivation && prevActivated && !prevObs) {
    observatoryMode = false
    webViews.setOverlayPaused(isModalOpen())
  }
  if (!isSmokeMode && shells[0] && !shells[0].win.isDestroyed()) {
    pulseShellToForeground(shells[0].win, !preserveActivation || observatoryMode)
  }
  syncDocking({ force: preserveActivation && !observatoryMode })

  startMagnetWatcher()
  await refreshProjectData()
  if (!isSmokeMode) void refreshIntelData()
  else await refreshIntelData()

  if (isSmokeMode) {
    if (smokeShotPath && shells[0] && !shells[0].win.isDestroyed()) {
      await new Promise((r) => setTimeout(r, 350))
      try {
        const img = await shells[0].win.webContents.capturePage()
        fs.mkdirSync(path.dirname(smokeShotPath), { recursive: true })
        fs.writeFileSync(smokeShotPath, img.toPNG())
      } catch {
        // ignore
      }
    }
    const report = {
      ok: true,
      timestamp: new Date().toISOString(),
      machine: loaded.machine,
      mode,
      observatoryMode,
      stageViewMode,
      displaySig,
      bridgePort: bridgeServer.getPort(),
      vpn: vpnState,
      ensemblesCount: ensembles.length,
      repos: repoStatuses,
      projectsCount: projectCards.length,
      intelTrendingCount: intelBundle.trending.length,
      intelRadarCount: intelBundle.radar.length,
      intelErrors: intelBundle.errors,
      managedSnapshots: dockEngine.snapshot()
    }
    if (smokeOutPath) {
      fs.mkdirSync(path.dirname(smokeOutPath), { recursive: true })
      fs.writeFileSync(smokeOutPath, JSON.stringify(report, null, 2), 'utf-8')
    }
    dockEngine.releaseAll()
    bridgeServer.stop()
    webViews.destroyAll()
    quitting = true
    setTimeout(() => {
      app.quit()
      setTimeout(() => app.exit(0), 500)
    }, 250)
  }
}

function quitCleanly(): void {
  quitting = true
  app.quit()
}

const gotLock = isSmokeMode || isNoLaunchMode ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => restoreEverythingToBridge(true))

  void app.whenReady().then(() => {
    projectRoot = resolveProjectRoot()
    loaded = loadConfig(projectRoot, undefined, testConfigPath || undefined)
    board = new MessageBoard(projectRoot)
    ensembles = loadEnsembles(projectRoot)
    cachedRadarSettings = readRadarSettings(projectRoot)
    cachedObsidianVaults = discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? [])
    worldProgress = loadWorldProgress(projectRoot)
    void probeLocalAiHealth(true).then(() => broadcastState())
    intelBundle = loadCachedIntelBundle(projectRoot)

    // 自动校准用户 GitHub 仓库主页链接（修正历史拼写缺 l 或默认空白页）
    if (
      !loaded.config.web.githubHome ||
      loaded.config.web.githubHome === 'https://github.com' ||
      loaded.config.web.githubHome.includes('bakarlen-maker')
    ) {
      loaded.config.web.githubHome = 'https://github.com/baklarlren-maker'
      if (!testConfigPath) {
        saveLocalWebUrls(
          projectRoot,
          {
            ...loaded.config.web,
            minutesUrl: loaded.config.apps.feishu?.minutesUrl
          },
          loaded.machine
        )
      }
    }

    copilotMirror.setOnUpdate(() => broadcastState())
    if (!isSmokeMode) {
      copilotMirror.startWatching(loaded.config.repos, cachedObsidianVaults)
    }

    modeOverride = loaded.config.ui.modeOverride
    deck = loaded.config.ui.defaultDeck
    preset = loaded.config.ui.defaultPreset
    theme = loaded.config.ui.theme
    fxTier = loaded.config.ui.fxTier
    sound = loaded.config.ui.sound
    onBattery = powerMonitor.isOnBatteryPower()

    powerMonitor.on('on-battery', () => {
      onBattery = true
      broadcastState()
    })
    powerMonitor.on('on-ac', () => {
      onBattery = false
      broadcastState()
    })

    const trayCallbacks = {
      onShowBridge: () => restoreEverythingToBridge(true),
      onAssembleBridge: () => void assembleFullBridge({ launchMissing: true }),
      onToggleObservatory: () => void setObservatoryMode(!observatoryMode),
      onRedockAll: () => syncDocking({ force: true }),
      onToggleSound: () => {
        sound = !sound
        persistPrefs()
        tray.updateMenu(trayCallbacks, sound)
        broadcastState()
      },
      onQuit: quitCleanly
    }
    activeTrayCallbacks = trayCallbacks
    webViews.setOnStateChange(() => broadcastState())
    webViews.setContextHandlers({
      getVaults: () => cachedObsidianVaults,
      onOpenIngestAdvisor: (req) => {
        if (observatoryMode) {
          observatoryMode = false
          hasActivatedDock = true
          syncDocking({ force: true })
        }
        const payload = {
          title: req.title,
          url: req.url,
          source: req.source,
          markdownBody: req.summary,
          summary: req.summary,
          categoryHint: req.source
        }
        for (const s of shells) {
          if (!s.win.isDestroyed()) {
            s.win.webContents.send('bridge:open-ingest-advisor', payload)
          }
        }
      },
      onSaveToVault: (req) => {
        const saved = saveIntelNoteToVault(req.vaultPath, {
          title: req.title,
          url: req.url,
          source: req.source,
          summary: req.summary
        })
        if (saved.ok) {
          const vName = path.basename(req.vaultPath)
          cachedObsidianVaults = discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? [])
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'obsidian-note',
            title: req.title,
            vaultName: vName
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', toSlot: 'obsidian', label: `📥 已划词存入 ${vName} · ${fly.rewardSummary}` })
          broadcastState()
        }
      },
      onDispatchAi: (target, text, from) => {
        if (target === 'dual') {
          void performDualAiDispatch({ text, from })
        } else {
          void performDispatch({ to: target, text, from, ensembleId: target, kind: 'intel' })
        }
      },
      onAddTask: (title, text, url) => {
        board.append({
          from: '内嵌网页舱',
          to: '反重力 · 总控',
          kind: 'intel',
          title,
          text: text.slice(0, 600),
          status: 'queued',
          link: url
        })
        emitFx({ type: 'beam', toSlot: 'command', label: '📌 网页摘录已入任务板待办' })
        broadcastState()
      }
    })

    registerBridgeIpc({
      getState: (sender) => {
        const inst = shells.find((s) => s.win.webContents === sender) ?? shells[0]
        return inst ? getShellState(inst) : null
      },
      setDeck: (next) => {
        if (observatoryMode) {
          observatoryMode = false
          hasActivatedDock = true
          clearAllModalLocks()
        }
        if (next !== deck) emitFx({ type: 'warp', label: `甲板 ${next}` })
        deck = next
        preset = 'default'
        focus = null
        popoutSlot = null
        persistPrefs()
        syncDocking({ force: true })
      },
      setStageSlot: (d, slot) => {
        activeStageSlot = { ...activeStageSlot, [d]: slot }
        deck = d
        preset = 'default'
        focus = null
        popoutSlot = null
        emitFx({ type: 'teleport', toSlot: slot })
        syncDocking()
      },
      setStageViewMode: (next) => {
        if (stageViewMode === 'focus' && next !== 'focus') {
          if (
            activeFocusTool === 'githubDesktop' ||
            activeFocusTool === 'obsidian' ||
            activeFocusTool === 'feishuMinutes'
          ) {
            void captureSlotSnapshot(activeFocusTool)
          }
        }
        stageViewMode = next
        focus = null
        popoutSlot = null
        const w = shells[0]?.win.getContentBounds().width ?? 1920
        // 切到宽窗焦点流或 6 窗并排时按约束自动收折边轨，切到上下分格时恢复右侧固定栏
        if (next === 'tabs' && w < 1760) {
          sidebarCollapsed = false
        } else if (next === 'focus' && w < 1760 && activeFocusTool === 'githubDesktop') {
          sidebarCollapsed = true
        }
        persistPrefs()
        syncDocking({ force: true })
      },
      setFocusTool: (slot) => {
        observatoryMode = false
        hasActivatedDock = true
        popoutSlot = null
        if (mode === 'panorama') {
          preset = 'default'
          focus = focus === slot ? null : slot
          emitFx({
            type: 'teleport',
            toSlot: slot,
            label: focus ? `全景宽窗聚焦 → ${SLOT_LABELS[slot]}` : '返回 12 格全景舰桥'
          })
          persistPrefs()
          syncDocking({ force: true })
          if (focus) {
            dockEngine.focusSlot(slot)
            setTimeout(() => {
              if (booted && !isModalOpen() && !observatoryMode && mode === 'panorama' && focus === slot) {
                dockEngine.ensureBridgeZOrder()
                dockEngine.focusSlot(slot)
              }
            }, 160)
          }
          return
        }
        activeFocusTool = slot
        deck = 1
        preset = 'default'
        stageViewMode = 'focus'
        focus = null
        emitFx({ type: 'teleport', toSlot: slot, label: `切换主阅读 → ${SLOT_LABELS[slot]}` })
        persistPrefs()
        syncDocking({ force: true })
        dockEngine.focusSlot(slot)
        // 若目标应用刚从最小化唤醒，160ms 后二次校验 Z 序确保 100% 浮于外壳之上
        setTimeout(() => {
          if (booted && !isModalOpen() && !observatoryMode && stageViewMode === 'focus' && activeFocusTool === slot) {
            dockEngine.ensureBridgeZOrder()
            dockEngine.focusSlot(slot)
          }
        }, 160)
      },
      setRow1Slot: (slot) => {
        if (popoutSlot) pulsePrimaryShellBeforeRetract()
        if (activeRow1Slot !== slot && (activeRow1Slot === 'doubao' || activeRow1Slot === 'gemini')) {
          void captureSlotSnapshot(activeRow1Slot)
        }
        row1ViewMode = 'accordion'
        activeRow1Slot = slot
        popoutSlot = null
        emitFx({ type: 'teleport', toSlot: slot, label: `第一排主视野 → ${SLOT_LABELS[slot]}` })
        persistPrefs()
        syncDocking({ force: true })
        if ((slot === 'doubao' || slot === 'gemini') && dockStatuses[slot]?.status !== 'portal') {
          dockEngine.focusSlot(slot)
        }
      },
      setRow1ViewMode: (next) => {
        if (popoutSlot) pulsePrimaryShellBeforeRetract()
        row1ViewMode = next
        popoutSlot = null
        emitFx({ type: 'warp', label: next === 'split' ? '第一排四格均分平铺' : '第一排手风琴主次联动' })
        persistPrefs()
        syncDocking({ force: true })
      },
      setUtilSlot: (slot) => {
        if (popoutSlot) pulsePrimaryShellBeforeRetract()
        if (activeUtilSlot !== slot) {
          void captureSlotSnapshot(activeUtilSlot)
        }
        utilViewMode = 'tabs'
        activeUtilSlot = slot
        popoutSlot = null
        emitFx({ type: 'teleport', toSlot: slot, label: `第二排主视野 → ${SLOT_LABELS[slot]}` })
        persistPrefs()
        syncDocking({ force: true })
        if (dockStatuses[slot]?.status !== 'portal') {
          dockEngine.focusSlot(slot)
        }
      },
      setUtilViewMode: (next) => {
        if (popoutSlot) pulsePrimaryShellBeforeRetract()
        if (next === 'split' && utilViewMode !== 'split') {
          void captureSlotSnapshot(activeUtilSlot)
        }
        utilViewMode = next
        popoutSlot = null
        emitFx({ type: 'warp', label: next === 'split' ? '第二排三并排平铺' : '第二排手风琴主次联动' })
        persistPrefs()
        syncDocking({ force: true })
      },
      setRow3Slot: (slot) => {
        if (popoutSlot) pulsePrimaryShellBeforeRetract()
        row3ViewMode = 'accordion'
        activeRow3Slot = slot
        popoutSlot = null
        emitFx({ type: 'teleport', toSlot: slot, label: `第三排主视野 → ${SLOT_LABELS[slot]}` })
        persistPrefs()
        syncDocking({ force: true })
      },
      setRow3ViewMode: (next) => {
        if (popoutSlot) pulsePrimaryShellBeforeRetract()
        row3ViewMode = next
        popoutSlot = null
        emitFx({ type: 'warp', label: next === 'split' ? '第三排三栏均分平铺' : '第三排手风琴主次联动' })
        persistPrefs()
        syncDocking({ force: true })
      },
      setSidebarCollapsed: (collapsed) => {
        sidebarCollapsed = collapsed
        const w = shells[0]?.win.getContentBounds().width ?? 1920
        if (!collapsed && w < 1760 && mode === 'deck' && deck === 1 && stageViewMode === 'split') {
          stageViewMode = 'tabs'
        }
        if (!collapsed && w < 1760 && mode === 'deck' && deck === 1 && stageViewMode === 'focus' && activeFocusTool === 'githubDesktop') {
          activeFocusTool = 'doubao'
        }
        persistPrefs()
        syncDocking({ force: true })
      },
      setObservatoryMode,
      setObservatoryWorld: (world) => {
        observatoryWorld = world
        const pairedTheme = defaultThemeForWorld(world)
        if (theme !== pairedTheme) {
          theme = pairedTheme
          webViews.setThemeAndTint(theme, tintShield)
          if (!testConfigPath) {
            syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme)
          } else {
            syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme, { skipHostApps: true })
          }
        }
        cachedCustomAvatars = scanCustomAvatars()
        persistPrefs()
        syncDocking()
      },
      setTintShield: (level) => {
        tintShield = level
        tintShieldExplicit = true
        webViews.setThemeAndTint(theme, tintShield)
        persistPrefs()
        broadcastState()
      },
      syncExternalDarkTheme: () => {
        const res = syncExternalAppsToDark(projectRoot, cachedObsidianVaults, theme)
        broadcastState()
        return res
      },
      activateSingleTool,
      popoutPortal: async (slot) => {
        const closingSlot = popoutSlot && (slot === null || slot === popoutSlot) ? popoutSlot : null
        if (closingSlot) {
          // 缩回前抓拍高清快照（带 220ms 超时保护，绝不卡死缩回动作）
          await Promise.race([
            captureSlotSnapshot(closingSlot),
            new Promise<void>((r) => setTimeout(r, 220))
          ])
        }
        popoutSlot = popoutSlot === slot ? null : slot
        pillDismissed = false
        if (closingSlot && !popoutSlot) {
          pulsePrimaryShellBeforeRetract()
        }
        if (popoutSlot) emitFx({ type: 'teleport', toSlot: popoutSlot, label: '聚焦弹起实窗交互' })
        syncDocking()
        if (closingSlot && !popoutSlot) {
          const topHwnd = dockEngine.getTopSnappedHwnd()
          if (topHwnd) focusWindow(topHwnd)
        }
      },
      moveReturnPill: (dx, dy, persist) => {
        if (!returnPillWin || returnPillWin.isDestroyed()) return
        const cur = returnPillWin.getBounds()
        const next = clampPillPos(cur.x + dx, cur.y + dy)
        pillPos = next
        returnPillWin.setBounds({ x: next.x, y: next.y, width: PILL_W, height: PILL_H }, false)
        if (persist) persistPrefs()
      },
      dismissReturnPill: () => {
        pillDismissed = true
        if (returnPillWin && !returnPillWin.isDestroyed() && returnPillWin.isVisible()) {
          returnPillWin.hide()
        }
      },
      assembleBridge: (opts) => assembleFullBridge(opts),
      setPreset: (next) => {
        if (observatoryMode) {
          observatoryMode = false
          hasActivatedDock = true
          clearAllModalLocks()
        }
        if (next === 'focus-code') {
          webViews.setGithubWebEnabled(true)
        }
        emitFx({ type: 'warp', label: next })
        preset = next
        focus = null
        popoutSlot = null
        persistPrefs()
        syncDocking({ force: true })
      },
      setModeOverride: (next) => {
        modeOverride = next
        focus = null
        popoutSlot = null
        persistPrefs()
        const displays = getDisplayDescriptors()
        const nextMode = pickMode(
          displays.map((d) => ({ width: d.workArea.w, height: d.workArea.h })),
          loaded.config.ui.panoramaMinWidth,
          modeOverride
        )
        const needShellRebuild =
          shells.length === 0 ||
          (nextMode === 'dual' && displays.length >= 2) !== (shells.length >= 2)
        mode = nextMode
        if (needShellRebuild) {
          rebuildShellsForDisplays()
    if (!testConfigPath) {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme)
    } else {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme, { skipHostApps: true })
    }
    void ensureScheduledCognitiveContent(projectRoot, intelBundle).then((changed) => {
      if (changed) broadcastState()
    })
        } else {
          emitFx({
            type: 'warp',
            label: nextMode === 'panorama' ? '⊞ 12格全景满血舰桥' : '◫ 四甲板宽窗聚焦舰桥'
          })
          recomputeLayouts()
        }
        syncDocking({ force: true })
      },
      toggleFocus: (slot) => {
        const wasPopoutOrFocus = Boolean(popoutSlot || focus)
        popoutSlot = null
        if (!slot || focus === slot) {
          focus = null
          if (wasPopoutOrFocus) pulsePrimaryShellBeforeRetract()
        } else {
          const td = findDeckForSlot(slot)
          if (mode === 'deck' && td && td !== deck) {
            deck = td
            preset = 'default'
          }
          focus = slot
          emitFx({ type: 'teleport', toSlot: slot })
        }
        syncDocking({ force: focus === null })
      },
      restoreToBridge: () => restoreEverythingToBridge(true),
      swapMiniSlot: (slot) => {
        if (slot === null) {
          if (miniSlot !== null) {
            miniSlot = null
          } else if (slotSwapHistory.length > 0) {
            slotSwapHistory = []
            emitFx({ type: 'warp', label: '↺ 已恢复默认 11 板块排布' })
          }
          syncDocking({ force: true })
          return
        }
        const prev = miniSlot
        if (!prev) {
          miniSlot = slot
          emitFx({ type: 'teleport', toSlot: slot, label: `已选定互换起点：${SLOT_LABELS[slot]}` })
          if (mode === 'deck') {
            const td = findDeckForSlot(slot)
            if (td) {
              deck = td
              preset = 'default'
              if (td === 1 || td === 2) activeStageSlot = { ...activeStageSlot, [td]: slot }
            }
          }
          syncDocking()
          return
        }
        if (prev === slot) {
          miniSlot = null
          broadcastState()
          return
        }
        const pair: [SlotId, SlotId] = [prev, slot]
        slotSwapHistory = [...slotSwapHistory, pair].slice(-24)
        miniSlot = null
        emitFx({
          type: 'teleport',
          fromSlot: prev,
          toSlot: slot,
          label: `⇄ ${SLOT_LABELS[prev]} 与 ${SLOT_LABELS[slot]} 已互换位置`
        })
        syncDocking({ force: true })
      },
      redockAll: () => syncDocking({ force: true }),
      snapSlotBack: async (slot) => {
        await dockEngine.snapSlotBack(slot)
        emitFx({ type: 'teleport', toSlot: slot, label: `🧲 ${SLOT_LABELS[slot]} 已吸回` })
        syncDocking()
      },
      focusSlot: (slot) => {
        clearAllModalLocks()
        if (observatoryMode) {
          observatoryMode = false
          hasActivatedDock = true
        }
        if (mode === 'panorama') {
          if (slot === 'doubao' || slot === 'gemini') {
            row1ViewMode = 'accordion'
            activeRow1Slot = slot
            syncDocking({ force: true })
          } else if (slot === 'obsidian') {
            utilViewMode = 'tabs'
            activeUtilSlot = 'obsidian'
            syncDocking({ force: true })
          } else {
            syncDocking()
          }
        }
        if (dockStatuses[slot]?.status === 'portal') {
          popoutSlot = slot
          pillDismissed = false
          emitFx({ type: 'teleport', toSlot: slot, label: '展开实窗交互' })
          syncDocking()
        } else {
          void dockEngine.focusSlot(slot)
        }
      },
      detachSlot: (slot) => {
        dockEngine.detachSlot(slot)
        syncDocking()
      },
      launchSlot: (slot) => launchSlotWithPoll(slot),
      dispatchText: performDispatch,
      dispatchDualAi: performDualAiDispatch,
      postBoardNote: (text, to = '全体舰桥', ensembleId) => {
        if (!text.trim()) return
        board.append({ from: '指挥官', to, ensembleId, kind: 'system', text: text.trim(), status: 'queued' })
        broadcastState()
      },
      advanceBoardStatus: (id) => {
        const prevStatus = board.list(60).find((b) => b.id === id)?.status
        const updated = board.advanceStatus(id)
        if (prevStatus && prevStatus !== 'done' && updated?.status === 'done') {
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'task-done',
            title: updated.title ?? updated.text.slice(0, 32)
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', label: fly.rewardSummary })
        }
        broadcastState()
      },
      updateBoardStatus: (id, status: BoardStatus) => {
        const prevStatus = board.list(60).find((b) => b.id === id)?.status
        const updated = board.updateStatus(id, status)
        if (prevStatus && prevStatus !== 'done' && updated?.status === 'done') {
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'task-done',
            title: updated.title ?? updated.text.slice(0, 32)
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', label: fly.rewardSummary })
        }
        broadcastState()
      },
      deleteBoardEntry: (id) => {
        const ok = board.deleteEntry(id)
        if (ok) broadcastState()
        return ok
      },
      clearDoneBoard: () => {
        const removed = board.clearDone()
        if (removed > 0) broadcastState()
        return removed
      },
      attachBoardArtifact: (id, artifactPath) => {
        board.attachArtifact(id, artifactPath)
        broadcastState()
      },
      dispatchAutoTriage,
      triggerEnsemble: triggerEnsembleAction,
      openObsidianVault: async (vaultName) => {
        if (!observatoryMode) {
          if (mode === 'panorama' && utilViewMode === 'tabs' && activeUtilSlot !== 'obsidian') {
            activeUtilSlot = 'obsidian'
            popoutSlot = null
            syncDocking({ force: true })
          }
          if (dockStatuses.obsidian?.status === 'portal') {
            popoutSlot = 'obsidian'
            pillDismissed = false
            syncDocking()
          }
        }
        await shell.openExternal(`obsidian://open?vault=${encodeURIComponent(vaultName)}`)
      },
      openObsidianNote: async (vaultName, relPath) => {
        if (!observatoryMode) {
          if (mode === 'panorama' && utilViewMode === 'tabs' && activeUtilSlot !== 'obsidian') {
            activeUtilSlot = 'obsidian'
            popoutSlot = null
            syncDocking({ force: true })
          }
          if (dockStatuses.obsidian?.status === 'portal') {
            popoutSlot = 'obsidian'
            pillDismissed = false
            syncDocking()
          }
        }
        await shell.openExternal(buildObsidianFileUri(vaultName, relPath))
      },
      saveIntelToObsidian: async (req) => {
        const normTarget = path.resolve(req.vaultPath).toLowerCase()
        const matchedVault = cachedObsidianVaults.find(
          (v) => path.resolve(v.path).toLowerCase() === normTarget
        )
        if (!matchedVault) {
          return { ok: false, detail: '目标路径不在星桥已识别的 Obsidian 知识库列表中' }
        }
        const saved = saveIntelNoteToVault(matchedVault.path, req)
        if (saved.ok) {
          cachedObsidianVaults = discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? [])
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'obsidian-note',
            title: req.title,
            vaultName: matchedVault.name
          })
          worldProgress = fly.progress
          board.append({
            from: '情报雷达',
            to: `Obsidian (${matchedVault.name})`,
            ensembleId: 'obsidian',
            kind: 'intel',
            title: `已入库：${req.title.slice(0, 44)}`,
            text: `${saved.detail}\n链接：${req.url}`,
            status: 'done',
            riskLevel: 'L1',
            resolution: saved.detail,
            link: req.url
          })
          emitFx({
            type: 'handoff',
            toSlot: 'obsidian',
            label: `📥 已存入 ${matchedVault.name}`
          })
          broadcastState()
        }
        return saved
      },
      openExternal: async (target) => {
        const clean = (target || '').trim()
        if (!clean || clean.startsWith('\\\\')) return
        if (/^obsidian:\/\/open\?/i.test(clean)) {
          await shell.openExternal(clean)
          return
        }
        if (/^https?:\/\//i.test(clean)) {
          try {
            const u = new URL(clean)
            if (u.protocol === 'http:' || u.protocol === 'https:') {
              await shell.openExternal(u.toString())
            }
          } catch {
            // reject malformed url
          }
          return
        }

        let localPath = ''
        if (/^file:\/\//i.test(clean)) {
          try {
            localPath = fileURLToPath(clean)
          } catch {
            return
          }
        } else if (/^[a-zA-Z]:[\\/]/.test(clean)) {
          localPath = clean
        } else {
          return
        }

        const resolved = path.resolve(localPath)
        const allowedRoots = [projectRoot, ...loaded.config.repos.map((r) => path.resolve(r.path))]
        const isInsideAllowed = allowedRoots.some((root) => {
          const normRoot = path.resolve(root).toLowerCase()
          const normTarget = resolved.toLowerCase()
          return normTarget === normRoot || normTarget.startsWith(normRoot + path.sep)
        })
        if (!isInsideAllowed || !fs.existsSync(resolved)) return

        const stat = fs.statSync(resolved)
        const SAFE_DOC_EXTS = new Set(['.md', '.txt', '.pdf', '.json', '.xlsx', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.svg'])
        if (stat.isDirectory() || SAFE_DOC_EXTS.has(path.extname(resolved).toLowerCase())) {
          await shell.openPath(resolved)
        } else {
          // 可执行或脚本文件仅在资源管理器中高亮定位，严禁直接执行
          shell.showItemInFolder(resolved)
        }
      },
      reloadWebSlot: (slot) => webViews.reload(slot),
      navWebSlot: (slot, action) => webViews.navigate(slot, action),
      setXListUrl: (url) => {
        loaded.config.web.xList = url.trim()
        saveLocalWebUrls(
          projectRoot,
          {
            ...loaded.config.web,
            minutesUrl: loaded.config.apps.feishu?.minutesUrl ?? ''
          },
          loaded.machine
        )
        persistPrefs()
        syncDocking()
      },
      saveWebUrls: (urls) => {
        loaded.config.web = {
          feishuWiki: urls.feishuWiki.trim(),
          githubHome: urls.githubHome.trim(),
          xList: urls.xList.trim()
        }
        if (urls.minutesUrl !== undefined && loaded.config.apps.feishu) {
          loaded.config.apps.feishu.minutesUrl = urls.minutesUrl.trim()
        }
        saveLocalWebUrls(
          projectRoot,
          {
            ...loaded.config.web,
            minutesUrl: loaded.config.apps.feishu?.minutesUrl
          },
          loaded.machine
        )
        persistPrefs()
        syncDocking()
      },
      saveRadarSettings: async (next) => {
        cachedRadarSettings = saveRadarSettings(projectRoot, next)
        broadcastState()
        await refreshIntelData()
      },
      moveRepo: async (index, dir) => {
        const list = [...loaded.config.repos]
        const targetIdx = dir === 'up' ? index - 1 : index + 1
        if (index < 0 || index >= list.length || targetIdx < 0 || targetIdx >= list.length) return
        const [item] = list.splice(index, 1)
        list.splice(targetIdx, 0, item)
        loaded.config.repos = list
        saveLocalRepos(projectRoot, list, loaded.machine)
        await refreshProjectData()
      },
      addRepoDialog: async () => {
        const res = await dialog.showOpenDialog(shells[0]?.win, {
          title: '选择要接入星桥的子项目文件夹',
          properties: ['openDirectory']
        })
        if (res.canceled || !res.filePaths[0]) return { added: false }
        const picked = res.filePaths[0]
        if (loaded.config.repos.some((r) => path.resolve(r.path).toLowerCase() === path.resolve(picked).toLowerCase())) {
          return { added: false }
        }
        const name = path.basename(picked)
        loaded.config.repos = [...loaded.config.repos, { name, path: picked }]
        saveLocalRepos(projectRoot, loaded.config.repos, loaded.machine)
        await refreshProjectData()
        return { added: true, name }
      },
      removeRepo: async (repoPath) => {
        loaded.config.repos = loaded.config.repos.filter(
          (r) => path.resolve(r.path).toLowerCase() !== path.resolve(repoPath).toLowerCase()
        )
        saveLocalRepos(projectRoot, loaded.config.repos, loaded.machine)
        await refreshProjectData()
      },
      gitRepoAction: handleGitRepoAction,
      setSlotRepoBindings: (slot, repoPaths) => {
        slotRepoBindings = { ...slotRepoBindings, [slot]: repoPaths }
        persistPrefs()
        broadcastState()
      },
      setOverlayPaused: (senderId, paused) => {
        const wasOpen = isModalOpen()
        if (paused) {
          pausedSenders.add(senderId)
          if (focusRaiseTimer) {
            clearTimeout(focusRaiseTimer)
            focusRaiseTimer = null
          }
        } else {
          pausedSenders.delete(senderId)
        }
        const nowOpen = isModalOpen()
        webViews.setOverlayPaused(nowOpen || popoutSlot !== null)
        // 先脉冲升顶外壳越过任意前景原生窗（如飞书/豆包/Gemini），再由 syncDocking 把全部实窗压至壳后，100% 零遮挡！
        if (!wasOpen && nowOpen && shells[0] && !shells[0].win.isDestroyed()) {
          pulseShellToForeground(shells[0].win, true)
        }
        syncDocking()
        if (!wasOpen && nowOpen && shells[0] && !shells[0].win.isDestroyed()) {
          setTimeout(() => {
            if (isModalOpen() && shells[0] && !shells[0].win.isDestroyed()) {
              pulseShellToForeground(shells[0].win, true)
            }
          }, 90)
        }
      },
      refreshIntel: refreshIntelData,
      refreshProjects: refreshProjectData,
      reconnectVpn: async () => {
        vpnState = { status: 'connecting', detail: '正在实测代理延迟...' }
        broadcastState()
        vpnState = await getVpnStatus(loaded.config.vpn, true)
        if (vpnState.status !== 'ok') {
          vpnState = await connectPreferredVpn(loaded.config.vpn, false)
        }
        broadcastState()
      },
      probeVpn: async (action = 'probe') => {
        if (action === 'wake') {
          const woke = await wakeStandaloneVpnApp(loaded.config.vpn)
          vpnState = await getVpnStatus(loaded.config.vpn, true)
          broadcastState()
          return { ok: woke.ok, detail: woke.detail, delay: vpnState.delay }
        }
        vpnState = { ...vpnState, status: 'connecting', detail: '正在实测代理外网延迟...' }
        broadcastState()
        vpnState = await getVpnStatus(loaded.config.vpn, true)
        if (vpnState.status !== 'ok') {
          vpnState = await connectPreferredVpn(loaded.config.vpn, false)
        }
        broadcastState()
        const detail =
          vpnState.status === 'ok'
            ? `🟢 ${vpnState.node ?? '代理在线'}${vpnState.delay ? ` · 实测 ${vpnState.delay}ms` : ' · 本地端口已就绪'}`
            : `⚠ ${vpnState.detail ?? '代理未就绪（右键可唤起客户端）'}`
        return { ok: vpnState.status === 'ok', detail, delay: vpnState.delay }
      },
      openRepoInDesktop: (repoPath) => openRepoInDesktopManaged(repoPath),
      openMinutes: async () => {
        if (observatoryMode) {
          observatoryMode = false
          hasActivatedDock = true
          clearAllModalLocks()
        }
        emitFx({ type: 'warp', toSlot: 'feishuMinutes', label: '飞书妙记' })
        if (mode === 'deck') {
          deck = 4
        } else if (mode === 'panorama') {
          utilViewMode = 'tabs'
          activeUtilSlot = 'feishuMinutes'
        }
        preset = 'default'
        focus = null
        popoutSlot = null
        syncDocking({ force: true })
        let focused = false
        if (dockStatuses.feishuMinutes?.status === 'portal') {
          popoutSlot = 'feishuMinutes'
          pillDismissed = false
          syncDocking()
          focused = true
        } else {
          focused = dockEngine.focusSlot('feishuMinutes')
        }
        if (!focused && !isNoLaunchMode && !isSmokeMode) {
          launchSlotWithPoll('feishuMinutes')
        }
        const mUrl = loaded.config.apps.feishu?.minutesUrl ?? ''
        if (!focused && /^https?:\/\//i.test(mUrl) && !mUrl.includes('<your-tenant>')) {
          await shell.openExternal(mUrl)
        }
      },
      setTheme: (next) => {
        theme = normalizeThemeId(next)
        observatoryWorld = defaultWorldForTheme(theme)
        webViews.setThemeAndTint(theme, tintShield)
        if (!testConfigPath) {
          syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme)
        } else {
          syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme, { skipHostApps: true })
        }
        persistPrefs()
        syncDocking()
      },
      setFxTier: (next) => {
        fxTier = next
        persistPrefs()
        broadcastState()
      },
      setCompanionStyle: (next) => {
        companionStyle = next
        persistPrefs()
        broadcastState()
      },
      setSound: (enabled) => {
        sound = enabled
        persistPrefs()
        tray.updateMenu(trayCallbacks, sound)
        broadcastState()
      },
      reportLowFps: (low) => {
        if (lowFpsDetected !== low) {
          lowFpsDetected = low
          broadcastState()
        }
      },
      clearNoise: () => {
        noisePool = []
        broadcastState()
      },
      dismissBoot: () => {
        bootRunToken += 1
        booted = true
        webViews.setOverlayPaused(isModalOpen())
        syncDocking({ force: true })
        startMagnetWatcher()
      },
      rerunBoot: () => void runBootSequence(true),
      windowAction: (win, action) => {
        if (action === 'quit') {
          quitCleanly()
          return
        }
        if (!win) return
        if (action === 'minimize') win.minimize()
        else if (action === 'maximize') {
          if (win.isMaximized()) win.unmaximize()
          else win.maximize()
        } else if (action === 'close') {
          hideToTray()
        }
      },
      probeLocalAi: async () => {
        const res = await probeLocalAiHealth(true)
        broadcastState()
        return res
      },
      startLocalOllama: async () => {
        const res = startLocalOllamaDaemon()
        setTimeout(() => {
          void probeLocalAiHealth(true).then(() => broadcastState())
        }, 1600)
        return res
      },
      pickAndTranscribeAudio: async () => {
        const res = await dialog.showOpenDialog(shells[0]?.win, {
          title: '选择要由本地 RTX 5070 Ti (faster-whisper CUDA) 极速转写的音视频文件',
          properties: ['openFile'],
          filters: [
            {
              name: '音视频媒体文件',
              extensions: ['mp3', 'm4a', 'wav', 'aac', 'flac', 'ogg', 'webm', 'mp4', 'mkv', 'mov']
            }
          ]
        })
        if (res.canceled || !res.filePaths[0]) {
          return { ok: false, text: '', markdown: '', sourceName: '', engine: 'whisper', detail: '已取消选择' }
        }
        const tr = await transcribeMediaWithWhisper(res.filePaths[0])
        if (tr.ok) {
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'whisper-transcribe',
            title: tr.sourceName
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', toSlot: 'feishuMinutes', label: fly.rewardSummary })
          broadcastState()
        }
        return tr
      },
      transcribeMicAudio: async (audioBytes, extHint) => {
        const tr = await transcribeMicBufferWithWhisper(audioBytes, extHint)
        if (tr.ok) {
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'whisper-transcribe',
            title: '星桥在线麦克风速记'
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', toSlot: 'feishuMinutes', label: fly.rewardSummary })
          broadcastState()
        }
        return tr
      },
      pickAndIngestDocling: async (vaultPath) => {
        const normTarget = path.resolve(vaultPath).toLowerCase()
        const matchedVault = cachedObsidianVaults.find(
          (v) => path.resolve(v.path).toLowerCase() === normTarget
        )
        if (!matchedVault) {
          return {
            ok: false,
            title: '',
            markdownPreview: '',
            engine: 'docling',
            detail: '目标路径不在星桥已识别的 Obsidian 知识库列表中'
          }
        }
        const res = await dialog.showOpenDialog(shells[0]?.win, {
          title: `选择要由 Docling CUDA 提纯并归档至「${matchedVault.name}」的文档`,
          properties: ['openFile'],
          filters: [
            {
              name: 'PDF / Office / 网页 / Markdown 文档',
              extensions: ['pdf', 'docx', 'pptx', 'xlsx', 'html', 'htm', 'md', 'txt', 'csv']
            }
          ]
        })
        if (res.canceled || !res.filePaths[0]) {
          return { ok: false, title: '', markdownPreview: '', engine: 'docling', detail: '已取消选择' }
        }
        const ing = await ingestDocumentToObsidianWithDocling(res.filePaths[0], matchedVault.path)
        if (ing.ok) {
          cachedObsidianVaults = discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? [])
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'docling-ingest',
            title: ing.title,
            vaultName: matchedVault.name
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', toSlot: 'obsidian', label: fly.rewardSummary })
          broadcastState()
        }
        return ing
      },
      suggestSmartCommit: (repoPath) => generateSmartCommitMessage(repoPath),
      setPanoSplitWeights: (patch) => {
        if (patch.rowWeights === null) panoRowWeights = undefined
        else if (patch.rowWeights) panoRowWeights = patch.rowWeights
        if (patch.commandWidthFrac === null) commandWidthFrac = undefined
        else if (typeof patch.commandWidthFrac === 'number') commandWidthFrac = patch.commandWidthFrac
        persistPrefs()
        syncDocking({ force: true })
      },
      readCustomAvatarModel: async (role) => {
        const assets = scanCustomAvatars()
        cachedCustomAvatars = assets
        const fileName = role === 'commander' ? assets.commanderModel : assets.femaleAiModel
        if (!fileName) return { ok: false }
        const fullPath = path.resolve(assets.avatarDir, path.basename(fileName))
        if (!fullPath.toLowerCase().startsWith(path.resolve(assets.avatarDir).toLowerCase()) || !fs.existsSync(fullPath)) {
          return { ok: false }
        }
        const stat = fs.statSync(fullPath)
        if (stat.size <= 0 || stat.size > 120 * 1024 * 1024) return { ok: false }
        const buf = fs.readFileSync(fullPath)
        return {
          ok: true,
          fileName: path.basename(fullPath),
          ext: path.extname(fullPath).toLowerCase(),
          bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
        }
      },
      saveMarsFacilityLevel: (facilityId, level) => {
        worldProgress = persistMarsFacilityUpgrade(projectRoot, facilityId, level)
        broadcastState()
        return worldProgress
      },
      pickAppExeDialog: async (appId) => {
        const isVpn = appId === 'vpn'
        if (!isVpn && !loaded.config.apps[appId]) {
          return { ok: false, detail: '未知的软件配置项' }
        }
        const label = isVpn ? '独立网络代理客户端' : loaded.config.apps[appId].label
        const res = await dialog.showOpenDialog(shells[0]?.win, {
          title: `选择「${label}」的可执行文件 (.exe)`,
          properties: ['openFile'],
          filters: [{ name: 'Windows 可执行程序', extensions: ['exe', 'bat', 'cmd'] }]
        })
        if (res.canceled || !res.filePaths[0]) {
          return { ok: false, detail: '已取消选择路径' }
        }
        const picked = res.filePaths[0]
        saveLocalAppExe(projectRoot, appId, picked, loaded.machine)
        if (isVpn) {
          loaded.config.vpn.exe = picked
        } else {
          loaded.config.apps[appId].exe = picked
          if (appId === 'antigravity' && loaded.config.apps.antigravity2) {
            loaded.config.apps.antigravity2.exe = picked
          }
        }
        syncDocking()
        return { ok: true, exe: picked, detail: `✓ 已更新「${label}」路径并写入本机私密配置` }
      },
      rebindShortcuts: () => {
        if (!isSmokeMode) {
          shortcutAudit = bindAllGlobalShortcuts()
        }
        broadcastState()
        return shortcutAudit
      },
      diagnoseGitPlain: (repoPath) => {
        const norm = path.resolve(repoPath).toLowerCase()
        const matched = loaded.config.repos.find((r) => path.resolve(r.path).toLowerCase() === norm)
        if (!matched) {
          return Promise.resolve({
            repoName: '未知仓库',
            repoPath,
            branch: 'main',
            changesCount: 0,
            aheadCount: 0,
            behindCount: 0,
            coreCount: 0,
            configCount: 0,
            categorySummaryZh: '未授权路径',
            headlineZh: '该路径未登记在星桥仓库列表中',
            detailExplanationZh: '',
            riskLevel: 'clean',
            riskLabelZh: '未授权路径',
            blockedFiles: [],
            changedFilesZh: [],
            suggestedCommitZh: '',
            options: []
          })
        }
        return diagnoseGitRepoInPlainChinese(matched.path, matched.name)
      },
      diagnoseAllGitPlain: () => diagnoseAllGitReposInPlainChinese(loaded.config.repos),
      executeGuidedGit: async (repoPath, optionId, customCommitZh) => {
        const norm = path.resolve(repoPath).toLowerCase()
        const matched = loaded.config.repos.find((r) => path.resolve(r.path).toLowerCase() === norm)
        if (!matched) {
          return {
            ok: false,
            optionId,
            headlineZh: '拒绝操作未登记在星桥白名单中的仓库',
            stepsLogZh: ['安全门禁拦截']
          }
        }
        if (optionId === 'open-ghd-inspect') {
          const ok = openRepoInDesktopManaged(matched.path)
          return {
            ok,
            optionId,
            headlineZh: ok ? `已在 GitHub Desktop 打开《${matched.name}》` : '未找到 GitHub Desktop',
            stepsLogZh: ['已唤起可视化对比视图']
          }
        }
        const res = await executeGuidedGitOption(matched.path, optionId, customCommitZh)
        await refreshProjectData()
        if (res.ok && optionId !== 'fetch-only' && optionId !== 'skip-now') {
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'git-commit',
            title: `${matched.name} (${optionId})`
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', toSlot: 'githubDesktop', label: fly.rewardSummary })
        }
        broadcastState()
        return res
      },
      executeBatchGuidedGit: async (plan) => {
        const res = await executeBatchGuidedGitOptions(loaded.config.repos, plan)
        await refreshProjectData()
        if (res.succeededCount > 0) {
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'git-commit',
            title: `批量同步 ${res.succeededCount} 个仓库`
          })
          worldProgress = fly.progress
          emitFx({ type: 'handoff', toSlot: 'githubDesktop', label: res.headlineZh })
        }
        broadcastState()
        return res
      },
      pickDoclingForIngestAdvisor: async () => {
        const res = await dialog.showOpenDialog(shells[0]?.win, {
          title: '选择 PDF / Word / PPT / Excel / 网页文档（由 RTX 5070 Ti Docling 提纯后进入智能入库判断）',
          properties: ['openFile'],
          filters: [
            {
              name: 'PDF / Office / 网页 / Markdown 文档',
              extensions: ['pdf', 'docx', 'pptx', 'xlsx', 'html', 'htm', 'md', 'txt', 'csv']
            }
          ]
        })
        if (res.canceled || !res.filePaths[0]) {
          return {
            ok: false,
            canceled: true,
            title: '',
            sourceFileName: '',
            markdownBody: '',
            engine: 'docling',
            detail: '已取消选择文档'
          }
        }
        return extractDocumentToMarkdownWithDocling(res.filePaths[0])
      },
      diagnoseIngestPlain: (req) =>
        diagnoseObsidianIngestInPlainChinese(
          req,
          cachedObsidianVaults,
          undefined,
          loaded.config.repos
        ),
      executeGuidedIngest: async (req) => {
        const res = await executeGuidedObsidianIngestWithOptionalGit(
          req,
          cachedObsidianVaults,
          loaded.config.repos
        )
        if (res.ok) {
          cachedObsidianVaults = discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? [])
          if (req.autoGitSync) {
            await refreshProjectData()
          }
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'obsidian-note',
            title: req.title,
            vaultName: res.vaultName
          })
          worldProgress = fly.progress
          emitFx({
            type: 'handoff',
            toSlot: 'obsidian',
            label: res.gitSyncHeadlineZh ? `${res.headlineZh} · ${res.gitSyncHeadlineZh}` : res.headlineZh
          })
          broadcastState()
        }
        return res
      },
      generateCognitiveArticle: async (kind) => {
        const article =
          kind === 'three-day-curiosity'
            ? await generateThreeDayCuriosityArticle(projectRoot)
            : await generateWeeklyDeepArticle(projectRoot, intelBundle)
        emitFx({
          type: 'warp',
          toSlot: 'xList',
          label: kind === 'three-day-curiosity' ? '🎲 新一篇未知奇闻已生成' : '🧠 新一期每周深度破界文已生成'
        })
        broadcastState()
        return article
      },
      submitCognitiveReflection: async (articleId, questionId, answer) => {
        const res = await submitCognitiveReflection(projectRoot, articleId, questionId, answer)
        if (res.ok) {
          const fly = recordWorkFlywheelEvent(projectRoot, {
            kind: 'obsidian-note',
            title: `认知思考内化 Lv.${res.nextDifficulty}`
          })
          worldProgress = fly.progress
          broadcastState()
        }
        return res
      },
      askCardQuestion: (req) => askCardAiQuestion(req),
      selectCopilotMirrorFile: (fullPath) => copilotMirror.selectFile(fullPath),
      translateCopilotText: (text) => copilotMirror.translateTextBilingual(text),
      translateCopilotAudioChunk: (audioBytes, extHint) =>
        copilotMirror.translateMicAudioChunk(audioBytes, extHint),
      clearCopilotBilingual: () => copilotMirror.clearBilingual()
    })

    const bindAllGlobalShortcuts = (): ShortcutAuditInfo =>
      registerBridgeShortcuts({
        onDeck: (d) => {
          if (observatoryMode) {
            observatoryMode = false
            hasActivatedDock = true
            clearAllModalLocks()
          }
          emitFx({ type: 'warp', label: `甲板 ${d}` })
          deck = d
          preset = 'default'
          focus = null
          persistPrefs()
          syncDocking({ force: true })
        },
        onStageIndex: (idx) => {
          if (deck === 1 && stageViewMode === 'focus') {
            const ft = FOCUS_TOOL_SLOTS[idx]
            if (!ft) return
            activeFocusTool = ft
            preset = 'default'
            focus = null
            popoutSlot = null
            emitFx({ type: 'teleport', toSlot: ft, label: `切换主阅读 → ${SLOT_LABELS[ft]}` })
            persistPrefs()
            syncDocking({ force: true })
            dockEngine.focusSlot(ft)
            return
          }
          const targetSlot = DECK_SLOTS[deck]?.[idx]
          if (!targetSlot) return
          activeStageSlot = { ...activeStageSlot, [deck]: targetSlot }
          preset = 'default'
          focus = null
          emitFx({ type: 'teleport', toSlot: targetSlot })
          syncDocking()
          if (NATIVE_SLOTS.includes(targetSlot as NativeSlotId)) {
            dockEngine.focusSlot(targetSlot as NativeSlotId)
          }
        },
        onRedockAll: () => syncDocking({ force: true }),
        onAssembleBridge: () => void assembleFullBridge({ launchMissing: true }),
        onRestoreToBridge: () => restoreEverythingToBridge(true),
        onToggleObservatory: () => void setObservatoryMode(!observatoryMode),
        onToggleBridgeVisibility: toggleBridgeVisibility
      })

    rebuildShellsForDisplays()
    if (!testConfigPath) {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme)
    } else {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme, { skipHostApps: true })
    }
    void ensureScheduledCognitiveContent(projectRoot, intelBundle).then((changed) => {
      if (changed) broadcastState()
    })

    if (!isSmokeMode) {
      tray.init(trayCallbacks)
      tray.updateMenu(trayCallbacks, sound)
      const scReport = bindAllGlobalShortcuts()
      shortcutAudit = scReport
      for (const conflict of scReport.conflicts) {
        pushNoise('shortcut', `热键占用：${conflict}`, '已被系统或其他程序占用，已安全跳过')
      }
    }

    screen.on('display-added', () => {
      rebuildShellsForDisplays()
    if (!testConfigPath) {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme)
    } else {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme, { skipHostApps: true })
    }
    void ensureScheduledCognitiveContent(projectRoot, intelBundle).then((changed) => {
      if (changed) broadcastState()
    })
      syncDocking()
    })
    screen.on('display-removed', () => {
      rebuildShellsForDisplays()
    if (!testConfigPath) {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme)
    } else {
      syncThemeAcrossEcosystem(projectRoot, cachedObsidianVaults, theme, { skipHostApps: true })
    }
    void ensureScheduledCognitiveContent(projectRoot, intelBundle).then((changed) => {
      if (changed) broadcastState()
    })
      syncDocking()
    })
    screen.on('display-metrics-changed', () => syncDocking())

    if (shells[0]) {
      shells[0].win.webContents.once('did-finish-load', () => void runBootSequence())
    }

    if (!isSmokeMode) {
      gitInterval = setInterval(() => void refreshProjectData(), 60_000)
      vpnInterval = setInterval(async () => {
        vpnState = await getVpnStatus(loaded.config.vpn)
        broadcastState()
      }, 30_000)
      intelInterval = setInterval(() => void refreshIntelData(), 30 * 60_000)
      cognitiveInterval = setInterval(() => {
        void ensureScheduledCognitiveContent(projectRoot, intelBundle).then((changed) => {
          if (changed) broadcastState()
        })
      }, 30 * 60_000)
    }
  })

  app.on('before-quit', () => {
    quitting = true
    clearAssembleTimers()
    copilotMirror.stopWatching()
    if (cognitiveInterval) clearInterval(cognitiveInterval)
    if (magnetInterval) clearInterval(magnetInterval)
    if (gitInterval) clearInterval(gitInterval)
    if (vpnInterval) clearInterval(vpnInterval)
    if (intelInterval) clearInterval(intelInterval)
    unregisterBridgeShortcuts()
    tray.destroy()
    bridgeServer.stop()
    webViews.destroyAll()
    dockEngine.releaseAll()
  })

  app.on('window-all-closed', () => {
    if (quitting || isSmokeMode) {
      dockEngine.releaseAll()
      app.quit()
    }
  })
}
