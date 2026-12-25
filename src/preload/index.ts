import { contextBridge, ipcRenderer } from 'electron'
import type { DeckId, LayoutMode, NativeSlotId, PresetId, ShellState, SlotId } from '../shared/types'

export interface BridgeApi {
  getState: () => Promise<ShellState>
  onState: (cb: (state: ShellState) => void) => () => void
  setDeck: (deck: DeckId) => Promise<void>
  setPreset: (preset: PresetId) => Promise<void>
  setModeOverride: (mode: 'auto' | LayoutMode) => Promise<void>
  toggleFocus: (slot: SlotId | null) => Promise<void>
  redockAll: () => Promise<void>
  focusSlot: (slot: NativeSlotId) => Promise<void>
  detachSlot: (slot: NativeSlotId) => Promise<void>
  launchSlot: (slot: NativeSlotId) => Promise<{ ok: boolean; error?: string }>
  reconnectVpn: () => Promise<void>
  refreshGit: () => Promise<void>
  openRepoInDesktop: (repoPath: string) => Promise<boolean>
  openMinutes: () => Promise<void>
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
  setDeck: (deck) => ipcRenderer.invoke('bridge:set-deck', deck),
  setPreset: (preset) => ipcRenderer.invoke('bridge:set-preset', preset),
  setModeOverride: (mode) => ipcRenderer.invoke('bridge:set-mode-override', mode),
  toggleFocus: (slot) => ipcRenderer.invoke('bridge:toggle-focus', slot),
  redockAll: () => ipcRenderer.invoke('bridge:redock-all'),
  focusSlot: (slot) => ipcRenderer.invoke('bridge:focus-slot', slot),
  detachSlot: (slot) => ipcRenderer.invoke('bridge:detach-slot', slot),
  launchSlot: (slot) => ipcRenderer.invoke('bridge:launch-slot', slot),
  reconnectVpn: () => ipcRenderer.invoke('bridge:reconnect-vpn'),
  refreshGit: () => ipcRenderer.invoke('bridge:refresh-git'),
  openRepoInDesktop: (repoPath) => ipcRenderer.invoke('bridge:open-repo-desktop', repoPath),
  openMinutes: () => ipcRenderer.invoke('bridge:open-minutes'),
  dismissBoot: () => ipcRenderer.invoke('bridge:dismiss-boot'),
  rerunBoot: () => ipcRenderer.invoke('bridge:rerun-boot'),
  windowAction: (action) => ipcRenderer.invoke('bridge:window-action', action)
}

contextBridge.exposeInMainWorld('starbridge', api)
