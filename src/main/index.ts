import fs from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, globalShortcut, ipcMain, screen, shell } from 'electron'
import {
  loadConfig,
  loadDisplayPrefs,
  saveDisplayPrefs,
  type LoadedConfig
} from './config'
import { buildDisplaySignature, type DisplayDescriptor } from './dock/displays'
import { DockEngine } from './dock/engine'
import { getWindowState, hwndFromBuffer, restoreWindowRaw } from './dock/win32'
import type { PhysicalRect } from './dock/displays'
import { openRepoInGitHubDesktop, scanAllRepos } from './git/status'
import { ensureAppRunning, launchSingleApp } from './launcher'
import { connectPreferredVpn, getVpnStatus } from './vpn/clash'
import { computeLayout, pickMode } from '../shared/layout'
import type {
  BootItem,
  DeckId,
  DockInfo,
  LayoutMode,
  LayoutResult,
  NativeSlotId,
  PresetId,
  RepoStatus,
  ShellRole,
  ShellState,
  SlotId,
  VpnState
} from '../shared/types'

interface ShellInstance {
  role: ShellRole
  displayId: number
  win: BrowserWindow
  hwnd: number
  layout: LayoutResult
}

const dockEngine = new DockEngine()
let loaded: LoadedConfig
let projectRoot = process.cwd()

let mode: LayoutMode = 'deck'
let modeOverride: 'auto' | LayoutMode = 'auto'
let deck: DeckId = 1
let preset: PresetId = 'default'
let focus: SlotId | null = null
let displaySig = ''

let bootItems: BootItem[] = []
let booted = false
let dockStatuses: Partial<Record<NativeSlotId, DockInfo>> = {}
let vpnState: VpnState = { status: 'unknown' }
let repoStatuses: RepoStatus[] = []

const shells: ShellInstance[] = []
let syncTimer: NodeJS.Timeout | null = null
let trailingTimer: NodeJS.Timeout | null = null
let gitInterval: NodeJS.Timeout | null = null
let vpnInterval: NodeJS.Timeout | null = null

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
    layout: shellInst.layout,
    boot: bootItems,
    booted,
    dock: dockStatuses,
    vpn: vpnState,
    repos: repoStatuses,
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
      focus
    })
  }
}

function syncDocking(): void {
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
    dockStatuses = dockEngine.applyLayout(loaded.config.apps, activeShells)
  }
  broadcastState()
}

function scheduleSyncDocking(): void {
  if (!syncTimer) {
    syncTimer = setTimeout(() => {
      syncTimer = null
      syncDocking()
    }, 16)
  }
  if (trailingTimer) clearTimeout(trailingTimer)
  trailingTimer = setTimeout(() => {
    trailingTimer = null
    syncDocking()
  }, 140)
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
    title: role === 'secondary' ? '星桥 OneBrain Bridge · 副舰桥' : '星桥 OneBrain Bridge',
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
    focus
  })

  const inst: ShellInstance = { role, displayId: desc.id, win, hwnd, layout }

  const showNow = (): void => {
    if (win.isDestroyed()) return
    if (!win.isVisible()) win.show()
    if (role !== 'secondary') win.focus()
  }
  win.once('ready-to-show', showNow)
  win.webContents.once('did-finish-load', showNow)
  win.on('move', scheduleSyncDocking)
  win.on('resize', scheduleSyncDocking)
  win.on('maximize', scheduleSyncDocking)
  win.on('unmaximize', scheduleSyncDocking)
  win.on('restore', scheduleSyncDocking)
  win.on('closed', () => {
    dockEngine.unregisterShellHwnd(hwnd)
    const idx = shells.indexOf(inst)
    if (idx >= 0) shells.splice(idx, 1)
    if (role === 'primary' || role === 'single') {
      for (const other of [...shells]) {
        if (!other.win.isDestroyed()) other.win.close()
      }
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  return inst
}

function rebuildShellsForDisplays(): void {
  const displays = getDisplayDescriptors()
  displaySig = buildDisplaySignature(displays)
  const saved = loadDisplayPrefs(projectRoot, displaySig, loaded.machine)
  if (saved?.deck) deck = saved.deck
  if (saved?.preset) preset = saved.preset

  mode = pickMode(
    displays.map((d) => ({ width: d.workArea.w, height: d.workArea.h })),
    loaded.config.ui.panoramaMinWidth,
    modeOverride
  )

  // 关闭现有外壳重建（保留原生应用，仅解绑再重吸）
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
  recomputeLayouts()
}

function persistPrefs(): void {
  if (!displaySig) return
  saveDisplayPrefs(projectRoot, displaySig, { deck, preset, modeOverride }, loaded.machine)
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
    { id: 'dock', label: '窗口吸附与布局同步', status: 'pending' }
  ]
  broadcastState()

  const setItem = (id: string, patch: Partial<BootItem>): void => {
    bootItems = bootItems.map((it) => (it.id === id ? { ...it, ...patch } : it))
    broadcastState()
  }

  // 1. VPN 检查/切换
  setItem('vpn', { status: 'running', detail: '正在检查 Clash Verge 控制接口...' })
  vpnState = { status: 'connecting', detail: '正在连接首选节点...' }
  broadcastState()

  if (isNoLaunchMode) {
    vpnState = await getVpnStatus(loaded.config.vpn)
    setItem('vpn', {
      status: vpnState.status === 'ok' ? 'ok' : 'warn',
      detail: vpnState.node
        ? `${vpnState.node}${vpnState.delay ? ` · ${vpnState.delay}ms` : ''}`
        : vpnState.detail ?? '未连接（no-launch 仅检测）'
    })
  } else {
    vpnState = await connectPreferredVpn(loaded.config.vpn)
    setItem('vpn', {
      status: vpnState.status === 'ok' ? 'ok' : 'warn',
      detail: vpnState.node
        ? `${vpnState.node}${vpnState.delay ? ` · ${vpnState.delay}ms` : ''}`
        : vpnState.detail
    })
  }

  // 2. 并行启动 / 探测所有原生应用
  const excludeHwnds = new Set(shells.map((s) => s.hwnd))
  await Promise.all(
    appEntries.map(async ([key, entry]) => {
      const id = `app:${key}`
      setItem(id, { status: 'running', detail: isNoLaunchMode ? '探测运行窗口...' : '正在检查/启动...' })
      const effectiveEntry = isNoLaunchMode ? { ...entry, autoLaunch: false } : entry
      const res = await ensureAppRunning(key, effectiveEntry, excludeHwnds, 15000)
      setItem(id, { status: res.status, detail: res.detail })
    })
  )

  // 3. 吸附到位 + 扫描 Git 仓库
  setItem('dock', { status: 'running', detail: '计算格位并吸附原生窗口...' })

  // 冒烟模式下先记录现有窗口原始位置，验证完后无痕复原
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
  syncDocking()
  const dockedCount = Object.values(dockStatuses).filter(
    (d) => d?.status === 'docked' || d?.status === 'overflow' || d?.status === 'hidden'
  ).length
  setItem('dock', { status: 'ok', detail: `已接入 ${dockedCount} 个原生窗口` })

  repoStatuses = await scanAllRepos(loaded.config.repos)
  broadcastState()

  // 冒烟测试模式：写出验证报告、复原窗口并释放 Owner、退出
  if (isSmokeMode) {
    if (smokeShotPath && shells[0] && !shells[0].win.isDestroyed()) {
      await new Promise((r) => setTimeout(r, 350))
      try {
        const img = await shells[0].win.webContents.capturePage()
        fs.mkdirSync(path.dirname(smokeShotPath), { recursive: true })
        fs.writeFileSync(smokeShotPath, img.toPNG())
      } catch {
        // ignore screenshot errors
      }
    }
    const report = {
      ok: true,
      timestamp: new Date().toISOString(),
      machine: loaded.machine,
      configPath: loaded.configPath,
      mode,
      displaySig,
      vpn: vpnState,
      boot: bootItems,
      dock: dockStatuses,
      managedSnapshots: dockEngine.snapshot(),
      repos: repoStatuses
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
    setTimeout(() => app.quit(), 300)
  }
}

function registerShortcuts(): void {
  const decks: DeckId[] = [1, 2, 3, 4]
  for (const d of decks) {
    globalShortcut.register(`CommandOrControl+${d}`, () => {
      deck = d
      preset = 'default'
      focus = null
      persistPrefs()
      syncDocking()
    })
  }
  globalShortcut.register('CommandOrControl+Shift+R', () => {
    syncDocking()
  })
  globalShortcut.register('CommandOrControl+Shift+Space', () => {
    for (const s of shells) {
      if (!s.win.isDestroyed()) {
        if (s.win.isMinimized()) s.win.restore()
        s.win.focus()
      }
    }
    syncDocking()
  })
}

function registerIpc(): void {
  ipcMain.handle('bridge:get-state', (e) => {
    const inst = shells.find((s) => s.win.webContents === e.sender) ?? shells[0]
    return inst ? getShellState(inst) : null
  })

  ipcMain.handle('bridge:set-deck', (_e, next: DeckId) => {
    deck = next
    preset = 'default'
    focus = null
    persistPrefs()
    syncDocking()
  })

  ipcMain.handle('bridge:set-preset', (_e, next: PresetId) => {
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
    syncDocking()
  })

  ipcMain.handle('bridge:redock-all', () => {
    syncDocking()
  })

  ipcMain.handle('bridge:focus-slot', (_e, slot: NativeSlotId) => {
    dockEngine.focusSlot(slot)
  })

  ipcMain.handle('bridge:detach-slot', (_e, slot: NativeSlotId) => {
    dockEngine.detachSlot(slot)
  })

  ipcMain.handle('bridge:launch-slot', (_e, slot: NativeSlotId) => {
    const entry = Object.values(loaded.config.apps).find((a) => a.slot === slot)
    if (!entry) return { ok: false, error: '未找到应用配置' }
    const res = launchSingleApp(entry)
    if (res.ok) setTimeout(() => syncDocking(), 2500)
    return res
  })

  ipcMain.handle('bridge:reconnect-vpn', async () => {
    vpnState = { status: 'connecting', detail: '正在重连英国节点...' }
    broadcastState()
    vpnState = await connectPreferredVpn(loaded.config.vpn, true)
    broadcastState()
  })

  ipcMain.handle('bridge:refresh-git', async () => {
    repoStatuses = await scanAllRepos(loaded.config.repos)
    broadcastState()
  })

  ipcMain.handle('bridge:open-repo-desktop', (_e, repoPath: string) => {
    const exe = loaded.config.apps.githubDesktop?.exe ?? ''
    return openRepoInGitHubDesktop(repoPath, exe)
  })

  ipcMain.handle('bridge:open-minutes', async () => {
    // 优先切到甲板 4 并聚焦飞书；如配置了租户妙记 URL 且飞书未打开则同步拉起
    deck = 4
    preset = 'default'
    focus = null
    syncDocking()
    const focused = dockEngine.focusSlot('feishuMinutes')
    if (!focused && loaded.config.apps.feishu?.minutesUrl) {
      await shell.openExternal(loaded.config.apps.feishu.minutesUrl)
    }
  })

  ipcMain.handle('bridge:dismiss-boot', () => {
    booted = true
    syncDocking()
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

// 仅在非冒烟模式下启用单实例锁
const gotLock = isSmokeMode ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    for (const s of shells) {
      if (!s.win.isDestroyed()) {
        if (s.win.isMinimized()) s.win.restore()
        s.win.focus()
      }
    }
    syncDocking()
  })

  void app.whenReady().then(() => {
    projectRoot = resolveProjectRoot()
    loaded = loadConfig(projectRoot)
    modeOverride = loaded.config.ui.modeOverride
    deck = loaded.config.ui.defaultDeck
    preset = loaded.config.ui.defaultPreset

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
      gitInterval = setInterval(async () => {
        repoStatuses = await scanAllRepos(loaded.config.repos)
        broadcastState()
      }, 60_000)

      vpnInterval = setInterval(async () => {
        vpnState = await getVpnStatus(loaded.config.vpn)
        broadcastState()
      }, 30_000)
    }
  })

  app.on('before-quit', () => {
    if (gitInterval) clearInterval(gitInterval)
    if (vpnInterval) clearInterval(vpnInterval)
    globalShortcut.unregisterAll()
    dockEngine.releaseAll()
  })

  app.on('window-all-closed', () => {
    dockEngine.releaseAll()
    app.quit()
  })
}
