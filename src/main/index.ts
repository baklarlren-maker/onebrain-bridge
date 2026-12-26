import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, desktopCapturer, dialog, powerMonitor, screen, shell } from 'electron'
import { MessageBoard } from './board'
import {
  loadConfig,
  loadDisplayPrefs,
  saveDisplayPrefs,
  saveLocalRepos,
  type LoadedConfig
} from './config'
import { LocalBridgeServer } from './dispatch/bridge'
import { safePasteToFocusedWindow } from './dispatch/paste'
import { buildDisplaySignature, type DisplayDescriptor } from './dock/displays'
import { DockEngine } from './dock/engine'
import { focusWindow, hwndFromBuffer } from './dock/win32'
import { loadEnsembles } from './ensembles'
import { executeGitRepoAction, openRepoInGitHubDesktop, scanAllRepos } from './git/status'
import { fetchAllIntel, readRadarSettings, saveRadarSettings } from './intel/fetcher'
import { registerBridgeIpc } from './ipc'
import { launchSingleApp } from './launcher'
import { discoverObsidianVaults } from './obsidian'
import { scanAllProjectCards } from './projects'
import { registerBridgeShortcuts, unregisterBridgeShortcuts } from './shortcuts'
import { BridgeTray } from './tray'
import { connectPreferredVpn, getVpnStatus } from './vpn/clash'
import { WebViewManager } from './webviews'
import { computeLayout, DECK_SLOTS, pickMode } from '../shared/layout'
import {
  FOCUS_TOOL_SLOTS,
  NATIVE_SLOTS,
  SLOT_LABELS,
  type BoardEntry,
  type BoardStatus,
  type BootItem,
  type CompanionStyle,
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
  type ObsidianVaultInfo,
  type PresetId,
  type ProjectCardData,
  type RadarSettings,
  type RepoStatus,
  type ShellRole,
  type ShellState,
  type SlotId,
  type StageLayoutPref,
  type ThemeId,
  type UtilLayoutPref,
  type UtilSlotId,
  type VpnState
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
let utilViewMode: UtilLayoutPref = 'tabs'
let activeUtilSlot: UtilSlotId = 'obsidian'
let sidebarCollapsed = false
let pillPos: { x: number; y: number } | null = null
let pillDismissed = false
let miniSlot: SlotId | null = null
let magnet: MagnetPreview = { targetSlot: null, draggedSlot: null, kind: null }
let hasMaximizedApp = false
let observatoryMode = true
let hasActivatedDock = false
let slotSnapshots: Partial<Record<NativeSlotId, string>> = {}
let slotRepoBindings: Partial<Record<NativeSlotId, string[]>> = {}
let passiveScanTicks = 0
let assemblePollTimers: NodeJS.Timeout[] = []
const pausedSenders = new Set<number>()
const isModalOpen = (): boolean => pausedSenders.size > 0
let displaySig = ''
let slotSwapHistory: Array<[NativeSlotId, NativeSlotId]> = []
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
let magnetInterval: NodeJS.Timeout | null = null
let gitInterval: NodeJS.Timeout | null = null
let vpnInterval: NodeJS.Timeout | null = null
let intelInterval: NodeJS.Timeout | null = null
let magnetTickBusy = false

const isSmokeMode = process.argv.includes('--smoke')
const isNoLaunchMode = process.argv.includes('--no-launch')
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
    utilViewMode,
    activeUtilSlot,
    sidebarCollapsed,
    magnet,
    magnetTarget: magnet.targetSlot,
    hasMaximizedApp,
    observatoryMode,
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
    theme,
    fxTier,
    effectiveFxTier: getEffectiveFxTier(),
    companionStyle,
    effectiveCompanion: getEffectiveCompanion(),
    sound,
    onBattery,
    webUrls: loaded.config.web,
    radarSettings: cachedRadarSettings,
    obsidianVaults: cachedObsidianVaults,
    projectRoot,
    folderRenamed: path.basename(projectRoot).includes('星桥'),
    bridgePort: bridgeServer.getPort() || undefined,
    lastFx,
    tagline: loaded.config.tagline,
    machine: loaded.machine
  }
}

function broadcastState(): void {
  for (const s of shells) {
    if (!s.win.isDestroyed()) s.win.webContents.send('bridge:state', getShellState(s))
  }
  if (fxOverlayWin && !fxOverlayWin.isDestroyed() && shells[0]) {
    fxOverlayWin.webContents.send('bridge:state', {
      layout: shells[0].layout,
      theme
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
        if (fxOverlayWin && !fxOverlayWin.isDestroyed()) fxOverlayWin.hide()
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
      utilViewMode,
      activeUtilSlot,
      sidebarCollapsed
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
  webViews.setOverlayPaused(false)
  for (const s of shells) {
    if (!s.win.isDestroyed()) s.win.webContents.send('bridge:close-overlays')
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
  const activeShells = shells
    .filter((s) => !s.win.isDestroyed() && s.win.isVisible() && !s.win.isMinimized())
    .map((s) => {
      const cb = s.win.getContentBounds()
      const disp = screen.getDisplayMatching(cb)
      return {
        hwnd: s.hwnd,
        originDip: { x: cb.x, y: cb.y },
        sizeDip: { w: cb.width, h: cb.height },
        scaleFactor: disp.scaleFactor,
        layout: s.layout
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

  if (activeShells.length > 0 && booted) {
    dockStatuses = dockEngine.applyLayout(loaded.config.apps, activeShells, {
      force: options.force,
      suppressRaise: isModalOpen(),
      popoutSlot
    })
    hasMaximizedApp = Object.values(dockStatuses).some((d) => d?.status === 'maximized')
  }
  webViews.setOverlayPaused(isModalOpen())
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
  if (FOCUS_TOOL_SLOTS.includes(slot as FocusToolSlotId)) {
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
  dockEngine.focusSlot(slot)
  setTimeout(() => {
    if (booted && !isModalOpen() && !observatoryMode) {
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
    sidebarCollapsed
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
  if (saved?.utilViewMode) utilViewMode = saved.utilViewMode
  if (saved?.activeUtilSlot) activeUtilSlot = saved.activeUtilSlot
  if (typeof saved?.sidebarCollapsed === 'boolean') sidebarCollapsed = saved.sidebarCollapsed
  if (saved?.pillPos && Number.isFinite(saved.pillPos.x) && Number.isFinite(saved.pillPos.y)) {
    pillPos = saved.pillPos
  }
  if (saved?.slotRepoBindings && typeof saved.slotRepoBindings === 'object') {
    slotRepoBindings = saved.slotRepoBindings
  }
  if (saved?.theme) theme = saved.theme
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
      utilViewMode,
      activeUtilSlot,
      sidebarCollapsed,
      pillPos: pillPos ?? undefined,
      slotRepoBindings,
      theme,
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
  if (mode === 'deck' && targetDeck) {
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

  const focused = dockEngine.focusSlot(req.to)
  if (!focused) {
    broadcastState()
    return { ok: false, entry, detail: `${SLOT_LABELS[req.to]} 窗口未运行，任务保留在「待派发」，请先启动后重试` }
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
    detail: paste.detail ?? (paste.ok ? '已粘贴到目标输入框（人工确认后按回车发送）' : '模拟粘贴未生效')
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
  const res = await executeGitRepoAction(matched, action, {
    message,
    githubDesktopExe: loaded.config.apps.githubDesktop?.exe ?? ''
  })
  if (action !== 'open-desktop') {
    await refreshProjectData()
  }
  if (res.ok && (action === 'commit' || action === 'push' || action === 'pull')) {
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
      const res = await dockEngine.tickMagnet()
      if (!isModalOpen()) {
        dockEngine.ensureBridgeZOrder()
      }
      const maxChanged = res.hasMaximizedApp !== hasMaximizedApp
      magnet = res.magnet
      hasMaximizedApp = res.hasMaximizedApp

      if (res.popoutReturned) {
        await captureSlotSnapshot(res.popoutReturned)
        popoutSlot = null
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
      }
    } finally {
      magnetTickBusy = false
    }
  }, 150)
}

async function runBootSequence(): Promise<void> {
  const myToken = ++bootRunToken
  booted = false
  observatoryMode = true
  hasActivatedDock = false
  webViews.setOverlayPaused(true)

  bootItems = [
    { id: 'vpn', label: 'VPN 英国节点（Clash Verge）', status: 'pending' },
    { id: 'scan', label: '桌面工具被动巡检（不自动弹窗）', status: 'pending' },
    { id: 'bridge', label: '本地自治派单 Bridge + METR 任务板', status: 'pending' },
    { id: 'cosmic', label: '深空 6 级舰桥跃迁就绪', status: 'pending' }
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
        machine: loaded.machine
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

  setItem('cosmic', { status: 'ok', detail: '银河系 → 地月跃迁通道开启' })
  booted = true
  if (!isSmokeMode && shells[0] && !shells[0].win.isDestroyed()) {
    pulseShellToForeground(shells[0].win, true)
  }
  syncDocking()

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

const gotLock = isSmokeMode ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => restoreEverythingToBridge(true))

  void app.whenReady().then(() => {
    projectRoot = resolveProjectRoot()
    loaded = loadConfig(projectRoot)
    board = new MessageBoard(projectRoot)
    ensembles = loadEnsembles(projectRoot)
    cachedRadarSettings = readRadarSettings(projectRoot)
    cachedObsidianVaults = discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? [])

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

    registerBridgeIpc({
      getState: (sender) => {
        const inst = shells.find((s) => s.win.webContents === sender) ?? shells[0]
        return inst ? getShellState(inst) : null
      },
      setDeck: (next) => {
        if (next !== deck) emitFx({ type: 'warp', label: `甲板 ${next}` })
        deck = next
        preset = 'default'
        focus = null
        popoutSlot = null
        persistPrefs()
        syncDocking()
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
      setUtilSlot: (slot) => {
        activeUtilSlot = slot
        popoutSlot = null
        emitFx({ type: 'teleport', toSlot: slot })
        persistPrefs()
        syncDocking({ force: true })
      },
      setUtilViewMode: (next) => {
        if (next === 'split' && utilViewMode !== 'split') {
          void captureSlotSnapshot(activeUtilSlot)
        }
        utilViewMode = next
        popoutSlot = null
        emitFx({ type: 'warp', label: next === 'split' ? '工具舱三并排自适应' : '工具舱单窗大格' })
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
      activateSingleTool,
      popoutPortal: async (slot) => {
        const closingSlot = popoutSlot && (slot === null || slot === popoutSlot) ? popoutSlot : null
        if (closingSlot) {
          // 缩回前 1 帧抓拍真实实窗高清快照，彻底消灭缩回后空白框！
          await captureSlotSnapshot(closingSlot)
        }
        popoutSlot = popoutSlot === slot ? null : slot
        pillDismissed = false
        if (popoutSlot) emitFx({ type: 'teleport', toSlot: popoutSlot, label: '聚焦弹起实窗交互' })
        syncDocking()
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
        emitFx({ type: 'warp', label: next })
        preset = next
        focus = null
        popoutSlot = null
        persistPrefs()
        syncDocking()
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
        popoutSlot = null
        if (!slot || focus === slot) {
          focus = null
        } else {
          const td = findDeckForSlot(slot)
          if (mode === 'deck' && td && td !== deck) {
            deck = td
            preset = 'default'
          }
          focus = slot
          emitFx({ type: 'teleport', toSlot: slot })
        }
        syncDocking()
      },
      restoreToBridge: () => restoreEverythingToBridge(true),
      swapMiniSlot: (slot) => {
        const prev = miniSlot
        miniSlot = slot === prev ? null : slot
        emitFx({ type: 'teleport', fromSlot: prev ?? undefined, toSlot: miniSlot ?? undefined })
        if (miniSlot && mode === 'deck') {
          const td = findDeckForSlot(miniSlot)
          if (td) {
            deck = td
            preset = 'default'
            if (td === 1 || td === 2) activeStageSlot = { ...activeStageSlot, [td]: miniSlot }
          }
        }
        syncDocking()
      },
      redockAll: () => syncDocking({ force: true }),
      snapSlotBack: async (slot) => {
        await dockEngine.snapSlotBack(slot)
        emitFx({ type: 'teleport', toSlot: slot, label: `🧲 ${SLOT_LABELS[slot]} 已吸回` })
        syncDocking()
      },
      focusSlot: (slot) => {
        if (dockStatuses[slot]?.status === 'portal') {
          popoutSlot = slot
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
      postBoardNote: (text, to = '全体舰桥', ensembleId) => {
        if (!text.trim()) return
        board.append({ from: '指挥官', to, ensembleId, kind: 'system', text: text.trim(), status: 'queued' })
        broadcastState()
      },
      advanceBoardStatus: (id) => {
        board.advanceStatus(id)
        broadcastState()
      },
      updateBoardStatus: (id, status: BoardStatus) => {
        board.updateStatus(id, status)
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
        await shell.openExternal(`obsidian://open?vault=${encodeURIComponent(vaultName)}`)
      },
      openExternal: async (target) => {
        const clean = (target || '').trim()
        if (!clean || clean.startsWith('\\\\')) return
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
      setXListUrl: (url) => {
        loaded.config.web.xList = url.trim()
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
        webViews.setOverlayPaused(nowOpen)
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
        vpnState = { status: 'connecting', detail: '正在重连英国节点...' }
        broadcastState()
        vpnState = await connectPreferredVpn(loaded.config.vpn, true)
        broadcastState()
      },
      openRepoInDesktop: (repoPath) =>
        openRepoInGitHubDesktop(repoPath, loaded.config.apps.githubDesktop?.exe ?? ''),
      openMinutes: async () => {
        emitFx({ type: 'warp', label: '飞书妙记' })
        deck = 4
        preset = 'default'
        focus = null
        syncDocking()
        const focused = dockEngine.focusSlot('feishuMinutes')
        const mUrl = loaded.config.apps.feishu?.minutesUrl ?? ''
        if (!focused && /^https?:\/\//i.test(mUrl) && !mUrl.includes('<your-tenant>')) {
          await shell.openExternal(mUrl)
        }
      },
      setTheme: (next) => {
        theme = next
        persistPrefs()
        broadcastState()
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
      rerunBoot: () => void runBootSequence(),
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
      }
    })

    rebuildShellsForDisplays()

    if (!isSmokeMode) {
      tray.init(trayCallbacks)
      tray.updateMenu(trayCallbacks, sound)
      const scReport = registerBridgeShortcuts({
        onDeck: (d) => {
          emitFx({ type: 'warp', label: `甲板 ${d}` })
          deck = d
          preset = 'default'
          focus = null
          persistPrefs()
          syncDocking()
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
      for (const conflict of scReport.conflicts) {
        pushNoise('shortcut', `热键占用：${conflict}`, '已被系统或其他程序占用，已安全跳过')
      }
    }

    screen.on('display-added', () => {
      rebuildShellsForDisplays()
      syncDocking()
    })
    screen.on('display-removed', () => {
      rebuildShellsForDisplays()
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
    }
  })

  app.on('before-quit', () => {
    quitting = true
    clearAssembleTimers()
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
