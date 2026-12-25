// IPC 强类型路由层（全量运行时白名单校验，从 index.ts 解耦渲染层入口）
import { BrowserWindow, ipcMain } from 'electron'
import {
  FOCUS_TOOL_SLOTS,
  NATIVE_SLOTS,
  UTIL_SLOTS,
  type BoardEntry,
  type BoardStatus,
  type CompanionStyle,
  type DeckId,
  type FocusToolSlotId,
  type FxTier,
  type GitRepoActionKind,
  type GitRepoActionResult,
  type LayoutMode,
  type NativeSlotId,
  type PresetId,
  type RadarSettings,
  type ShellState,
  type SlotId,
  type StageLayoutPref,
  type ThemeId,
  type UtilLayoutPref,
  type UtilSlotId
} from '../shared/types'
import type { EmbeddedWebSlot } from './webviews'

const VALID_DECKS = new Set<number>([1, 2, 3, 4])
const VALID_STAGE_MODES = new Set<string>(['focus', 'tabs', 'split'])
const VALID_UTIL_MODES = new Set<string>(['tabs', 'split'])
const VALID_UTIL_SLOTS = new Set<string>(UTIL_SLOTS)
const VALID_FOCUS_TOOLS = new Set<string>(FOCUS_TOOL_SLOTS)
const VALID_NATIVE_SLOTS = new Set<string>(NATIVE_SLOTS)
const VALID_ALL_SLOTS = new Set<string>([...NATIVE_SLOTS, 'feishuWiki', 'githubHome', 'xList', 'trending', 'radar'])
const VALID_PRESETS = new Set<string>(['default', 'focus-code', 'meeting'])
const VALID_MODES = new Set<string>(['auto', 'deck', 'panorama', 'dual'])
const VALID_THEMES = new Set<string>(['deep-space', 'holo-blueprint', 'mars-outpost'])
const VALID_FX_TIERS = new Set<string>(['auto', 'high', 'mid', 'low'])
const VALID_COMPANIONS = new Set<string>(['auto', 'astronaut', 'mech-bot', 'off'])
const VALID_WEB_SLOTS = new Set<string>(['feishuWiki', 'githubHome', 'xList'])
const VALID_WIN_ACTIONS = new Set<string>(['minimize', 'maximize', 'close', 'quit'])
const VALID_GIT_ACTIONS = new Set<string>(['fetch', 'pull', 'commit', 'push', 'open-desktop'])
const VALID_BOARD_STATUS = new Set<string>(['queued', 'pasted', 'running', 'review', 'done'])

export interface BridgeIpcController {
  getState: (sender: Electron.WebContents) => ShellState | null
  setDeck: (deck: DeckId) => void
  setStageSlot: (deck: DeckId, slot: SlotId) => void
  setStageViewMode: (mode: StageLayoutPref) => void
  setFocusTool: (slot: FocusToolSlotId) => void
  setUtilSlot: (slot: UtilSlotId) => void
  setUtilViewMode: (mode: UtilLayoutPref) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setObservatoryMode: (open: boolean) => Promise<void>
  activateSingleTool: (slot: NativeSlotId) => Promise<{ ok: boolean; error?: string }>
  popoutPortal: (slot: NativeSlotId | null) => Promise<void>
  moveReturnPill: (dx: number, dy: number, persist?: boolean) => void
  dismissReturnPill: () => void
  assembleBridge: (opts?: { launchMissing?: boolean }) => Promise<{
    ok: boolean
    summonedCount: number
    names: string[]
    missingCount: number
  }>
  setPreset: (preset: PresetId) => void
  setModeOverride: (mode: 'auto' | LayoutMode) => void
  toggleFocus: (slot: SlotId | null) => void
  restoreToBridge: () => void
  swapMiniSlot: (slot: SlotId | null) => void
  redockAll: () => void
  snapSlotBack: (slot: NativeSlotId) => Promise<void>
  focusSlot: (slot: NativeSlotId) => void
  detachSlot: (slot: NativeSlotId) => void
  launchSlot: (slot: NativeSlotId) => { ok: boolean; error?: string }
  dispatchText: (req: {
    to: NativeSlotId
    text: string
    from?: string
    ensembleId?: string
    kind?: BoardEntry['kind']
  }) => Promise<{ ok: boolean; detail?: string }>
  postBoardNote: (text: string, to?: string, ensembleId?: string) => void
  advanceBoardStatus: (id: string) => void
  updateBoardStatus: (id: string, status: BoardStatus) => void
  deleteBoardEntry: (id: string) => boolean
  clearDoneBoard: () => number
  attachBoardArtifact: (id: string, artifactPath: string) => void
  dispatchAutoTriage: () => Promise<{ ok: boolean; detail?: string }>
  triggerEnsemble: (ensembleId: string) => Promise<{ ok: boolean; detail?: string }>
  openObsidianVault: (vaultName: string) => Promise<void>
  openExternal: (target: string) => Promise<void>
  reloadWebSlot: (slot: EmbeddedWebSlot) => void
  setXListUrl: (url: string) => void
  saveRadarSettings: (next: RadarSettings) => Promise<void>
  moveRepo: (index: number, dir: 'up' | 'down') => Promise<void>
  addRepoDialog: () => Promise<{ added: boolean; name?: string }>
  removeRepo: (repoPath: string) => Promise<void>
  gitRepoAction: (repoPath: string, action: GitRepoActionKind, message?: string) => Promise<GitRepoActionResult>
  setSlotRepoBindings: (slot: NativeSlotId, repoPaths: string[]) => void
  setOverlayPaused: (senderId: number, paused: boolean) => void
  refreshIntel: () => Promise<void>
  refreshProjects: () => Promise<void>
  reconnectVpn: () => Promise<void>
  openRepoInDesktop: (repoPath: string) => boolean
  openMinutes: () => Promise<void>
  setTheme: (theme: ThemeId) => void
  setFxTier: (tier: 'auto' | FxTier) => void
  setCompanionStyle: (style: CompanionStyle) => void
  setSound: (enabled: boolean) => void
  reportLowFps: (low: boolean) => void
  clearNoise: () => void
  dismissBoot: () => void
  rerunBoot: () => void
  windowAction: (win: BrowserWindow | null, action: 'minimize' | 'maximize' | 'close' | 'quit') => void
}

export function registerBridgeIpc(ctrl: BridgeIpcController): void {
  ipcMain.handle('bridge:get-state', (e) => ctrl.getState(e.sender))
  ipcMain.handle('bridge:set-deck', (_e, next: unknown) => {
    if (typeof next === 'number' && VALID_DECKS.has(next)) ctrl.setDeck(next as DeckId)
  })
  ipcMain.handle('bridge:set-stage-slot', (_e, d: unknown, slot: unknown) => {
    if (typeof d === 'number' && VALID_DECKS.has(d) && typeof slot === 'string' && VALID_ALL_SLOTS.has(slot)) {
      ctrl.setStageSlot(d as DeckId, slot as SlotId)
    }
  })
  ipcMain.handle('bridge:set-stage-view-mode', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_STAGE_MODES.has(next)) ctrl.setStageViewMode(next as StageLayoutPref)
  })
  ipcMain.handle('bridge:set-focus-tool', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_FOCUS_TOOLS.has(slot)) ctrl.setFocusTool(slot as FocusToolSlotId)
  })
  ipcMain.handle('bridge:set-util-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_UTIL_SLOTS.has(slot)) ctrl.setUtilSlot(slot as UtilSlotId)
  })
  ipcMain.handle('bridge:set-util-view-mode', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_UTIL_MODES.has(next)) ctrl.setUtilViewMode(next as UtilLayoutPref)
  })
  ipcMain.handle('bridge:set-sidebar-collapsed', (_e, collapsed: unknown) => {
    if (typeof collapsed === 'boolean') ctrl.setSidebarCollapsed(collapsed)
  })
  ipcMain.handle('bridge:set-observatory-mode', (_e, open: unknown) => {
    if (typeof open === 'boolean') return ctrl.setObservatoryMode(open)
    return undefined
  })
  ipcMain.handle('bridge:activate-single-tool', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_NATIVE_SLOTS.has(slot)) {
      return ctrl.activateSingleTool(slot as NativeSlotId)
    }
    return { ok: false, error: '非法格位参数' }
  })
  ipcMain.handle('bridge:popout-portal', (_e, slot: unknown) => {
    if (slot === null || (typeof slot === 'string' && VALID_NATIVE_SLOTS.has(slot))) {
      return ctrl.popoutPortal(slot as NativeSlotId | null)
    }
    return undefined
  })
  ipcMain.handle('bridge:move-return-pill', (_e, dx: unknown, dy: unknown, persist?: unknown) => {
    if (typeof dx === 'number' && Number.isFinite(dx) && typeof dy === 'number' && Number.isFinite(dy)) {
      ctrl.moveReturnPill(Math.round(dx), Math.round(dy), Boolean(persist))
    }
  })
  ipcMain.handle('bridge:dismiss-return-pill', () => ctrl.dismissReturnPill())
  ipcMain.handle('bridge:assemble-bridge', (_e, opts?: { launchMissing?: boolean }) =>
    ctrl.assembleBridge(
      opts && typeof opts === 'object' && typeof opts.launchMissing === 'boolean'
        ? { launchMissing: opts.launchMissing }
        : undefined
    )
  )
  ipcMain.handle('bridge:set-preset', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_PRESETS.has(next)) ctrl.setPreset(next as PresetId)
  })
  ipcMain.handle('bridge:set-mode-override', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_MODES.has(next)) ctrl.setModeOverride(next as 'auto' | LayoutMode)
  })
  ipcMain.handle('bridge:toggle-focus', (_e, slot: unknown) => {
    if (slot === null || (typeof slot === 'string' && VALID_ALL_SLOTS.has(slot))) {
      ctrl.toggleFocus(slot as SlotId | null)
    }
  })
  ipcMain.handle('bridge:restore-to-bridge', () => ctrl.restoreToBridge())
  ipcMain.handle('bridge:swap-mini-slot', (_e, slot: unknown) => {
    if (slot === null || (typeof slot === 'string' && VALID_ALL_SLOTS.has(slot))) {
      ctrl.swapMiniSlot(slot as SlotId | null)
    }
  })
  ipcMain.handle('bridge:redock-all', () => ctrl.redockAll())
  ipcMain.handle('bridge:snap-slot-back', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_NATIVE_SLOTS.has(slot)) return ctrl.snapSlotBack(slot as NativeSlotId)
    return undefined
  })
  ipcMain.handle('bridge:focus-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_NATIVE_SLOTS.has(slot)) ctrl.focusSlot(slot as NativeSlotId)
  })
  ipcMain.handle('bridge:detach-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_NATIVE_SLOTS.has(slot)) ctrl.detachSlot(slot as NativeSlotId)
  })
  ipcMain.handle('bridge:launch-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_NATIVE_SLOTS.has(slot)) return ctrl.launchSlot(slot as NativeSlotId)
    return { ok: false, error: '非法格位参数' }
  })
  ipcMain.handle('bridge:dispatch-text', (_e, req) => {
    if (!req || typeof req !== 'object' || !VALID_NATIVE_SLOTS.has(String(req.to))) {
      return { ok: false, detail: '非法目标引擎参数' }
    }
    return ctrl.dispatchText(req)
  })
  ipcMain.handle('bridge:post-board-note', (_e, text: unknown, to?: unknown, ensembleId?: unknown) => {
    if (typeof text === 'string' && text.trim()) {
      ctrl.postBoardNote(
        text,
        typeof to === 'string' ? to : undefined,
        typeof ensembleId === 'string' ? ensembleId : undefined
      )
    }
  })
  ipcMain.handle('bridge:advance-board-status', (_e, id: unknown) => {
    if (typeof id === 'string' && id.trim()) ctrl.advanceBoardStatus(id)
  })
  ipcMain.handle('bridge:update-board-status', (_e, id: unknown, status: unknown) => {
    if (typeof id === 'string' && id.trim() && typeof status === 'string' && VALID_BOARD_STATUS.has(status)) {
      ctrl.updateBoardStatus(id.trim(), status as BoardStatus)
    }
  })
  ipcMain.handle('bridge:delete-board-entry', (_e, id: unknown) => {
    if (typeof id === 'string' && id.trim()) return ctrl.deleteBoardEntry(id.trim())
    return false
  })
  ipcMain.handle('bridge:clear-done-board', () => ctrl.clearDoneBoard())
  ipcMain.handle('bridge:attach-board-artifact', (_e, id: unknown, p: unknown) => {
    if (typeof id === 'string' && typeof p === 'string') ctrl.attachBoardArtifact(id, p)
  })
  ipcMain.handle('bridge:dispatch-auto-triage', () => ctrl.dispatchAutoTriage())
  ipcMain.handle('bridge:trigger-ensemble', (_e, id: unknown) => {
    if (typeof id === 'string' && id.trim()) return ctrl.triggerEnsemble(id)
    return { ok: false, detail: '非法编队 ID' }
  })
  ipcMain.handle('bridge:open-obsidian', (_e, vaultName: unknown) => {
    if (typeof vaultName === 'string' && vaultName.trim()) return ctrl.openObsidianVault(vaultName.trim())
    return undefined
  })
  ipcMain.handle('bridge:open-external', (_e, target: unknown) => {
    if (typeof target === 'string') return ctrl.openExternal(target)
    return undefined
  })
  ipcMain.handle('bridge:reload-web-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_WEB_SLOTS.has(slot)) ctrl.reloadWebSlot(slot as EmbeddedWebSlot)
  })
  ipcMain.handle('bridge:set-x-list-url', (_e, url: unknown) => {
    if (typeof url !== 'string') return
    const clean = url.trim().slice(0, 500)
    if (!clean) {
      ctrl.setXListUrl('')
      return
    }
    try {
      const parsed = new URL(clean)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        ctrl.setXListUrl(parsed.toString())
      }
    } catch {
      // 严禁写入 javascript:/file:/畸形 URL
    }
  })
  ipcMain.handle('bridge:save-radar-settings', (_e, next: unknown) => {
    if (next && typeof next === 'object') return ctrl.saveRadarSettings(next as RadarSettings)
    return undefined
  })
  ipcMain.handle('bridge:move-repo', (_e, idx: unknown, dir: unknown) => {
    if (typeof idx === 'number' && Number.isInteger(idx) && (dir === 'up' || dir === 'down')) {
      return ctrl.moveRepo(idx, dir)
    }
    return undefined
  })
  ipcMain.handle('bridge:add-repo-dialog', () => ctrl.addRepoDialog())
  ipcMain.handle('bridge:remove-repo', (_e, p: unknown) => {
    if (typeof p === 'string' && p.trim()) return ctrl.removeRepo(p)
    return undefined
  })
  ipcMain.handle('bridge:git-repo-action', (_e, repoPath: unknown, action: unknown, message?: unknown) => {
    if (typeof repoPath !== 'string' || !repoPath.trim() || typeof action !== 'string' || !VALID_GIT_ACTIONS.has(action)) {
      return { ok: false, action: 'fetch' as GitRepoActionKind, repoPath: '', detail: '非法 Git 操作参数' }
    }
    return ctrl.gitRepoAction(repoPath.trim(), action as GitRepoActionKind, typeof message === 'string' ? message : undefined)
  })
  ipcMain.handle('bridge:set-slot-repo-bindings', (_e, slot: unknown, repoPaths: unknown) => {
    if (typeof slot === 'string' && VALID_NATIVE_SLOTS.has(slot) && Array.isArray(repoPaths)) {
      const clean = repoPaths.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).slice(0, 12)
      ctrl.setSlotRepoBindings(slot as NativeSlotId, clean)
    }
  })
  ipcMain.handle('bridge:set-overlay-paused', (e, paused: unknown) => ctrl.setOverlayPaused(e.sender.id, Boolean(paused)))
  ipcMain.handle('bridge:refresh-intel', () => ctrl.refreshIntel())
  ipcMain.handle('bridge:refresh-projects', () => ctrl.refreshProjects())
  ipcMain.handle('bridge:reconnect-vpn', () => ctrl.reconnectVpn())
  ipcMain.handle('bridge:refresh-git', () => ctrl.refreshProjects())
  ipcMain.handle('bridge:open-repo-desktop', (_e, p: unknown) =>
    typeof p === 'string' ? ctrl.openRepoInDesktop(p) : false
  )
  ipcMain.handle('bridge:open-minutes', () => ctrl.openMinutes())
  ipcMain.handle('bridge:set-theme', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_THEMES.has(next)) ctrl.setTheme(next as ThemeId)
  })
  ipcMain.handle('bridge:set-fx-tier', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_FX_TIERS.has(next)) ctrl.setFxTier(next as 'auto' | FxTier)
  })
  ipcMain.handle('bridge:set-companion-style', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_COMPANIONS.has(next)) ctrl.setCompanionStyle(next as CompanionStyle)
  })
  ipcMain.handle('bridge:set-sound', (_e, enabled: unknown) => {
    if (typeof enabled === 'boolean') ctrl.setSound(enabled)
  })
  ipcMain.handle('bridge:report-low-fps', (_e, low: unknown) => ctrl.reportLowFps(Boolean(low)))
  ipcMain.handle('bridge:clear-noise', () => ctrl.clearNoise())
  ipcMain.handle('bridge:dismiss-boot', () => ctrl.dismissBoot())
  ipcMain.handle('bridge:rerun-boot', () => ctrl.rerunBoot())
  ipcMain.handle('bridge:window-action', (e, action: unknown) => {
    if (typeof action === 'string' && VALID_WIN_ACTIONS.has(action)) {
      ctrl.windowAction(BrowserWindow.fromWebContents(e.sender), action as 'minimize' | 'maximize' | 'close' | 'quit')
    }
  })
}
