import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, dialog, powerMonitor, screen, shell } from 'electron'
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
import { buildDisplaySignature, type DisplayDescriptor, type PhysicalRect } from './dock/displays'
import { DockEngine } from './dock/engine'
import { getWindowState, hwndFromBuffer, restoreWindowRaw } from './dock/win32'
import { loadEnsembles } from './ensembles'
import { openRepoInGitHubDesktop, scanAllRepos } from './git/status'
import { fetchAllIntel, readRadarSettings, saveRadarSettings } from './intel/fetcher'
import { registerBridgeIpc } from './ipc'
import { ensureAppRunning, launchSingleApp } from './launcher'
import { discoverObsidianVaults } from './obsidian'
import { scanAllProjectCards } from './projects'
import { registerBridgeShortcuts, unregisterBridgeShortcuts } from './shortcuts'
import { BridgeTray } from './tray'
import { connectPreferredVpn, getVpnStatus } from './vpn/clash'
import { WebViewManager } from './webviews'
import { computeLayout, DECK_SLOTS, pickMode } from '../shared/layout'
import {
  NATIVE_SLOTS,
  SLOT_LABELS,
  type BoardEntry,
  type BootItem,
  type CompanionStyle,
  type DeckId,
  type DockInfo,
  type EffectiveCompanion,
  type EnsembleDef,
  type FxEvent,
  type FxTier,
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
let stageViewMode: StageLayoutPref = 'tabs'
let activeStageSlot: Partial<Record<DeckId, SlotId>> = { 1: 'doubao', 2: 'feishuWiki' }
let utilViewMode: StageLayoutPref = 'tabs'
let activeUtilSlot: UtilSlotId = 'obsidian'
let sidebarCollapsed = false
let miniSlot: SlotId | null = null
let magnet: MagnetPreview = { targetSlot: null, draggedSlot: null, kind: null }
let hasMaximizedApp = false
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
    utilViewMode,
    activeUtilSlot,
    sidebarCollapsed,
    magnet,
    magnetTarget: magnet.targetSlot,
    hasMaximizedApp,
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
      utilViewMode,
      activeUtilSlot,
      sidebarCollapsed
    })
    s.layout = applySlotSwaps(base)
  }
}

function syncReturnPill(): void {
  if (!returnPillWin || returnPillWin.isDestroyed()) return
  const primaryVisible = shells[0] && !shells[0].win.isDestroyed() && shells[0].win.isVisible()
  const shouldShow = booted && Boolean(primaryVisible) && (hasMaximizedApp || focus !== null || popoutSlot !== null)
  if (!shouldShow) {
    if (returnPillWin.isVisible()) returnPillWin.hide()
    return
  }
  const primaryDisp = screen.getPrimaryDisplay()
  const pillW = 216
  const pillH = 30
  const x = Math.round(primaryDisp.workArea.x + (primaryDisp.workArea.width - pillW) / 2)
  returnPillWin.setBounds({ x, y: primaryDisp.workArea.y + 4, width: pillW, height: pillH }, false)
  if (!returnPillWin.isVisible()) returnPillWin.showInactive()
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

  if (activeShells.length > 0 && booted) {
    dockStatuses = dockEngine.applyLayout(loaded.config.apps, activeShells, {
      force: options.force,
      suppressRaise: isModalOpen(),
      popoutSlot
    })
    hasMaximizedApp = Object.values(dockStatuses).some((d) => d?.status === 'maximized')
  }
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
    width: 216,
    height: 30,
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
  returnPillWin.setAlwaysOnTop(true, 'floating')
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
  focus = null
  popoutSlot = null
  hasMaximizedApp = false
  for (let i = 0; i < shells.length; i++) {
    const s = shells[i]
    if (!s.win.isDestroyed()) {
      if (s.win.isMinimized()) s.win.restore()
      s.win.show()
      if (i === 0) s.win.focus()
    }
  }
  syncDocking({ force: forceRedock })
  emitFx({ type: 'teleport', label: '已归位星桥' })
}

/**
 * 一键召唤回并整理归位完整星桥（Summon & Assemble）：
 * 1. 清除一切全屏、聚焦、弹起与脱壳混乱状态，回到完整主甲板形态；
 * 2. 扫描并召回所有已运行工具（含最小化、后台或从桌面单开的应用）吸附回各自自适应格位；
 * 3. 可选补齐未启动的核心工具并在 3 秒后自动吸入。
 */
async function assembleFullBridge(opts: { launchMissing?: boolean } = {}): Promise<{
  ok: boolean
  summonedCount: number
  names: string[]
  missingCount: number
}> {
  focus = null
  popoutSlot = null
  hasMaximizedApp = false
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
    s.win.show()
    if (i === 0) s.win.focus()
  }

  emitFx({ type: 'warp', label: '🧲 星桥一键集结归位' })
  syncDocking({ force: true })

  const summonedNames: string[] = []
  const missingEntries: Array<{ key: string; entry: LoadedConfig['config']['apps'][string] }> = []

  for (const [key, entry] of Object.entries(loaded.config.apps)) {
    const st = dockStatuses[entry.slot]
    if (st && st.status !== 'missing') {
      summonedNames.push(entry.label)
    } else if (!entry.windowIndex) {
      missingEntries.push({ key, entry })
    }
  }

  if (opts.launchMissing && missingEntries.length > 0) {
    for (const m of missingEntries) {
      launchSingleApp(m.entry)
    }
    setTimeout(() => {
      syncDocking({ force: true })
      emitFx({ type: 'teleport', label: '⚡ 补齐工具已吸附入位' })
    }, 3200)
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
    if (!booted || isModalOpen()) return
    if (focusRaiseTimer) clearTimeout(focusRaiseTimer)
    focusRaiseTimer = setTimeout(() => {
      focusRaiseTimer = null
      if (!booted || isModalOpen() || win.isDestroyed() || win.isMinimized() || !win.isVisible()) return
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
  if (saved?.utilViewMode) utilViewMode = saved.utilViewMode
  if (saved?.activeUtilSlot) activeUtilSlot = saved.activeUtilSlot
  if (typeof saved?.sidebarCollapsed === 'boolean') sidebarCollapsed = saved.sidebarCollapsed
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
      utilViewMode,
      activeUtilSlot,
      sidebarCollapsed,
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
    if ((targetDeck === 1 || targetDeck === 2) && activeStageSlot[targetDeck] !== req.to) {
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

function startMagnetWatcher(): void {
  if (isSmokeMode || magnetInterval) return
  magnetInterval = setInterval(async () => {
    const anyShellActive = shells.some(
      (s) => !s.win.isDestroyed() && s.win.isVisible() && !s.win.isMinimized()
    )
    if (!booted || !anyShellActive || magnetTickBusy) return
    magnetTickBusy = true
    try {
      const res = await dockEngine.tickMagnet()
      if (!isModalOpen()) {
        dockEngine.ensureBridgeZOrder()
      }
      const maxChanged = res.hasMaximizedApp !== hasMaximizedApp
      magnet = res.magnet
      hasMaximizedApp = res.hasMaximizedApp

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
              detail: '原生全屏放大中（Ctrl+Alt+Z 或点顶部胶囊缩回星桥）'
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
  webViews.setOverlayPaused(true)
  const appEntries = Object.entries(loaded.config.apps)

  bootItems = [
    { id: 'vpn', label: 'VPN 英国节点（Clash Verge）', status: 'pending' },
    ...appEntries.map(([k, a]) => ({ id: `app:${k}`, label: a.label, status: 'pending' as const })),
    { id: 'bridge', label: '本地派单 Bridge + METR 任务板', status: 'pending' },
    { id: 'dock', label: '跨格位磁吸引擎就绪', status: 'pending' }
  ]
  broadcastState()

  const setItem = (id: string, patch: Partial<BootItem>): void => {
    bootItems = bootItems.map((it) => (it.id === id ? { ...it, ...patch } : it))
    broadcastState()
  }

  setItem('vpn', { status: 'running', detail: '正在检查代理状态...' })
  vpnState = isNoLaunchMode
    ? await getVpnStatus(loaded.config.vpn)
    : await connectPreferredVpn(loaded.config.vpn)
  setItem('vpn', {
    status: vpnState.status === 'ok' ? 'ok' : 'warn',
    detail: vpnState.node
      ? `${vpnState.node}${vpnState.delay ? ` · ${vpnState.delay}ms` : ''}`
      : vpnState.detail
  })

  const excludeHwnds = new Set(shells.map((s) => s.hwnd))
  await Promise.all(
    appEntries.map(async ([key, entry]) => {
      const id = `app:${key}`
      setItem(id, { status: 'running', detail: isNoLaunchMode ? '探测运行窗口...' : '正在检查/启动...' })
      const res = await ensureAppRunning(
        key,
        isNoLaunchMode ? { ...entry, autoLaunch: false } : entry,
        excludeHwnds,
        15000
      )
      setItem(id, { status: res.status, detail: res.detail })
      if (res.status === 'warn') pushNoise('boot', `${entry.label} 按需未启动`, res.detail ?? '')
    })
  )

  setItem('bridge', { status: 'running', detail: '启动本地环回派单服务...' })
  try {
    const desc = await bridgeServer.start({
      getHealth: () => ({ mode, deck, preset, machine: loaded.machine }),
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
      listBoard: () => board.list(40),
      postBoard: (entry) => {
        const saved = board.append(entry)
        broadcastState()
        return saved
      }
    })
    setItem('bridge', { status: 'ok', detail: `127.0.0.1:${desc.port} 已就绪` })
  } catch (err) {
    setItem('bridge', { status: 'warn', detail: err instanceof Error ? err.message : '启动失败' })
  }

  const savedOrigins: Array<{ hwnd: number; rect: PhysicalRect; maximized: boolean }> = []
  if (isSmokeMode) {
    const pre = dockEngine.scan(loaded.config.apps)
    for (const m of Object.values(pre)) {
      if (!m) continue
      const st = getWindowState(m.hwnd)
      if (st.rect) savedOrigins.push({ hwnd: m.hwnd, rect: st.rect, maximized: st.maximized })
    }
  }

  if (myToken !== bootRunToken) return

  booted = true
  webViews.setOverlayPaused(isModalOpen())
  if (!isSmokeMode && shells[0] && !shells[0].win.isDestroyed()) {
    if (!shells[0].win.isVisible()) shells[0].win.show()
    shells[0].win.focus()
  }
  syncDocking({ force: true })
  if (!isSmokeMode) {
    setTimeout(() => {
      if (booted && !isModalOpen()) dockEngine.ensureBridgeZOrder()
    }, 180)
  }
  const dockedCount = Object.values(dockStatuses).filter(
    (d) =>
      d?.status === 'docked' ||
      d?.status === 'portal' ||
      d?.status === 'popout' ||
      d?.status === 'overflow' ||
      d?.status === 'hidden'
  ).length
  setItem('dock', { status: 'ok', detail: `已接入 ${dockedCount} 个原生窗口（跨格位磁吸在线）` })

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
    for (const o of savedOrigins) restoreWindowRaw(o.hwnd, o.rect, o.maximized)
    bridgeServer.stop()
    webViews.destroyAll()
    quitting = true
    setTimeout(() => app.quit(), 300)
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
      onAssembleBridge: () => void assembleFullBridge({ launchMissing: false }),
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
        stageViewMode = next
        focus = null
        popoutSlot = null
        // 窄屏切回大格时恢复右侧栏，切到并排时由约束感知布局自动收折磁吸边轨
        if (next === 'tabs' && (shells[0]?.win.getContentBounds().width ?? 1920) < 1760) {
          sidebarCollapsed = false
        }
        persistPrefs()
        syncDocking({ force: true })
      },
      setUtilSlot: (slot) => {
        activeUtilSlot = slot
        popoutSlot = null
        emitFx({ type: 'teleport', toSlot: slot })
        persistPrefs()
        syncDocking({ force: true })
      },
      setUtilViewMode: (next) => {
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
        persistPrefs()
        syncDocking({ force: true })
      },
      popoutPortal: (slot) => {
        popoutSlot = popoutSlot === slot ? null : slot
        if (popoutSlot) emitFx({ type: 'teleport', toSlot: popoutSlot, label: '展开实窗交互' })
        syncDocking()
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
        persistPrefs()
        rebuildShellsForDisplays()
        syncDocking()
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
      launchSlot: (slot) => {
        const entry = Object.values(loaded.config.apps).find((a) => a.slot === slot)
        if (!entry) return { ok: false, error: '未找到应用配置' }
        const res = launchSingleApp(entry)
        if (res.ok) setTimeout(() => syncDocking(), 2500)
        return res
      },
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
      attachBoardArtifact: (id, artifactPath) => {
        board.attachArtifact(id, artifactPath)
        broadcastState()
      },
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
      setOverlayPaused: (senderId, paused) => {
        if (paused) {
          pausedSenders.add(senderId)
          if (focusRaiseTimer) {
            clearTimeout(focusRaiseTimer)
            focusRaiseTimer = null
          }
        } else {
          pausedSenders.delete(senderId)
        }
        webViews.setOverlayPaused(isModalOpen())
        syncDocking()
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
        onAssembleBridge: () => void assembleFullBridge({ launchMissing: false }),
        onRestoreToBridge: () => restoreEverythingToBridge(true),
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
