import { contextBridge, ipcRenderer } from 'electron'
import type {
  DeckId,
  FxEvent,
  FxTier,
  LayoutMode,
  NativeSlotId,
  PresetId,
  RadarSettings,
  ShellState,
  SlotId,
  StageLayoutPref,
  ThemeId
} from '../shared/types'
import type { EmbeddedWebSlot } from '../main/webviews'

export interface BridgeApi {
  getState: () => Promise<ShellState>
  onState: (cb: (state: ShellState) => void) => () => void
  onFx: (cb: (fx: FxEvent) => void) => () => void
  setDeck: (deck: DeckId) => Promise<void>
  setStageSlot: (deck: DeckId, slot: SlotId) => Promise<void>
  setStageViewMode: (mode: StageLayoutPref) => Promise<void>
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
    kind?: 'dispatch' | 'continue' | 'intel' | 'system'
  }) => Promise<{ ok: boolean; detail?: string }>
  postBoardNote: (text: string, to?: string) => Promise<void>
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
  setSound: (enabled: boolean) => Promise<void>
  reportLowFps: (low: boolean) => Promise<void>
  dismissBoot: () => Promise<void>
  rerunBoot: () => Promise<void>
  windowAction: (action: 'minimize' | 'maximize' | 'close') => Promise<void>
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
  setDeck: (deck) => ipcRenderer.invoke('bridge:set-deck', deck),
  setStageSlot: (deck, slot) => ipcRenderer.invoke('bridge:set-stage-slot', deck, slot),
  setStageViewMode: (mode) => ipcRenderer.invoke('bridge:set-stage-view-mode', mode),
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
  postBoardNote: (text, to) => ipcRenderer.invoke('bridge:post-board-note', text, to),
  openObsidianVault: (vaultName) => ipcRenderer.invoke('bridge:open-obsidian', vaultName),
  openPathExternal: (target) => ipcRenderer.invoke('bridge:open-external', target),
  reloadWebSlot: (slot) => ipcRenderer.invoke('bridge:reload-web-slot', slot),
  setXListUrl: (url) => ipcRenderer.invoke('bridge:set-x-list-url', url),
  saveRadarSettings: (next) => ipcRenderer.invoke('bridge:save-radar-settings', next),
  moveRepo: (index, dir) => ipcRenderer.invoke('bridge:move-repo', index, dir),
  addRepoDialog: () => ipcRenderer.invoke('bridge:add-repo-dialog'),
  removeRepo: (repoPath) => ipcRenderer.invoke('bridge:remove-repo', repoPath),
  setOverlayPaused: (paused) => ipcRenderer.invoke('bridge:set-overlay-paused', paused),
  refreshIntel: () => ipcRenderer.invoke('bridge:refresh-intel'),
  refreshProjects: () => ipcRenderer.invoke('bridge:refresh-projects'),
  reconnectVpn: () => ipcRenderer.invoke('bridge:reconnect-vpn'),
  refreshGit: () => ipcRenderer.invoke('bridge:refresh-git'),
  openRepoInDesktop: (repoPath) => ipcRenderer.invoke('bridge:open-repo-desktop', repoPath),
  openMinutes: () => ipcRenderer.invoke('bridge:open-minutes'),
  setTheme: (theme) => ipcRenderer.invoke('bridge:set-theme', theme),
  setFxTier: (tier) => ipcRenderer.invoke('bridge:set-fx-tier', tier),
  setSound: (enabled) => ipcRenderer.invoke('bridge:set-sound', enabled),
  reportLowFps: (low) => ipcRenderer.invoke('bridge:report-low-fps', low),
  dismissBoot: () => ipcRenderer.invoke('bridge:dismiss-boot'),
  rerunBoot: () => ipcRenderer.invoke('bridge:rerun-boot'),
  windowAction: (action) => ipcRenderer.invoke('bridge:window-action', action)
}

contextBridge.exposeInMainWorld('starbridge', api)
