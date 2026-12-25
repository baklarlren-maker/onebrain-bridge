import { contextBridge, ipcRenderer } from 'electron'
import type {
  BoardEntry,
  CompanionStyle,
  DeckId,
  FocusToolSlotId,
  FxEvent,
  FxTier,
  LayoutMode,
  NativeSlotId,
  PresetId,
  RadarSettings,
  ShellState,
  SlotId,
  StageLayoutPref,
  ThemeId,
  UtilLayoutPref,
  UtilSlotId
} from '../shared/types'
import type { EmbeddedWebSlot } from '../main/webviews'

export interface BridgeApi {
  getState: () => Promise<ShellState>
  onState: (cb: (state: ShellState) => void) => () => void
  onFx: (cb: (fx: FxEvent) => void) => () => void
  onCloseOverlays: (cb: () => void) => () => void
  setDeck: (deck: DeckId) => Promise<void>
  setStageSlot: (deck: DeckId, slot: SlotId) => Promise<void>
  setStageViewMode: (mode: StageLayoutPref) => Promise<void>
  setFocusTool: (slot: FocusToolSlotId) => Promise<void>
  setUtilSlot: (slot: UtilSlotId) => Promise<void>
  setUtilViewMode: (mode: UtilLayoutPref) => Promise<void>
  setSidebarCollapsed: (collapsed: boolean) => Promise<void>
  popoutPortal: (slot: NativeSlotId | null) => Promise<void>
  moveReturnPill: (dx: number, dy: number, persist?: boolean) => Promise<void>
  dismissReturnPill: () => Promise<void>
  assembleBridge: (opts?: { launchMissing?: boolean }) => Promise<{
    ok: boolean
    summonedCount: number
    names: string[]
    missingCount: number
  }>
  setPreset: (preset: PresetId) => Promise<void>
  setModeOverride: (mode: 'auto' | LayoutMode) => Promise<void>
  toggleFocus: (slot: SlotId | null) => Promise<void>
  restoreToBridge: () => Promise<void>
  swapMiniSlot: (slot: SlotId | null) => Promise<void>
  redockAll: () => Promise<void>
  snapSlotBack: (slot: NativeSlotId) => Promise<void>
  focusSlot: (slot: NativeSlotId) => Promise<void>
  detachSlot: (slot: NativeSlotId) => Promise<void>
  launchSlot: (slot: NativeSlotId) => Promise<{ ok: boolean; error?: string }>
  dispatchText: (req: {
    to: NativeSlotId
    text: string
    from?: string
    ensembleId?: string
    kind?: BoardEntry['kind']
  }) => Promise<{ ok: boolean; detail?: string }>
  postBoardNote: (text: string, to?: string, ensembleId?: string) => Promise<void>
  advanceBoardStatus: (id: string) => Promise<void>
  attachBoardArtifact: (id: string, artifactPath: string) => Promise<void>
  triggerEnsemble: (ensembleId: string) => Promise<{ ok: boolean; detail?: string }>
  openObsidianVault: (vaultName: string) => Promise<void>
  openPathExternal: (target: string) => Promise<void>
  reloadWebSlot: (slot: EmbeddedWebSlot) => Promise<void>
  setXListUrl: (url: string) => Promise<void>
  saveRadarSettings: (next: RadarSettings) => Promise<void>
  moveRepo: (index: number, dir: 'up' | 'down') => Promise<void>
  addRepoDialog: () => Promise<{ added: boolean; name?: string }>
  removeRepo: (repoPath: string) => Promise<void>
  setOverlayPaused: (paused: boolean) => Promise<void>
  refreshIntel: () => Promise<void>
  refreshProjects: () => Promise<void>
  reconnectVpn: () => Promise<void>
  refreshGit: () => Promise<void>
  openRepoInDesktop: (repoPath: string) => Promise<boolean>
  openMinutes: () => Promise<void>
  setTheme: (theme: ThemeId) => Promise<void>
  setFxTier: (tier: 'auto' | FxTier) => Promise<void>
  setCompanionStyle: (style: CompanionStyle) => Promise<void>
  setSound: (enabled: boolean) => Promise<void>
  reportLowFps: (low: boolean) => Promise<void>
  clearNoise: () => Promise<void>
  dismissBoot: () => Promise<void>
  rerunBoot: () => Promise<void>
  windowAction: (action: 'minimize' | 'maximize' | 'close' | 'quit') => Promise<void>
}

const api: BridgeApi = {
  getState: () => ipcRenderer.invoke('bridge:get-state'),
  onState: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, state: ShellState): void => cb(state)
    ipcRenderer.on('bridge:state', handler)
    return () => ipcRenderer.removeListener('bridge:state', handler)
  },
  onFx: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, fx: FxEvent): void => cb(fx)
    ipcRenderer.on('bridge:fx', handler)
    return () => ipcRenderer.removeListener('bridge:fx', handler)
  },
  onCloseOverlays: (cb) => {
    const handler = (): void => cb()
    ipcRenderer.on('bridge:close-overlays', handler)
    return () => ipcRenderer.removeListener('bridge:close-overlays', handler)
  },
  setDeck: (deck) => ipcRenderer.invoke('bridge:set-deck', deck),
  setStageSlot: (deck, slot) => ipcRenderer.invoke('bridge:set-stage-slot', deck, slot),
  setStageViewMode: (mode) => ipcRenderer.invoke('bridge:set-stage-view-mode', mode),
  setFocusTool: (slot) => ipcRenderer.invoke('bridge:set-focus-tool', slot),
  setUtilSlot: (slot) => ipcRenderer.invoke('bridge:set-util-slot', slot),
  setUtilViewMode: (mode) => ipcRenderer.invoke('bridge:set-util-view-mode', mode),
  setSidebarCollapsed: (collapsed) => ipcRenderer.invoke('bridge:set-sidebar-collapsed', collapsed),
  popoutPortal: (slot) => ipcRenderer.invoke('bridge:popout-portal', slot),
  moveReturnPill: (dx, dy, persist) => ipcRenderer.invoke('bridge:move-return-pill', dx, dy, persist),
  dismissReturnPill: () => ipcRenderer.invoke('bridge:dismiss-return-pill'),
  assembleBridge: (opts) => ipcRenderer.invoke('bridge:assemble-bridge', opts),
  setPreset: (preset) => ipcRenderer.invoke('bridge:set-preset', preset),
  setModeOverride: (mode) => ipcRenderer.invoke('bridge:set-mode-override', mode),
  toggleFocus: (slot) => ipcRenderer.invoke('bridge:toggle-focus', slot),
  restoreToBridge: () => ipcRenderer.invoke('bridge:restore-to-bridge'),
  swapMiniSlot: (slot) => ipcRenderer.invoke('bridge:swap-mini-slot', slot),
  redockAll: () => ipcRenderer.invoke('bridge:redock-all'),
  snapSlotBack: (slot) => ipcRenderer.invoke('bridge:snap-slot-back', slot),
  focusSlot: (slot) => ipcRenderer.invoke('bridge:focus-slot', slot),
  detachSlot: (slot) => ipcRenderer.invoke('bridge:detach-slot', slot),
  launchSlot: (slot) => ipcRenderer.invoke('bridge:launch-slot', slot),
  dispatchText: (req) => ipcRenderer.invoke('bridge:dispatch-text', req),
  postBoardNote: (text, to, ensembleId) => ipcRenderer.invoke('bridge:post-board-note', text, to, ensembleId),
  advanceBoardStatus: (id) => ipcRenderer.invoke('bridge:advance-board-status', id),
  attachBoardArtifact: (id, p) => ipcRenderer.invoke('bridge:attach-board-artifact', id, p),
  triggerEnsemble: (id) => ipcRenderer.invoke('bridge:trigger-ensemble', id),
  openObsidianVault: (vaultName) => ipcRenderer.invoke('bridge:open-obsidian', vaultName),
  openPathExternal: (target) => ipcRenderer.invoke('bridge:open-external', target),
  reloadWebSlot: (slot) => ipcRenderer.invoke('bridge:reload-web-slot', slot),
  setXListUrl: (url) => ipcRenderer.invoke('bridge:set-x-list-url', url),
  saveRadarSettings: (next) => ipcRenderer.invoke('bridge:save-radar-settings', next),
  moveRepo: (idx, dir) => ipcRenderer.invoke('bridge:move-repo', idx, dir),
  addRepoDialog: () => ipcRenderer.invoke('bridge:add-repo-dialog'),
  removeRepo: (p) => ipcRenderer.invoke('bridge:remove-repo', p),
  setOverlayPaused: (paused) => ipcRenderer.invoke('bridge:set-overlay-paused', paused),
  refreshIntel: () => ipcRenderer.invoke('bridge:refresh-intel'),
  refreshProjects: () => ipcRenderer.invoke('bridge:refresh-projects'),
  reconnectVpn: () => ipcRenderer.invoke('bridge:reconnect-vpn'),
  refreshGit: () => ipcRenderer.invoke('bridge:refresh-git'),
  openRepoInDesktop: (repoPath) => ipcRenderer.invoke('bridge:open-repo-desktop', repoPath),
  openMinutes: () => ipcRenderer.invoke('bridge:open-minutes'),
  setTheme: (theme) => ipcRenderer.invoke('bridge:set-theme', theme),
  setFxTier: (tier) => ipcRenderer.invoke('bridge:set-fx-tier', tier),
  setCompanionStyle: (style) => ipcRenderer.invoke('bridge:set-companion-style', style),
  setSound: (enabled) => ipcRenderer.invoke('bridge:set-sound', enabled),
  reportLowFps: (low) => ipcRenderer.invoke('bridge:report-low-fps', low),
  clearNoise: () => ipcRenderer.invoke('bridge:clear-noise'),
  dismissBoot: () => ipcRenderer.invoke('bridge:dismiss-boot'),
  rerunBoot: () => ipcRenderer.invoke('bridge:rerun-boot'),
  windowAction: (action) => ipcRenderer.invoke('bridge:window-action', action)
}

contextBridge.exposeInMainWorld('starbridge', api)
