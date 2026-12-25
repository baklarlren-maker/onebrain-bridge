import fs from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, globalShortcut, ipcMain, powerMonitor, screen, shell } from 'electron'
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
import { openRepoInGitHubDesktop, scanAllRepos } from './git/status'
import { fetchAllIntel, readRadarSettings, saveRadarSettings } from './intel/fetcher'
import { ensureAppRunning, launchSingleApp } from './launcher'
import { discoverObsidianVaults } from './obsidian'
import { scanAllProjectCards } from './projects'
import { connectPreferredVpn, getVpnStatus } from './vpn/clash'
import { WebViewManager, type EmbeddedWebSlot } from './webviews'
import { computeLayout, DECK_SLOTS, pickMode } from '../shared/layout'
import {
  SLOT_LABELS,
  type BoardEntry,
  type BootItem,
  type DeckId,
  type DockInfo,
  type FxEvent,
  type FxTier,
  type IntelBundle,
  type LayoutMode,
  type LayoutResult,
  type NativeSlotId,
  type PresetId,
  type ProjectCardData,
  type RadarSettings,
  type RepoStatus,
  type ShellRole,
  type ShellState,
  type SlotId,
  type StageLayoutPref,
  type ThemeId,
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

let board: MessageBoard
let loaded: LoadedConfig
let projectRoot = process.cwd()

let mode: LayoutMode = 'deck'
let modeOverride: 'auto' | LayoutMode = 'auto'
let deck: DeckId = 1
let preset: PresetId = 'default'
let focus: SlotId | null = null
let stageViewMode: StageLayoutPref = 'tabs'
let activeStageSlot: Partial<Record<DeckId, SlotId>> = { 1: 'doubao', 2: 'feishuWiki' }
let miniSlot: SlotId | null = null
let magnetTarget: SlotId | null = null
let hasMaximizedApp = false
let modalOpen = false
let displaySig = ''

let theme: ThemeId = 'deep-space'
let fxTier: 'auto' | FxTier = 'auto'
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
  return {
    mode,
    role: shellInst.role,
    deck,
    preset,
    focus,
    stageViewMode,
    activeStageSlot,
    magnetTarget,
    hasMaximizedApp,
    layout: shellInst.layout,
    boot: bootItems,
    booted,
    dock: dockStatuses,
    vpn: vpnState,
    repos: repoStatuses,
    projects: projectCards,
    intel: intelBundle,
    board: board ? board.list(30) : [],
    miniSlot,
    theme,
    fxTier,
    effectiveFxTier: getEffectiveFxTier(),
    sound,
    onBattery,
    webUrls: loaded.config.web,
    radarSettings: readRadarSettings(projectRoot),
    obsidianVaults: discoverObsidianVaults(loaded.config.apps.obsidian?.vaults ?? []),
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
    if (!s.win.isDestroyed()) {
      s.win.webContents.send('bridge:state', getShellState(s))
    }
  }
  if (fxOverlayWin && !fxOverlayWin.isDestroyed() && shells[0]) {
    fxOverlayWin.webContents.send('bridge:state', getShellState(shells[0]))
  }
  syncReturnPill()
}

/** 闲时休眠的 FX 层：仅在特效播放的 0.4~1.1s 期间显窗并渲染，播完立刻隐藏（平时 0% 核显占用） */
function emitFx(event: Omit<FxEvent, 'id' | 'ts'>): void {
  const fx: FxEvent = { ...event, id: ++fxCounter, ts: Date.now() }
  lastFx = fx
  for (const s of shells) {
    if (!s.win.isDestroyed()) s.win.webContents.send('bridge:fx', fx)
  }
  if (fxOverlayWin && !fxOverlayWin.isDestroyed() && getEffectiveFxTier() !== 'low') {
    const primary = shells[0]
    if (primary && !primary.win.isDestroyed() && !primary.win.isMinimized()) {
      fxOverlayWin.setBounds(primary.win.getContentBounds(), false)
      if (!fxOverlayWin.isVisible()) fxOverlayWin.showInactive()
      fxOverlayWin.webContents.send('bridge:fx', fx)
      if (fxHideTimer) clearTimeout(fxHideTimer)
      const keepMs = fx.type === 'handoff' ? 1150 : 750
      fxHideTimer = setTimeout(() => {
        fxHideTimer = null
        if (fxOverlayWin && !fxOverlayWin.isDestroyed()) fxOverlayWin.hide()
      }, keepMs)
    }
  }
}

function recomputeLayouts(): void {
  for (const s of shells) {
    if (s.win.isDestroyed()) continue
    const cb = s.win.getContentBounds()
    s.layout = computeLayout({
      width: cb.width,
      height: cb.height,
      mode,
      role: s.role,
      deck,
      preset,
      focus,
      stageViewMode,
      activeStageSlot
    })
  }
}

/** 仅当有原生窗口被全屏放大、或处于聚焦放大态时，在屏幕顶部居中显示一枚轻量「↩ 缩回星桥」胶囊 */
function syncReturnPill(): void {
  if (!returnPillWin || returnPillWin.isDestroyed()) return
  const shouldShow = booted && (hasMaximizedApp || focus !== null)
  if (!shouldShow) {
    if (returnPillWin.isVisible()) returnPillWin.hide()
    return
  }
  const primaryDisp = screen.getPrimaryDisplay()
  const pillW = 204
  const pillH = 30
  const x = Math.round(primaryDisp.workArea.x + (primaryDisp.workArea.width - pillW) / 2)
  const y = primaryDisp.workArea.y + 4
  returnPillWin.setBounds({ x, y, width: pillW, height: pillH }, false)
  if (!returnPillWin.isVisible()) returnPillWin.showInactive()
}

function syncDocking(options: { force?: boolean } = {}): void {
  if (shells.length === 0) return
  recomputeLayouts()
  const activeShells = shells
    .filter((s) => !s.win.isDestroyed() && !s.win.isMinimized())
    .map((s) => {
      const cb = s.win.getContentBounds()
      const disp = screen.getDisplayMatching(cb)
      return {
        hwnd: s.hwnd,
        originDip: { x: cb.x, y: cb.y },
        scaleFactor: disp.scaleFactor,
        layout: s.layout
      }
    })

  if (activeShells.length > 0 && booted) {
    dockStatuses = dockEngine.applyLayout(loaded.config.apps, activeShells, {
      force: options.force,
      suppressRaise: modalOpen
    })
    hasMaximizedApp = Object.values(dockStatuses).some((d) => d?.status === 'maximized')
  }
  webViews.sync(
    loaded.config.web,
    shells.map((s) => ({ win: s.win, layout: s.layout })),
    booted
  )
  broadcastState()
}

/** 拖动/缩放外壳后防抖 180ms 再同步，彻底杜绝移动过程中的窗口抖动与跳屏 */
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

function createFxOverlay(primary: ShellInstance): void {
  if (isSmokeMode) return
  if (fxOverlayWin && !fxOverlayWin.isDestroyed()) fxOverlayWin.destroy()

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
    show: false, // 闲时隐藏，0% GPU 占用！
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  fxOverlayWin.setIgnoreMouseEvents(true)
  fxOverlayWin.setAlwaysOnTop(true, 'screen-saver')
  dockEngine.registerShellHwnd(hwndFromBuffer(fxOverlayWin.getNativeWindowHandle()))
  loadRendererUrl(fxOverlayWin, '?overlay=1')
}

function createReturnPill(): void {
  if (isSmokeMode) return
  if (returnPillWin && !returnPillWin.isDestroyed()) returnPillWin.destroy()

  returnPillWin = new BrowserWindow({
    width: 204,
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
      sandbox: false
    }
  })
  returnPillWin.setAlwaysOnTop(true, 'floating')
  dockEngine.registerShellHwnd(hwndFromBuffer(returnPillWin.getNativeWindowHandle()))
  loadRendererUrl(returnPillWin, '?pill=1')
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
      sandbox: false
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
    activeStageSlot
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
  win.on('restore', scheduleMoveResizeSync)

  // 点击星桥背景/顶底栏后：仅在无弹层、已就绪时轻柔把「已吸附」窗口摆到外壳之上（不抢焦点、不跳屏）
  win.on('focus', () => {
    if (!booted || modalOpen) return
    if (focusRaiseTimer) clearTimeout(focusRaiseTimer)
    focusRaiseTimer = setTimeout(() => {
      focusRaiseTimer = null
      if (!booted || modalOpen || win.isDestroyed() || win.isMinimized()) return
      dockEngine.raiseSnappedVisible()
    }, 90)
  })

  win.on('minimize', () => {
    if (fxOverlayWin && !fxOverlayWin.isDestroyed()) fxOverlayWin.hide()
  })

  win.on('closed', () => {
    dockEngine.unregisterShellHwnd(hwnd)
    const idx = shells.indexOf(inst)
    if (idx >= 0) shells.splice(idx, 1)
    if (role === 'primary' || role === 'single') {
      if (fxOverlayWin && !fxOverlayWin.isDestroyed()) fxOverlayWin.destroy()
      if (returnPillWin && !returnPillWin.isDestroyed()) returnPillWin.destroy()
      for (const other of [...shells]) {
        if (!other.win.isDestroyed()) other.win.close()
      }
    }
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
  if (saved?.stageViewMode) stageViewMode = saved.stageViewMode
  if (saved?.theme) theme = saved.theme
  if (saved?.fxTier) fxTier = saved.fxTier
  if (typeof saved?.sound === 'boolean') sound = saved.sound
  if (saved?.xListUrl) loaded.config.web.xList = saved.xListUrl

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
  if (shells[0]) {
    createFxOverlay(shells[0])
    createReturnPill()
  }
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
      theme,
      fxTier,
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

/** 一键退回星桥：退出任意原生最大化或聚焦放大，平滑吸回原格位 */
function restoreEverythingToBridge(): void {
  focus = null
  hasMaximizedApp = false
  for (const s of shells) {
    if (!s.win.isDestroyed()) {
      if (s.win.isMinimized()) s.win.restore()
      s.win.show()
    }
  }
  syncDocking({ force: true })
  emitFx({ type: 'teleport', label: '已归位星桥' })
}

async function performDispatch(req: {
  to: NativeSlotId
  text: string
  from?: string
  kind?: BoardEntry['kind']
}): Promise<{ ok: boolean; entry?: BoardEntry; detail?: string }> {
  const targetDeck = findDeckForSlot(req.to)
  if (mode === 'deck' && targetDeck) {
    let changed = false
    if (targetDeck !== deck) {
      deck = targetDeck
      preset = 'default'
      focus = null
      changed = true
    }
    if ((targetDeck === 1 || targetDeck === 2) && activeStageSlot[targetDeck] !== req.to) {
      activeStageSlot = { ...activeStageSlot, [targetDeck]: req.to }
      changed = true
    }
    if (changed) syncDocking()
  }

  emitFx({
    type: 'beam',
    fromSlot: 'command',
    toSlot: req.to,
    label: `派单 → ${SLOT_LABELS[req.to]}`
  })

  const entry = board.append({
    from: req.from || '反重力 · 总控',
    to: SLOT_LABELS[req.to],
    kind: req.kind || 'dispatch',
    text: req.text.slice(0, 140),
    status: 'queued'
  })
  broadcastState()

  const focused = dockEngine.focusSlot(req.to)
  if (!focused) {
    board.updateStatus(entry.id, 'done')
    broadcastState()
    return { ok: false, entry, detail: `${SLOT_LABELS[req.to]} 窗口未运行，请先启动后再派单` }
  }

  const paste = await safePasteToFocusedWindow(req.text)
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
    detail: paste.ok ? '已粘贴到目标输入框（人工确认后按回车发送）' : '模拟粘贴未生效'
  }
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
  broadcastState()
}

function startMagnetWatcher(): void {
  if (isSmokeMode || magnetInterval) return
  magnetInterval = setInterval(async () => {
    if (!booted || magnetTickBusy) return
    magnetTickBusy = true
    try {
      const res = await dockEngine.tickMagnet()
      const maxChanged = res.hasMaximizedApp !== hasMaximizedApp
      magnetTarget = res.magnetTarget
      hasMaximizedApp = res.hasMaximizedApp

      if (res.snappedSlot) {
        emitFx({
          type: 'teleport',
          toSlot: res.snappedSlot,
          label: `🧲 ${SLOT_LABELS[res.snappedSlot]} 已磁吸归位`
        })
      }
      if (res.changed || maxChanged) {
        // 仅刷新状态指示，不强行重排其他窗口，防止跳屏
        for (const app of Object.values(loaded.config.apps)) {
          const m = dockEngine.getManaged(app.slot)
          if (!m) continue
          if (m.attach === 'free') {
            dockStatuses[app.slot] = {
              status: 'free',
              title: m.title,
              detail: '已自由脱壳（拖近格位自动磁吸，或点「吸回」）'
            }
          } else if (m.attach === 'maximized') {
            dockStatuses[app.slot] = {
              status: 'maximized',
              title: m.title,
              detail: '原生全屏放大中（按 Ctrl+Shift+Z 或点顶部胶囊缩回星桥）'
            }
          } else if (m.attach === 'snapped' && m.lastTarget) {
            dockStatuses[app.slot] = { status: 'docked', title: m.title }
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
  booted = false
  const appEntries = Object.entries(loaded.config.apps)

  bootItems = [
    { id: 'vpn', label: 'VPN 英国节点（Clash Verge）', status: 'pending' },
    ...appEntries.map(([k, a]) => ({
      id: `app:${k}`,
      label: a.label,
      status: 'pending' as const
    })),
    { id: 'bridge', label: '本地派单 Bridge + 共享任务板', status: 'pending' },
    { id: 'dock', label: '零冲突磁吸引擎就绪', status: 'pending' }
  ]
  broadcastState()

  const setItem = (id: string, patch: Partial<BootItem>): void => {
    bootItems = bootItems.map((it) => (it.id === id ? { ...it, ...patch } : it))
    broadcastState()
  }

  setItem('vpn', { status: 'running', detail: '正在检查代理状态...' })
  vpnState = { status: 'connecting', detail: '正在连接首选节点...' }
  broadcastState()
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
      setItem(id, {
        status: 'running',
        detail: isNoLaunchMode ? '探测运行窗口...' : '正在检查/启动...'
      })
      const effectiveEntry = isNoLaunchMode ? { ...entry, autoLaunch: false } : entry
      const res = await ensureAppRunning(key, effectiveEntry, excludeHwnds, 15000)
      setItem(id, { status: res.status, detail: res.detail })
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
      listBoard: () => board.list(30),
      postBoard: (entry) => {
        const saved = board.append(entry)
        broadcastState()
        return saved
      }
    })
    setItem('bridge', { status: 'ok', detail: `127.0.0.1:${desc.port} 已就绪` })
  } catch (err) {
    setItem('bridge', {
      status: 'warn',
      detail: err instanceof Error ? err.message : '启动失败'
    })
  }

  setItem('dock', { status: 'running', detail: '计算格位并吸附原生窗口...' })
  const savedOrigins: Array<{ hwnd: number; rect: PhysicalRect; maximized: boolean }> = []
  if (isSmokeMode) {
    const pre = dockEngine.scan(loaded.config.apps)
    for (const m of Object.values(pre)) {
      if (!m) continue
      const st = getWindowState(m.hwnd)
      if (st.rect) savedOrigins.push({ hwnd: m.hwnd, rect: st.rect, maximized: st.maximized })
    }
  }

  booted = true
  syncDocking({ force: true })
  const dockedCount = Object.values(dockStatuses).filter(
    (d) => d?.status === 'docked' || d?.status === 'overflow' || d?.status === 'hidden'
  ).length
  setItem('dock', { status: 'ok', detail: `已接入 ${dockedCount} 个原生窗口（支持近距磁吸）` })

  startMagnetWatcher()
  await refreshProjectData()
  if (!isSmokeMode) {
    void refreshIntelData()
  } else {
    await refreshIntelData()
  }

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
      configPath: loaded.configPath,
      mode,
      stageViewMode,
      displaySig,
      bridgePort: bridgeServer.getPort(),
      vpn: vpnState,
      boot: bootItems,
      dock: dockStatuses,
      managedSnapshots: dockEngine.snapshot(),
      repos: repoStatuses,
      projectsCount: projectCards.length,
      intelTrendingCount: intelBundle.trending.length,
      intelRadarCount: intelBundle.radar.length,
      intelEscalatedCount:
        intelBundle.trending.filter((x) => x.escalated).length +
        intelBundle.radar.filter((x) => x.escalated).length,
      intelErrors: intelBundle.errors
    }
    if (smokeOutPath) {
      fs.mkdirSync(path.dirname(smokeOutPath), { recursive: true })
      fs.writeFileSync(smokeOutPath, JSON.stringify(report, null, 2), 'utf-8')
    } else {
      console.log(JSON.stringify(report, null, 2))
    }
    dockEngine.releaseAll()
    for (const o of savedOrigins) {
      restoreWindowRaw(o.hwnd, o.rect, o.maximized)
    }
    bridgeServer.stop()
    webViews.destroyAll()
    setTimeout(() => app.quit(), 300)
  }
}

function registerShortcuts(): void {
  for (const d of [1, 2, 3, 4] as DeckId[]) {
    globalShortcut.register(`CommandOrControl+${d}`, () => {
      emitFx({ type: 'warp', label: `甲板 ${d}` })
      deck = d
      preset = 'default'
      focus = null
      persistPrefs()
      syncDocking()
    })
    globalShortcut.register(`Alt+${d}`, () => {
      const list = DECK_SLOTS[deck]
      const targetSlot = list?.[d - 1]
      if (!targetSlot) return
      activeStageSlot = { ...activeStageSlot, [deck]: targetSlot }
      preset = 'default'
      focus = null
      emitFx({ type: 'teleport', toSlot: targetSlot })
      syncDocking()
    })
  }
  globalShortcut.register('CommandOrControl+Shift+R', () => {
    syncDocking({ force: true })
  })
  globalShortcut.register('CommandOrControl+Shift+Z', () => {
    restoreEverythingToBridge()
  })
  globalShortcut.register('CommandOrControl+Shift+Space', () => {
    restoreEverythingToBridge()
  })
}

function registerIpc(): void {
  ipcMain.handle('bridge:get-state', (e) => {
    const inst = shells.find((s) => s.win.webContents === e.sender) ?? shells[0]
    return inst ? getShellState(inst) : null
  })

  ipcMain.handle('bridge:set-deck', (_e, next: DeckId) => {
    if (next !== deck) emitFx({ type: 'warp', label: `甲板 ${next}` })
    deck = next
    preset = 'default'
    focus = null
    persistPrefs()
    syncDocking()
  })

  ipcMain.handle('bridge:set-stage-slot', (_e, d: DeckId, slot: SlotId) => {
    activeStageSlot = { ...activeStageSlot, [d]: slot }
    if (deck !== d) deck = d
    preset = 'default'
    focus = null
    emitFx({ type: 'teleport', toSlot: slot })
    syncDocking()
  })

  ipcMain.handle('bridge:set-stage-view-mode', (_e, next: StageLayoutPref) => {
    stageViewMode = next
    focus = null
    persistPrefs()
    syncDocking({ force: true })
  })

  ipcMain.handle('bridge:set-preset', (_e, next: PresetId) => {
    emitFx({ type: 'warp', label: next })
    preset = next
    focus = null
    persistPrefs()
    syncDocking()
  })

  ipcMain.handle('bridge:set-mode-override', (_e, next: 'auto' | LayoutMode) => {
    modeOverride = next
    focus = null
    persistPrefs()
    rebuildShellsForDisplays()
    syncDocking()
  })

  ipcMain.handle('bridge:toggle-focus', (_e, slot: SlotId | null) => {
    focus = focus === slot ? null : slot
    if (slot) emitFx({ type: 'teleport', toSlot: slot })
    syncDocking()
  })

  ipcMain.handle('bridge:restore-to-bridge', () => {
    restoreEverythingToBridge()
  })

  ipcMain.handle('bridge:swap-mini-slot', (_e, slot: SlotId | null) => {
    const prev = miniSlot
    miniSlot = slot === prev ? null : slot
    emitFx({ type: 'teleport', fromSlot: prev ?? undefined, toSlot: slot ?? undefined })
    if (slot && mode === 'deck') {
      const targetDeck = findDeckForSlot(slot)
      if (targetDeck) {
        deck = targetDeck
        preset = 'default'
        if (targetDeck === 1 || targetDeck === 2) {
          activeStageSlot = { ...activeStageSlot, [targetDeck]: slot }
        }
      }
    }
    syncDocking()
  })

  ipcMain.handle('bridge:redock-all', () => syncDocking({ force: true }))

  ipcMain.handle('bridge:snap-slot-back', async (_e, slot: NativeSlotId) => {
    await dockEngine.snapSlotBack(slot)
    emitFx({ type: 'teleport', toSlot: slot, label: `🧲 ${SLOT_LABELS[slot]} 已吸回` })
    syncDocking()
  })

  ipcMain.handle('bridge:focus-slot', (_e, slot: NativeSlotId) => {
    dockEngine.focusSlot(slot)
  })

  ipcMain.handle('bridge:detach-slot', (_e, slot: NativeSlotId) => {
    dockEngine.detachSlot(slot)
    syncDocking()
  })

  ipcMain.handle('bridge:launch-slot', (_e, slot: NativeSlotId) => {
    const entry = Object.values(loaded.config.apps).find((a) => a.slot === slot)
    if (!entry) return { ok: false, error: '未找到应用配置' }
    const res = launchSingleApp(entry)
    if (res.ok) setTimeout(() => syncDocking(), 2500)
    return res
  })

  ipcMain.handle('bridge:dispatch-text', async (_e, req) => performDispatch(req))

  ipcMain.handle('bridge:post-board-note', (_e, text: string, to = '全体舰桥') => {
    if (!text.trim()) return
    board.append({ from: '指挥官', to, kind: 'system', text: text.trim(), status: 'done' })
    broadcastState()
  })

  ipcMain.handle('bridge:open-obsidian', async (_e, vaultName: string) => {
    await shell.openExternal(`obsidian://open?vault=${encodeURIComponent(vaultName)}`)
  })

  ipcMain.handle('bridge:open-external', async (_e, target: string) => {
    if (/^https?:\/\//i.test(target)) await shell.openExternal(target)
    else await shell.openPath(target)
  })

  ipcMain.handle('bridge:reload-web-slot', (_e, slot: EmbeddedWebSlot) => {
    webViews.reload(slot)
  })

  ipcMain.handle('bridge:set-x-list-url', (_e, url: string) => {
    loaded.config.web.xList = url.trim()
    persistPrefs()
    syncDocking()
  })

  ipcMain.handle('bridge:save-radar-settings', async (_e, next: RadarSettings) => {
    saveRadarSettings(projectRoot, next)
    broadcastState()
    await refreshIntelData()
  })

  ipcMain.handle('bridge:move-repo', async (_e, index: number, dir: 'up' | 'down') => {
    const list = [...loaded.config.repos]
    const targetIdx = dir === 'up' ? index - 1 : index + 1
    if (index < 0 || index >= list.length || targetIdx < 0 || targetIdx >= list.length) return
    const [item] = list.splice(index, 1)
    list.splice(targetIdx, 0, item)
    loaded.config.repos = list
    saveLocalRepos(projectRoot, list, loaded.machine)
    await refreshProjectData()
  })

  ipcMain.handle('bridge:add-repo-dialog', async () => {
    const hostWin = shells[0]?.win
    const res = await dialog.showOpenDialog(hostWin, {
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
  })

  ipcMain.handle('bridge:remove-repo', async (_e, repoPath: string) => {
    loaded.config.repos = loaded.config.repos.filter(
      (r) => path.resolve(r.path).toLowerCase() !== path.resolve(repoPath).toLowerCase()
    )
    saveLocalRepos(projectRoot, loaded.config.repos, loaded.machine)
    await refreshProjectData()
  })

  ipcMain.handle('bridge:set-overlay-paused', (_e, paused: boolean) => {
    modalOpen = paused
    webViews.setOverlayPaused(paused)
    syncDocking()
  })

  ipcMain.handle('bridge:refresh-intel', async () => {
    await refreshIntelData()
  })

  ipcMain.handle('bridge:refresh-projects', async () => {
    await refreshProjectData()
  })

  ipcMain.handle('bridge:reconnect-vpn', async () => {
    vpnState = { status: 'connecting', detail: '正在重连英国节点...' }
    broadcastState()
    vpnState = await connectPreferredVpn(loaded.config.vpn, true)
    broadcastState()
  })

  ipcMain.handle('bridge:refresh-git', async () => {
    await refreshProjectData()
  })

  ipcMain.handle('bridge:open-repo-desktop', (_e, repoPath: string) => {
    const exe = loaded.config.apps.githubDesktop?.exe ?? ''
    return openRepoInGitHubDesktop(repoPath, exe)
  })

  ipcMain.handle('bridge:open-minutes', async () => {
    emitFx({ type: 'warp', label: '飞书妙记' })
    deck = 4
    preset = 'default'
    focus = null
    syncDocking()
    const focused = dockEngine.focusSlot('feishuMinutes')
    if (!focused && loaded.config.apps.feishu?.minutesUrl) {
      await shell.openExternal(loaded.config.apps.feishu.minutesUrl)
    }
  })

  ipcMain.handle('bridge:set-theme', (_e, next: ThemeId) => {
    theme = next
    persistPrefs()
    broadcastState()
  })

  ipcMain.handle('bridge:set-fx-tier', (_e, next: 'auto' | FxTier) => {
    fxTier = next
    persistPrefs()
    broadcastState()
  })

  ipcMain.handle('bridge:set-sound', (_e, enabled: boolean) => {
    sound = enabled
    persistPrefs()
    broadcastState()
  })

  ipcMain.handle('bridge:report-low-fps', (_e, low: boolean) => {
    if (lowFpsDetected !== low) {
      lowFpsDetected = low
      broadcastState()
    }
  })

  ipcMain.handle('bridge:dismiss-boot', () => {
    booted = true
    syncDocking({ force: true })
    startMagnetWatcher()
  })

  ipcMain.handle('bridge:rerun-boot', () => {
    void runBootSequence()
  })

  ipcMain.handle('bridge:window-action', (e, action: 'minimize' | 'maximize' | 'close') => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win) return
    if (action === 'minimize') win.minimize()
    else if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize()
      else win.maximize()
    } else if (action === 'close') {
      app.quit()
    }
  })
}

const gotLock = isSmokeMode ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    restoreEverythingToBridge()
  })

  void app.whenReady().then(() => {
    projectRoot = resolveProjectRoot()
    loaded = loadConfig(projectRoot)
    board = new MessageBoard(projectRoot)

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

    registerIpc()
    rebuildShellsForDisplays()
    if (!isSmokeMode) registerShortcuts()

    screen.on('display-added', () => {
      rebuildShellsForDisplays()
      syncDocking()
    })
    screen.on('display-removed', () => {
      rebuildShellsForDisplays()
      syncDocking()
    })
    screen.on('display-metrics-changed', () => {
      syncDocking()
    })

    const primaryShell = shells[0]
    if (primaryShell) {
      primaryShell.win.webContents.once('did-finish-load', () => {
        void runBootSequence()
      })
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
    if (magnetInterval) clearInterval(magnetInterval)
    if (gitInterval) clearInterval(gitInterval)
    if (vpnInterval) clearInterval(vpnInterval)
    if (intelInterval) clearInterval(intelInterval)
    globalShortcut.unregisterAll()
    bridgeServer.stop()
    webViews.destroyAll()
    dockEngine.releaseAll()
  })

  app.on('window-all-closed', () => {
    dockEngine.releaseAll()
    app.quit()
  })
}
