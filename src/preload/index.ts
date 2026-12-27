import { contextBridge, ipcRenderer } from 'electron'
import type {
  BatchGitPlanItem,
  BatchGuidedGitResult,
  BoardEntry,
  BoardStatus,
  CognitiveArticle,
  CompanionStyle,
  DeckId,
  DoclingIngestResult,
  DoclingPreviewResult,
  FocusToolSlotId,
  FxEvent,
  FxTier,
  GitRepoActionKind,
  GitRepoActionResult,
  GuidedGitExecResult,
  GuidedIngestExecResult,
  IngestDraftPayload,
  LayoutMode,
  LiveBilingualSegment,
  LocalAiEngineHealth,
  NativeSlotId,
  ObservatoryWorld,
  PlainGitDiagnosis,
  PlainIngestDiagnosis,
  PresetId,
  RadarSettings,
  Row1SlotId,
  Row3SlotId,
  RowLayoutPref,
  ShellState,
  ShortcutAuditInfo,
  SlotId,
  SmartCommitSuggestion,
  StageLayoutPref,
  ThemeId,
  TintShieldLevel,
  UtilLayoutPref,
  UtilSlotId,
  WhisperTranscribeResult,
  WorldProgressSave
} from '../shared/types'
import type { EmbeddedWebSlot, WebNavAction } from '../main/webviews'

export interface BridgeApi {
  getState: () => Promise<ShellState>
  onState: (cb: (state: ShellState) => void) => () => void
  onFx: (cb: (fx: FxEvent) => void) => () => void
  onCloseOverlays: (cb: () => void) => () => void
  onOpenIngestAdvisor: (cb: (payload: IngestDraftPayload) => void) => () => void
  setDeck: (deck: DeckId) => Promise<void>
  setStageSlot: (deck: DeckId, slot: SlotId) => Promise<void>
  setStageViewMode: (mode: StageLayoutPref) => Promise<void>
  setFocusTool: (slot: FocusToolSlotId) => Promise<void>
  setRow1Slot: (slot: Row1SlotId) => Promise<void>
  setRow1ViewMode: (mode: RowLayoutPref) => Promise<void>
  setUtilSlot: (slot: UtilSlotId) => Promise<void>
  setUtilViewMode: (mode: UtilLayoutPref) => Promise<void>
  setRow3Slot: (slot: Row3SlotId) => Promise<void>
  setRow3ViewMode: (mode: RowLayoutPref) => Promise<void>
  setSidebarCollapsed: (collapsed: boolean) => Promise<void>
  setObservatoryMode: (open: boolean) => Promise<void>
  setObservatoryWorld: (world: ObservatoryWorld) => Promise<void>
  setTintShield: (level: TintShieldLevel) => Promise<void>
  syncExternalDarkTheme: () => Promise<{ ok: boolean; detail: string; updatedCount: number }>
  activateSingleTool: (slot: NativeSlotId) => Promise<{ ok: boolean; error?: string }>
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
  dispatchDualAi: (req: {
    text: string
    from?: string
  }) => Promise<{ ok: boolean; detail?: string }>
  postBoardNote: (text: string, to?: string, ensembleId?: string) => Promise<void>
  advanceBoardStatus: (id: string) => Promise<void>
  updateBoardStatus: (id: string, status: BoardStatus) => Promise<void>
  deleteBoardEntry: (id: string) => Promise<boolean>
  clearDoneBoard: () => Promise<number>
  attachBoardArtifact: (id: string, artifactPath: string) => Promise<void>
  dispatchAutoTriage: () => Promise<{ ok: boolean; detail?: string }>
  triggerEnsemble: (ensembleId: string) => Promise<{ ok: boolean; detail?: string }>
  openObsidianVault: (vaultName: string) => Promise<void>
  openObsidianNote: (vaultName: string, relPath: string) => Promise<void>
  saveIntelToObsidian: (req: {
    title: string
    url: string
    source: string
    summary?: string
    meta?: string
    score?: number
    vaultPath: string
  }) => Promise<{ ok: boolean; notePath?: string; obsidianUri?: string; detail: string }>
  openPathExternal: (target: string) => Promise<void>
  reloadWebSlot: (slot: EmbeddedWebSlot) => Promise<void>
  navWebSlot: (slot: EmbeddedWebSlot, action: WebNavAction) => Promise<void>
  setXListUrl: (url: string) => Promise<void>
  saveWebUrls: (urls: {
    feishuWiki: string
    githubHome: string
    xList: string
    minutesUrl?: string
  }) => Promise<void>
  saveRadarSettings: (next: RadarSettings) => Promise<void>
  moveRepo: (index: number, dir: 'up' | 'down') => Promise<void>
  addRepoDialog: () => Promise<{ added: boolean; name?: string }>
  removeRepo: (repoPath: string) => Promise<void>
  gitRepoAction: (repoPath: string, action: GitRepoActionKind, message?: string) => Promise<GitRepoActionResult>
  setSlotRepoBindings: (slot: NativeSlotId, repoPaths: string[]) => Promise<void>
  setOverlayPaused: (paused: boolean) => Promise<void>
  refreshIntel: () => Promise<void>
  refreshProjects: () => Promise<void>
  reconnectVpn: () => Promise<void>
  probeVpn: (action?: 'probe' | 'wake') => Promise<{ ok: boolean; detail: string; delay?: number }>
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
  probeLocalAi: () => Promise<LocalAiEngineHealth>
  startLocalOllama: () => Promise<{ ok: boolean; detail: string }>
  pickAndTranscribeAudio: () => Promise<WhisperTranscribeResult>
  transcribeMicAudio: (audioBytes: Uint8Array, extHint?: string) => Promise<WhisperTranscribeResult>
  pickAndIngestDocling: (vaultPath: string) => Promise<DoclingIngestResult>
  suggestSmartCommit: (repoPath: string) => Promise<SmartCommitSuggestion>
  setPanoSplitWeights: (patch: {
    rowWeights?: [number, number, number] | null
    commandWidthFrac?: number | null
  }) => Promise<void>
  readCustomAvatarModel: (
    role: 'commander' | 'femaleAi'
  ) => Promise<{ ok: boolean; fileName?: string; ext?: string; bytes?: Uint8Array }>
  saveMarsFacilityLevel: (facilityId: string, level: number) => Promise<WorldProgressSave>
  pickAppExeDialog: (appId: string) => Promise<{ ok: boolean; exe?: string; detail: string }>
  rebindShortcuts: () => Promise<ShortcutAuditInfo>
  diagnoseGitPlain: (repoPath: string) => Promise<PlainGitDiagnosis>
  diagnoseAllGitPlain: () => Promise<PlainGitDiagnosis[]>
  executeGuidedGit: (
    repoPath: string,
    optionId: string,
    customCommitZh?: string
  ) => Promise<GuidedGitExecResult>
  executeBatchGuidedGit: (plan: BatchGitPlanItem[]) => Promise<BatchGuidedGitResult>
  pickDoclingForIngestAdvisor: () => Promise<DoclingPreviewResult>
  diagnoseIngestPlain: (req: {
    title: string
    url: string
    summary?: string
    categoryHint?: string
  }) => Promise<PlainIngestDiagnosis>
  executeGuidedIngest: (req: {
    optionId: string
    vaultPath?: string
    title: string
    url: string
    source: string
    markdownBody: string
    tags?: string[]
    duplicateNotePath?: string
    autoGitSync?: boolean
  }) => Promise<GuidedIngestExecResult>
  generateCognitiveArticle: (
    kind: 'weekly-deep' | 'three-day-curiosity'
  ) => Promise<CognitiveArticle>
  submitCognitiveReflection: (
    articleId: string,
    questionId: string,
    answer: string
  ) => Promise<{ ok: boolean; feedbackZh: string; nextDifficulty: number }>
  askCardQuestion: (req: {
    cardTitle: string
    cardContext: string
    cardUrl: string
    question: string
    linkedRepoName?: string
  }) => Promise<{ ok: boolean; answerZh: string; engine: string }>
  selectCopilotMirrorFile: (fullPath: string) => Promise<boolean>
  translateCopilotText: (text: string) => Promise<LiveBilingualSegment | null>
  translateCopilotAudioChunk: (
    audioBytes: Uint8Array,
    extHint?: string
  ) => Promise<{ ok: boolean; segment?: LiveBilingualSegment; detail: string }>
  clearCopilotBilingual: () => Promise<void>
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
  onOpenIngestAdvisor: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, payload: IngestDraftPayload): void => cb(payload)
    ipcRenderer.on('bridge:open-ingest-advisor', handler)
    return () => ipcRenderer.removeListener('bridge:open-ingest-advisor', handler)
  },
  setDeck: (deck) => ipcRenderer.invoke('bridge:set-deck', deck),
  setStageSlot: (deck, slot) => ipcRenderer.invoke('bridge:set-stage-slot', deck, slot),
  setStageViewMode: (mode) => ipcRenderer.invoke('bridge:set-stage-view-mode', mode),
  setFocusTool: (slot) => ipcRenderer.invoke('bridge:set-focus-tool', slot),
  setRow1Slot: (slot) => ipcRenderer.invoke('bridge:set-row1-slot', slot),
  setRow1ViewMode: (mode) => ipcRenderer.invoke('bridge:set-row1-view-mode', mode),
  setUtilSlot: (slot) => ipcRenderer.invoke('bridge:set-util-slot', slot),
  setUtilViewMode: (mode) => ipcRenderer.invoke('bridge:set-util-view-mode', mode),
  setRow3Slot: (slot) => ipcRenderer.invoke('bridge:set-row3-slot', slot),
  setRow3ViewMode: (mode) => ipcRenderer.invoke('bridge:set-row3-view-mode', mode),
  setSidebarCollapsed: (collapsed) => ipcRenderer.invoke('bridge:set-sidebar-collapsed', collapsed),
  setObservatoryMode: (open) => ipcRenderer.invoke('bridge:set-observatory-mode', open),
  setObservatoryWorld: (world) => ipcRenderer.invoke('bridge:set-observatory-world', world),
  setTintShield: (level) => ipcRenderer.invoke('bridge:set-tint-shield', level),
  syncExternalDarkTheme: () => ipcRenderer.invoke('bridge:sync-external-dark-theme'),
  activateSingleTool: (slot) => ipcRenderer.invoke('bridge:activate-single-tool', slot),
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
  dispatchDualAi: (req) => ipcRenderer.invoke('bridge:dispatch-dual-ai', req),
  postBoardNote: (text, to, ensembleId) => ipcRenderer.invoke('bridge:post-board-note', text, to, ensembleId),
  advanceBoardStatus: (id) => ipcRenderer.invoke('bridge:advance-board-status', id),
  updateBoardStatus: (id, status) => ipcRenderer.invoke('bridge:update-board-status', id, status),
  deleteBoardEntry: (id) => ipcRenderer.invoke('bridge:delete-board-entry', id),
  clearDoneBoard: () => ipcRenderer.invoke('bridge:clear-done-board'),
  attachBoardArtifact: (id, p) => ipcRenderer.invoke('bridge:attach-board-artifact', id, p),
  dispatchAutoTriage: () => ipcRenderer.invoke('bridge:dispatch-auto-triage'),
  triggerEnsemble: (id) => ipcRenderer.invoke('bridge:trigger-ensemble', id),
  openObsidianVault: (vaultName) => ipcRenderer.invoke('bridge:open-obsidian', vaultName),
  openObsidianNote: (vaultName, relPath) => ipcRenderer.invoke('bridge:open-obsidian-note', vaultName, relPath),
  saveIntelToObsidian: (req) => ipcRenderer.invoke('bridge:save-intel-obsidian', req),
  openPathExternal: (target) => ipcRenderer.invoke('bridge:open-external', target),
  reloadWebSlot: (slot) => ipcRenderer.invoke('bridge:reload-web-slot', slot),
  navWebSlot: (slot, action) => ipcRenderer.invoke('bridge:nav-web-slot', slot, action),
  setXListUrl: (url) => ipcRenderer.invoke('bridge:set-x-list-url', url),
  saveWebUrls: (urls) => ipcRenderer.invoke('bridge:save-web-urls', urls),
  saveRadarSettings: (next) => ipcRenderer.invoke('bridge:save-radar-settings', next),
  moveRepo: (idx, dir) => ipcRenderer.invoke('bridge:move-repo', idx, dir),
  addRepoDialog: () => ipcRenderer.invoke('bridge:add-repo-dialog'),
  removeRepo: (p) => ipcRenderer.invoke('bridge:remove-repo', p),
  gitRepoAction: (repoPath, action, message) => ipcRenderer.invoke('bridge:git-repo-action', repoPath, action, message),
  setSlotRepoBindings: (slot, repoPaths) => ipcRenderer.invoke('bridge:set-slot-repo-bindings', slot, repoPaths),
  setOverlayPaused: (paused) => ipcRenderer.invoke('bridge:set-overlay-paused', paused),
  refreshIntel: () => ipcRenderer.invoke('bridge:refresh-intel'),
  refreshProjects: () => ipcRenderer.invoke('bridge:refresh-projects'),
  reconnectVpn: () => ipcRenderer.invoke('bridge:reconnect-vpn'),
  probeVpn: (action) => ipcRenderer.invoke('bridge:probe-vpn', action),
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
  windowAction: (action) => ipcRenderer.invoke('bridge:window-action', action),
  probeLocalAi: () => ipcRenderer.invoke('bridge:probe-local-ai'),
  startLocalOllama: () => ipcRenderer.invoke('bridge:start-local-ollama'),
  pickAndTranscribeAudio: () => ipcRenderer.invoke('bridge:pick-transcribe-audio'),
  transcribeMicAudio: (audioBytes, extHint) =>
    ipcRenderer.invoke('bridge:transcribe-mic-audio', audioBytes, extHint),
  pickAndIngestDocling: (vaultPath) => ipcRenderer.invoke('bridge:pick-ingest-docling', vaultPath),
  suggestSmartCommit: (repoPath) => ipcRenderer.invoke('bridge:suggest-smart-commit', repoPath),
  setPanoSplitWeights: (patch) => ipcRenderer.invoke('bridge:set-pano-split-weights', patch),
  readCustomAvatarModel: (role) => ipcRenderer.invoke('bridge:read-custom-avatar-model', role),
  saveMarsFacilityLevel: (facilityId, level) =>
    ipcRenderer.invoke('bridge:save-mars-facility-level', facilityId, level),
  pickAppExeDialog: (appId) => ipcRenderer.invoke('bridge:pick-app-exe-dialog', appId),
  rebindShortcuts: () => ipcRenderer.invoke('bridge:rebind-shortcuts'),
  diagnoseGitPlain: (repoPath) => ipcRenderer.invoke('bridge:diagnose-git-plain', repoPath),
  diagnoseAllGitPlain: () => ipcRenderer.invoke('bridge:diagnose-all-git-plain'),
  executeGuidedGit: (repoPath, optionId, customCommitZh) =>
    ipcRenderer.invoke('bridge:execute-guided-git', repoPath, optionId, customCommitZh),
  executeBatchGuidedGit: (plan) => ipcRenderer.invoke('bridge:execute-batch-guided-git', plan),
  pickDoclingForIngestAdvisor: () => ipcRenderer.invoke('bridge:pick-docling-for-ingest-advisor'),
  diagnoseIngestPlain: (req) => ipcRenderer.invoke('bridge:diagnose-ingest-plain', req),
  executeGuidedIngest: (req) => ipcRenderer.invoke('bridge:execute-guided-ingest', req),
  generateCognitiveArticle: (kind) => ipcRenderer.invoke('bridge:generate-cognitive-article', kind),
  submitCognitiveReflection: (articleId, questionId, answer) =>
    ipcRenderer.invoke('bridge:submit-cognitive-reflection', articleId, questionId, answer),
  askCardQuestion: (req) => ipcRenderer.invoke('bridge:ask-card-question', req),
  selectCopilotMirrorFile: (fullPath) =>
    ipcRenderer.invoke('bridge:select-copilot-mirror-file', fullPath),
  translateCopilotText: (text) => ipcRenderer.invoke('bridge:translate-copilot-text', text),
  translateCopilotAudioChunk: (audioBytes, extHint) =>
    ipcRenderer.invoke('bridge:translate-copilot-audio-chunk', audioBytes, extHint),
  clearCopilotBilingual: () => ipcRenderer.invoke('bridge:clear-copilot-bilingual')
}

contextBridge.exposeInMainWorld('starbridge', api)
