import { create } from 'zustand'
import type { IngestDraftPayload, IntelItem, NativeSlotId, ShellState } from '@shared/types'
import type { CosmicHudSnapshot } from '../components/cosmic/cosmicEngine'
import type { MechHudSnapshot } from '../components/cosmic/mechWorldEngine'
import type { MarsHudSnapshot } from '../components/cosmic/marsColonyEngine'

const SLICE_KEYS = [
  'layout',
  'dock',
  'magnet',
  'vpn',
  'repos',
  'projects',
  'intel',
  'board',
  'ensembles',
  'noise',
  'boot',
  'webUrls',
  'webNavState',
  'appsHealth',
  'radarSettings',
  'obsidianVaults',
  'slotSnapshots',
  'slotRepoBindings'
] as const

const prevJsonCache = new WeakMap<ShellState, Map<string, string>>()

/**
 * 切片保稳合并：缓存每个顶层切片上次序列化指纹（避免同一旧对象重复 stringify），
 * 对未变化切片保持原引用，配合 App.tsx 原子选择器防止 150ms 轮询触发全树重渲染。
 */
function reuseUnchangedSlices(prev: ShellState | null, next: ShellState): ShellState {
  if (!prev) return next
  let prevMap = prevJsonCache.get(prev)
  if (!prevMap) {
    prevMap = new Map()
    prevJsonCache.set(prev, prevMap)
  }
  const nextMap = new Map<string, string>()
  const merged = { ...next } as Record<string, unknown>

  for (const key of SLICE_KEYS) {
    const prevVal = prev[key]
    const nextVal = next[key]
    let prevStr = prevMap.get(key)
    if (prevStr === undefined) {
      try {
        prevStr = JSON.stringify(prevVal)
      } catch {
        prevStr = ''
      }
      prevMap.set(key, prevStr)
    }
    let nextStr = ''
    try {
      nextStr = JSON.stringify(nextVal)
    } catch {
      nextStr = ''
    }
    if (prevStr && prevStr === nextStr) {
      merged[key] = prevVal
      nextMap.set(key, prevStr)
    } else {
      nextMap.set(key, nextStr)
    }
  }
  const result = merged as unknown as ShellState
  prevJsonCache.set(result, nextMap)
  return result
}

interface BridgeUiStore {
  state: ShellState | null
  toast: string | null
  gitOpen: boolean
  gitModalRepoPath: string | null
  activeTaskEntryId: string | null
  topoExpanded: boolean
  settingsOpen: boolean
  noiseOpen: boolean
  sidebarDrawerOpen: boolean
  demoOpen: boolean
  vaultPickerIntel: IntelItem | null
  ingestAdvisorDraft: IngestDraftPayload | null
  dispatchPickerIntel: IntelItem | null
  repoBindingSlot: NativeSlotId | null
  pureStargaze: boolean
  beaconCollapsed: boolean
  cosmicHud: CosmicHudSnapshot | null
  mechHud: MechHudSnapshot | null
  marsHud: MarsHudSnapshot | null
  projTab: 'projects' | 'board'
  guideTab: 'topo' | 'guide'
  selectedEnsembleNode: string | null
  coolingMap: Record<string, boolean>

  setShellState: (next: ShellState) => void
  flashToast: (msg: string) => void
  setGitOpen: (v: boolean) => void
  setGitModalRepoPath: (repoPath: string | null) => void
  setActiveTaskEntryId: (id: string | null) => void
  setTopoExpanded: (v: boolean) => void
  setSettingsOpen: (v: boolean) => void
  setNoiseOpen: (v: boolean) => void
  setSidebarDrawerOpen: (v: boolean) => void
  setDemoOpen: (v: boolean) => void
  setVaultPickerIntel: (item: IntelItem | null) => void
  openIngestAdvisor: (draft: IngestDraftPayload | null) => void
  setDispatchPickerIntel: (item: IntelItem | null) => void
  setRepoBindingSlot: (slot: NativeSlotId | null) => void
  setPureStargaze: (v: boolean) => void
  setBeaconCollapsed: (v: boolean) => void
  setCosmicHud: (snap: CosmicHudSnapshot) => void
  setMechHud: (snap: MechHudSnapshot) => void
  setMarsHud: (snap: MarsHudSnapshot) => void
  closeAllOverlays: () => void
  setProjTab: (tab: 'projects' | 'board') => void
  setGuideTab: (tab: 'topo' | 'guide') => void
  setSelectedEnsembleNode: (id: string | null) => void
  triggerCooling: (id: string, ms?: number) => void
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
const coolTimers = new Map<string, ReturnType<typeof setTimeout>>()

export const useBridgeStore = create<BridgeUiStore>((set) => ({
  state: null,
  toast: null,
  gitOpen: false,
  gitModalRepoPath: null,
  activeTaskEntryId: null,
  topoExpanded: false,
  settingsOpen: false,
  noiseOpen: false,
  sidebarDrawerOpen: false,
  demoOpen: false,
  vaultPickerIntel: null,
  ingestAdvisorDraft: null,
  dispatchPickerIntel: null,
  repoBindingSlot: null,
  pureStargaze: false,
  beaconCollapsed: false,
  cosmicHud: null,
  mechHud: null,
  marsHud: null,
  projTab: 'projects',
  guideTab: 'topo',
  selectedEnsembleNode: null,
  coolingMap: {},

  setShellState: (next) =>
    set((cur) => ({
      state: reuseUnchangedSlices(cur.state, next)
    })),

  flashToast: (msg) => {
    if (toastTimer) clearTimeout(toastTimer)
    set({ toast: msg })
    toastTimer = setTimeout(() => {
      toastTimer = null
      set((cur) => (cur.toast === msg ? { toast: null } : cur))
    }, 3200)
  },

  setGitOpen: (v) => set({ gitOpen: v }),
  setGitModalRepoPath: (repoPath) => set({ gitModalRepoPath: repoPath }),
  setActiveTaskEntryId: (id) => set({ activeTaskEntryId: id }),
  setTopoExpanded: (v) => set({ topoExpanded: v }),
  setSettingsOpen: (v) => set({ settingsOpen: v }),
  setNoiseOpen: (v) => set({ noiseOpen: v }),
  setSidebarDrawerOpen: (v) => set({ sidebarDrawerOpen: v }),
  setDemoOpen: (v) => set({ demoOpen: v }),
  setVaultPickerIntel: (item) =>
    set({
      vaultPickerIntel: null,
      ingestAdvisorDraft: item
        ? {
            title: item.title,
            url: item.url,
            source: item.source,
            markdownBody: item.summary || item.meta || item.title,
            summary: item.summary,
            categoryHint: item.source
          }
        : null
    }),
  openIngestAdvisor: (draft) => set({ ingestAdvisorDraft: draft, vaultPickerIntel: null }),
  setDispatchPickerIntel: (item) => set({ dispatchPickerIntel: item }),
  setRepoBindingSlot: (slot) => set({ repoBindingSlot: slot }),
  setPureStargaze: (v) => set({ pureStargaze: v }),
  setBeaconCollapsed: (v) => set({ beaconCollapsed: v }),
  setCosmicHud: (snap) => set({ cosmicHud: snap }),
  setMechHud: (snap) => set({ mechHud: snap }),
  setMarsHud: (snap) => set({ marsHud: snap }),
  closeAllOverlays: () =>
    set({
      gitOpen: false,
      gitModalRepoPath: null,
      activeTaskEntryId: null,
      topoExpanded: false,
      settingsOpen: false,
      noiseOpen: false,
      sidebarDrawerOpen: false,
      demoOpen: false,
      vaultPickerIntel: null,
      ingestAdvisorDraft: null,
      dispatchPickerIntel: null,
      repoBindingSlot: null
    }),
  setProjTab: (tab) => set({ projTab: tab }),
  setGuideTab: (tab) => set({ guideTab: tab }),
  setSelectedEnsembleNode: (id) =>
    set((cur) => ({
      selectedEnsembleNode: cur.selectedEnsembleNode === id ? null : id,
      ...(id ? { projTab: 'board' as const } : {})
    })),

  triggerCooling: (id, ms = 1800) => {
    const old = coolTimers.get(id)
    if (old) clearTimeout(old)
    set((cur) => ({ coolingMap: { ...cur.coolingMap, [id]: true } }))
    const t = setTimeout(() => {
      coolTimers.delete(id)
      set((cur) => {
        if (!cur.coolingMap[id]) return cur
        const copy = { ...cur.coolingMap }
        delete copy[id]
        return { coolingMap: copy }
      })
    }, ms)
    coolTimers.set(id, t)
  }
}))
