// IPC 强类型路由层（从 index.ts 解耦全部渲染层调用入口）
import { BrowserWindow, ipcMain } from 'electron'
import type {
  BoardEntry,
  CompanionStyle,
  DeckId,
  FxTier,
  LayoutMode,
  NativeSlotId,
  PresetId,
  RadarSettings,
  ShellState,
  SlotId,
  StageLayoutPref,
  ThemeId,
  UtilSlotId
} from '../shared/types'
import type { EmbeddedWebSlot } from './webviews'

export interface BridgeIpcController {
  getState: (sender: Electron.WebContents) => ShellState | null
  setDeck: (deck: DeckId) => void
  setStageSlot: (deck: DeckId, slot: SlotId) => void
  setStageViewMode: (mode: StageLayoutPref) => void
  setUtilSlot: (slot: UtilSlotId) => void
  setUtilViewMode: (mode: StageLayoutPref) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  popoutPortal: (slot: NativeSlotId | null) => void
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
  attachBoardArtifact: (id: string, artifactPath: string) => void
  triggerEnsemble: (ensembleId: string) => Promise<{ ok: boolean; detail?: string }>
  openObsidianVault: (vaultName: string) => Promise<void>
  openExternal: (target: string) => Promise<void>
  reloadWebSlot: (slot: EmbeddedWebSlot) => void
  setXListUrl: (url: string) => void
  saveRadarSettings: (next: RadarSettings) => Promise<void>
  moveRepo: (index: number, dir: 'up' | 'down') => Promise<void>
  addRepoDialog: () => Promise<{ added: boolean; name?: string }>
  removeRepo: (repoPath: string) => Promise<void>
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
  ipcMain.handle('bridge:set-deck', (_e, next: DeckId) => ctrl.setDeck(next))
  ipcMain.handle('bridge:set-stage-slot', (_e, d: DeckId, slot: SlotId) => ctrl.setStageSlot(d, slot))
  ipcMain.handle('bridge:set-stage-view-mode', (_e, next: StageLayoutPref) => ctrl.setStageViewMode(next))
  ipcMain.handle('bridge:set-util-slot', (_e, slot: UtilSlotId) => ctrl.setUtilSlot(slot))
  ipcMain.handle('bridge:set-util-view-mode', (_e, next: StageLayoutPref) => ctrl.setUtilViewMode(next))
  ipcMain.handle('bridge:set-sidebar-collapsed', (_e, collapsed: boolean) => ctrl.setSidebarCollapsed(collapsed))
  ipcMain.handle('bridge:popout-portal', (_e, slot: NativeSlotId | null) => ctrl.popoutPortal(slot))
  ipcMain.handle('bridge:assemble-bridge', (_e, opts?: { launchMissing?: boolean }) => ctrl.assembleBridge(opts))
  ipcMain.handle('bridge:set-preset', (_e, next: PresetId) => ctrl.setPreset(next))
  ipcMain.handle('bridge:set-mode-override', (_e, next: 'auto' | LayoutMode) => ctrl.setModeOverride(next))
  ipcMain.handle('bridge:toggle-focus', (_e, slot: SlotId | null) => ctrl.toggleFocus(slot))
  ipcMain.handle('bridge:restore-to-bridge', () => ctrl.restoreToBridge())
  ipcMain.handle('bridge:swap-mini-slot', (_e, slot: SlotId | null) => ctrl.swapMiniSlot(slot))
  ipcMain.handle('bridge:redock-all', () => ctrl.redockAll())
  ipcMain.handle('bridge:snap-slot-back', (_e, slot: NativeSlotId) => ctrl.snapSlotBack(slot))
  ipcMain.handle('bridge:focus-slot', (_e, slot: NativeSlotId) => ctrl.focusSlot(slot))
  ipcMain.handle('bridge:detach-slot', (_e, slot: NativeSlotId) => ctrl.detachSlot(slot))
  ipcMain.handle('bridge:launch-slot', (_e, slot: NativeSlotId) => ctrl.launchSlot(slot))
  ipcMain.handle('bridge:dispatch-text', (_e, req) => ctrl.dispatchText(req))
  ipcMain.handle('bridge:post-board-note', (_e, text: string, to?: string, ensembleId?: string) =>
    ctrl.postBoardNote(text, to, ensembleId)
  )
  ipcMain.handle('bridge:advance-board-status', (_e, id: string) => ctrl.advanceBoardStatus(id))
  ipcMain.handle('bridge:attach-board-artifact', (_e, id: string, p: string) =>
    ctrl.attachBoardArtifact(id, p)
  )
  ipcMain.handle('bridge:trigger-ensemble', (_e, id: string) => ctrl.triggerEnsemble(id))
  ipcMain.handle('bridge:open-obsidian', (_e, vaultName: string) => ctrl.openObsidianVault(vaultName))
  ipcMain.handle('bridge:open-external', (_e, target: string) => ctrl.openExternal(target))
  ipcMain.handle('bridge:reload-web-slot', (_e, slot: EmbeddedWebSlot) => ctrl.reloadWebSlot(slot))
  ipcMain.handle('bridge:set-x-list-url', (_e, url: string) => ctrl.setXListUrl(url))
  ipcMain.handle('bridge:save-radar-settings', (_e, next: RadarSettings) => ctrl.saveRadarSettings(next))
  ipcMain.handle('bridge:move-repo', (_e, idx: number, dir: 'up' | 'down') => ctrl.moveRepo(idx, dir))
  ipcMain.handle('bridge:add-repo-dialog', () => ctrl.addRepoDialog())
  ipcMain.handle('bridge:remove-repo', (_e, p: string) => ctrl.removeRepo(p))
  ipcMain.handle('bridge:set-overlay-paused', (e, paused: boolean) => ctrl.setOverlayPaused(e.sender.id, paused))
  ipcMain.handle('bridge:refresh-intel', () => ctrl.refreshIntel())
  ipcMain.handle('bridge:refresh-projects', () => ctrl.refreshProjects())
  ipcMain.handle('bridge:reconnect-vpn', () => ctrl.reconnectVpn())
  ipcMain.handle('bridge:refresh-git', () => ctrl.refreshProjects())
  ipcMain.handle('bridge:open-repo-desktop', (_e, p: string) => ctrl.openRepoInDesktop(p))
  ipcMain.handle('bridge:open-minutes', () => ctrl.openMinutes())
  ipcMain.handle('bridge:set-theme', (_e, next: ThemeId) => ctrl.setTheme(next))
  ipcMain.handle('bridge:set-fx-tier', (_e, next: 'auto' | FxTier) => ctrl.setFxTier(next))
  ipcMain.handle('bridge:set-companion-style', (_e, next: CompanionStyle) => ctrl.setCompanionStyle(next))
  ipcMain.handle('bridge:set-sound', (_e, enabled: boolean) => ctrl.setSound(enabled))
  ipcMain.handle('bridge:report-low-fps', (_e, low: boolean) => ctrl.reportLowFps(low))
  ipcMain.handle('bridge:clear-noise', () => ctrl.clearNoise())
  ipcMain.handle('bridge:dismiss-boot', () => ctrl.dismissBoot())
  ipcMain.handle('bridge:rerun-boot', () => ctrl.rerunBoot())
  ipcMain.handle('bridge:window-action', (e, action: 'minimize' | 'maximize' | 'close' | 'quit') =>
    ctrl.windowAction(BrowserWindow.fromWebContents(e.sender), action)
  )
}
