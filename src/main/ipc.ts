// IPC 强类型路由层（全量运行时白名单校验，从 index.ts 解耦渲染层入口）
import { BrowserWindow, ipcMain } from 'electron'
import {
  FOCUS_TOOL_SLOTS,
  NATIVE_SLOTS,
  normalizeThemeId,
  ROW1_SLOTS,
  ROW3_SLOTS,
  UTIL_SLOTS,
  type BatchGitPlanItem,
  type BatchGuidedGitResult,
  type BoardEntry,
  type BoardStatus,
  type CognitiveArticle,
  type CompanionStyle,
  type DeckId,
  type DoclingIngestResult,
  type DoclingPreviewResult,
  type FocusToolSlotId,
  type FxTier,
  type GitRepoActionKind,
  type GitRepoActionResult,
  type GuidedGitExecResult,
  type GuidedIngestExecResult,
  type LayoutMode,
  type LiveBilingualSegment,
  type LocalAiEngineHealth,
  type NativeSlotId,
  type ObservatoryWorld,
  type PlainGitDiagnosis,
  type PlainIngestDiagnosis,
  type PresetId,
  type RadarSettings,
  type Row1SlotId,
  type Row3SlotId,
  type RowLayoutPref,
  type ShellState,
  type ShortcutAuditInfo,
  type SlotId,
  type SmartCommitSuggestion,
  type StageLayoutPref,
  type ThemeId,
  type TintShieldLevel,
  type UtilLayoutPref,
  type UtilSlotId,
  type WhisperTranscribeResult,
  type WorldProgressSave
} from '../shared/types'
import type { EmbeddedWebSlot, WebNavAction } from './webviews'

const VALID_DECKS = new Set<number>([1, 2, 3, 4])
const VALID_STAGE_MODES = new Set<string>(['focus', 'tabs', 'split'])
const VALID_UTIL_MODES = new Set<string>(['tabs', 'split'])
const VALID_ROW_MODES = new Set<string>(['accordion', 'split'])
const VALID_ROW1_SLOTS = new Set<string>(ROW1_SLOTS)
const VALID_UTIL_SLOTS = new Set<string>(UTIL_SLOTS)
const VALID_ROW3_SLOTS = new Set<string>(ROW3_SLOTS)
const VALID_FOCUS_TOOLS = new Set<string>(FOCUS_TOOL_SLOTS)
const VALID_NATIVE_SLOTS = new Set<string>(NATIVE_SLOTS)
const VALID_ALL_SLOTS = new Set<string>([...NATIVE_SLOTS, 'feishuWiki', 'githubHome', 'xList', 'trending', 'radar'])
const VALID_PRESETS = new Set<string>(['default', 'focus-code', 'meeting'])
const VALID_MODES = new Set<string>(['auto', 'deck', 'panorama', 'dual'])
const VALID_THEMES = new Set<string>(['deep-space', 'cyber-mech', 'holo-blueprint', 'mars-outpost'])
const VALID_WORLDS = new Set<string>(['cosmos', 'cyber-mech', 'mars-colony'])
const VALID_TINT_SHIELDS = new Set<string>(['off', 'soft', 'deep'])
const VALID_FX_TIERS = new Set<string>(['auto', 'high', 'mid', 'low'])
const VALID_COMPANIONS = new Set<string>(['auto', 'astronaut', 'mech-bot', 'off'])
const VALID_WEB_SLOTS = new Set<string>(['feishuWiki', 'githubHome', 'xList'])
const VALID_WEB_NAV_ACTIONS = new Set<string>([
  'back',
  'forward',
  'reload',
  'home',
  'zoom-in',
  'zoom-out',
  'zoom-reset',
  'toggle-web',
  'toggle-tint'
])
const VALID_WIN_ACTIONS = new Set<string>(['minimize', 'maximize', 'close', 'quit'])
const VALID_GIT_ACTIONS = new Set<string>(['fetch', 'pull', 'commit', 'push', 'open-desktop'])
const VALID_BOARD_STATUS = new Set<string>(['queued', 'pasted', 'running', 'review', 'done'])

export interface BridgeIpcController {
  getState: (sender: Electron.WebContents) => ShellState | null
  setDeck: (deck: DeckId) => void
  setStageSlot: (deck: DeckId, slot: SlotId) => void
  setStageViewMode: (mode: StageLayoutPref) => void
  setFocusTool: (slot: FocusToolSlotId) => void
  setRow1Slot: (slot: Row1SlotId) => void
  setRow1ViewMode: (mode: RowLayoutPref) => void
  setUtilSlot: (slot: UtilSlotId) => void
  setUtilViewMode: (mode: UtilLayoutPref) => void
  setRow3Slot: (slot: Row3SlotId) => void
  setRow3ViewMode: (mode: RowLayoutPref) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setObservatoryMode: (open: boolean) => Promise<void>
  setObservatoryWorld: (world: ObservatoryWorld) => void
  setTintShield: (level: TintShieldLevel) => void
  syncExternalDarkTheme: () => { ok: boolean; detail: string; updatedCount: number }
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
  dispatchDualAi: (req: {
    text: string
    from?: string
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
  openExternal: (target: string) => Promise<void>
  reloadWebSlot: (slot: EmbeddedWebSlot) => void
  navWebSlot: (slot: EmbeddedWebSlot, action: WebNavAction) => void
  setXListUrl: (url: string) => void
  saveWebUrls: (urls: {
    feishuWiki: string
    githubHome: string
    xList: string
    minutesUrl?: string
  }) => void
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
  probeVpn: (action?: 'probe' | 'wake') => Promise<{ ok: boolean; detail: string; delay?: number }>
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
  probeLocalAi: () => Promise<LocalAiEngineHealth>
  startLocalOllama: () => Promise<{ ok: boolean; detail: string }>
  pickAndTranscribeAudio: () => Promise<WhisperTranscribeResult>
  transcribeMicAudio: (audioBytes: Uint8Array, extHint?: string) => Promise<WhisperTranscribeResult>
  pickAndIngestDocling: (vaultPath: string) => Promise<DoclingIngestResult>
  suggestSmartCommit: (repoPath: string) => Promise<SmartCommitSuggestion>
  setPanoSplitWeights: (patch: {
    rowWeights?: [number, number, number] | null
    commandWidthFrac?: number | null
  }) => void
  readCustomAvatarModel: (
    role: 'commander' | 'femaleAi'
  ) => Promise<{ ok: boolean; fileName?: string; ext?: string; bytes?: Uint8Array }>
  saveMarsFacilityLevel: (facilityId: string, level: number) => WorldProgressSave
  pickAppExeDialog: (appId: string) => Promise<{ ok: boolean; exe?: string; detail: string }>
  rebindShortcuts: () => ShortcutAuditInfo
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
  }) => PlainIngestDiagnosis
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
  selectCopilotMirrorFile: (fullPath: string) => boolean
  translateCopilotText: (text: string) => Promise<LiveBilingualSegment | null>
  translateCopilotAudioChunk: (
    audioBytes: Uint8Array,
    extHint?: string
  ) => Promise<{ ok: boolean; segment?: LiveBilingualSegment; detail: string }>
  clearCopilotBilingual: () => void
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
  ipcMain.handle('bridge:set-row1-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_ROW1_SLOTS.has(slot)) ctrl.setRow1Slot(slot as Row1SlotId)
  })
  ipcMain.handle('bridge:set-row1-view-mode', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_ROW_MODES.has(next)) ctrl.setRow1ViewMode(next as RowLayoutPref)
  })
  ipcMain.handle('bridge:set-util-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_UTIL_SLOTS.has(slot)) ctrl.setUtilSlot(slot as UtilSlotId)
  })
  ipcMain.handle('bridge:set-util-view-mode', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_UTIL_MODES.has(next)) ctrl.setUtilViewMode(next as UtilLayoutPref)
  })
  ipcMain.handle('bridge:set-row3-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_ROW3_SLOTS.has(slot)) ctrl.setRow3Slot(slot as Row3SlotId)
  })
  ipcMain.handle('bridge:set-row3-view-mode', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_ROW_MODES.has(next)) ctrl.setRow3ViewMode(next as RowLayoutPref)
  })
  ipcMain.handle('bridge:set-sidebar-collapsed', (_e, collapsed: unknown) => {
    if (typeof collapsed === 'boolean') ctrl.setSidebarCollapsed(collapsed)
  })
  ipcMain.handle('bridge:set-observatory-mode', (_e, open: unknown) => {
    if (typeof open === 'boolean') return ctrl.setObservatoryMode(open)
    return undefined
  })
  ipcMain.handle('bridge:set-observatory-world', (_e, world: unknown) => {
    if (typeof world === 'string' && VALID_WORLDS.has(world)) ctrl.setObservatoryWorld(world as ObservatoryWorld)
  })
  ipcMain.handle('bridge:set-tint-shield', (_e, level: unknown) => {
    if (typeof level === 'string' && VALID_TINT_SHIELDS.has(level)) ctrl.setTintShield(level as TintShieldLevel)
  })
  ipcMain.handle('bridge:sync-external-dark-theme', () => ctrl.syncExternalDarkTheme())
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
  ipcMain.handle('bridge:dispatch-dual-ai', (_e, req) => {
    if (!req || typeof req !== 'object' || typeof req.text !== 'string' || !req.text.trim()) {
      return { ok: false, detail: '派单文本不能为空' }
    }
    return ctrl.dispatchDualAi({
      text: req.text.trim(),
      from: typeof req.from === 'string' ? req.from : undefined
    })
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
  ipcMain.handle('bridge:open-obsidian-note', (_e, vaultName: unknown, relPath: unknown) => {
    if (typeof vaultName === 'string' && vaultName.trim() && typeof relPath === 'string' && relPath.trim()) {
      return ctrl.openObsidianNote(vaultName.trim(), relPath.trim())
    }
    return undefined
  })
  ipcMain.handle('bridge:save-intel-obsidian', (_e, req: unknown) => {
    if (!req || typeof req !== 'object') {
      return { ok: false, detail: '非法请求参数' }
    }
    const r = req as Record<string, unknown>
    if (typeof r.title !== 'string' || typeof r.url !== 'string' || typeof r.vaultPath !== 'string' || !r.vaultPath.trim()) {
      return { ok: false, detail: '缺少标题、链接或目标 Obsidian 库路径' }
    }
    return ctrl.saveIntelToObsidian({
      title: r.title.trim().slice(0, 240),
      url: r.url.trim().slice(0, 600),
      source: typeof r.source === 'string' ? r.source.slice(0, 48) : 'intel',
      summary: typeof r.summary === 'string' ? r.summary.slice(0, 1200) : undefined,
      meta: typeof r.meta === 'string' ? r.meta.slice(0, 180) : undefined,
      score: typeof r.score === 'number' && Number.isFinite(r.score) ? r.score : undefined,
      vaultPath: r.vaultPath.trim()
    })
  })
  ipcMain.handle('bridge:open-external', (_e, target: unknown) => {
    if (typeof target === 'string') return ctrl.openExternal(target)
    return undefined
  })
  ipcMain.handle('bridge:reload-web-slot', (_e, slot: unknown) => {
    if (typeof slot === 'string' && VALID_WEB_SLOTS.has(slot)) ctrl.reloadWebSlot(slot as EmbeddedWebSlot)
  })
  ipcMain.handle('bridge:nav-web-slot', (_e, slot: unknown, action: unknown) => {
    if (
      typeof slot === 'string' &&
      VALID_WEB_SLOTS.has(slot) &&
      typeof action === 'string' &&
      VALID_WEB_NAV_ACTIONS.has(action)
    ) {
      ctrl.navWebSlot(slot as EmbeddedWebSlot, action as WebNavAction)
    }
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
  ipcMain.handle('bridge:save-web-urls', (_e, raw: unknown) => {
    if (!raw || typeof raw !== 'object') return
    const r = raw as Record<string, unknown>
    const cleanHttp = (v: unknown): string => {
      if (typeof v !== 'string') return ''
      const s = v.trim().slice(0, 500)
      if (!s) return ''
      try {
        const u = new URL(s)
        return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : ''
      } catch {
        return ''
      }
    }
    ctrl.saveWebUrls({
      feishuWiki: cleanHttp(r.feishuWiki),
      githubHome: cleanHttp(r.githubHome),
      xList: cleanHttp(r.xList),
      minutesUrl: r.minutesUrl !== undefined ? cleanHttp(r.minutesUrl) : undefined
    })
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
  ipcMain.handle('bridge:probe-vpn', (_e, action?: unknown) => {
    const mode = action === 'wake' ? 'wake' : 'probe'
    return ctrl.probeVpn(mode)
  })
  ipcMain.handle('bridge:refresh-git', () => ctrl.refreshProjects())
  ipcMain.handle('bridge:open-repo-desktop', (_e, p: unknown) =>
    typeof p === 'string' ? ctrl.openRepoInDesktop(p) : false
  )
  ipcMain.handle('bridge:open-minutes', () => ctrl.openMinutes())
  ipcMain.handle('bridge:set-theme', (_e, next: unknown) => {
    if (typeof next === 'string' && VALID_THEMES.has(next)) ctrl.setTheme(normalizeThemeId(next))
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
  ipcMain.handle('bridge:probe-local-ai', () => ctrl.probeLocalAi())
  ipcMain.handle('bridge:start-local-ollama', () => ctrl.startLocalOllama())
  ipcMain.handle('bridge:pick-transcribe-audio', () => ctrl.pickAndTranscribeAudio())
  ipcMain.handle('bridge:transcribe-mic-audio', (_e, audioBytes: unknown, extHint?: unknown) => {
    if (!(audioBytes instanceof Uint8Array)) {
      return {
        ok: false,
        text: '',
        markdown: '',
        sourceName: '麦克风录音',
        engine: 'whisper',
        detail: '非法音频数据缓冲区'
      }
    }
    return ctrl.transcribeMicAudio(audioBytes, typeof extHint === 'string' ? extHint.slice(0, 12) : '.webm')
  })
  ipcMain.handle('bridge:pick-ingest-docling', (_e, vaultPath: unknown) => {
    if (typeof vaultPath !== 'string' || !vaultPath.trim()) {
      return { ok: false, title: '', markdownPreview: '', engine: 'docling', detail: '请先选择目标 Obsidian 知识库' }
    }
    return ctrl.pickAndIngestDocling(vaultPath.trim())
  })
  ipcMain.handle('bridge:suggest-smart-commit', (_e, repoPath: unknown) => {
    if (typeof repoPath !== 'string' || !repoPath.trim()) {
      return { ok: false, message: '', engine: 'diff-heuristic', summary: '缺少仓库路径' }
    }
    return ctrl.suggestSmartCommit(repoPath.trim())
  })
  ipcMain.handle('bridge:set-pano-split-weights', (_e, raw: unknown) => {
    if (!raw || typeof raw !== 'object') return
    const r = raw as Record<string, unknown>
    let rowWeights: [number, number, number] | null | undefined
    if (r.rowWeights === null) {
      rowWeights = null
    } else if (
      Array.isArray(r.rowWeights) &&
      r.rowWeights.length === 3 &&
      r.rowWeights.every((x) => typeof x === 'number' && Number.isFinite(x) && x > 0)
    ) {
      rowWeights = [r.rowWeights[0], r.rowWeights[1], r.rowWeights[2]]
    }
    let commandWidthFrac: number | null | undefined
    if (r.commandWidthFrac === null) {
      commandWidthFrac = null
    } else if (typeof r.commandWidthFrac === 'number' && Number.isFinite(r.commandWidthFrac)) {
      commandWidthFrac = Math.max(0.18, Math.min(0.36, r.commandWidthFrac))
    }
    ctrl.setPanoSplitWeights({ rowWeights, commandWidthFrac })
  })
  ipcMain.handle('bridge:read-custom-avatar-model', (_e, role: unknown) => {
    if (role !== 'commander' && role !== 'femaleAi') {
      return { ok: false }
    }
    return ctrl.readCustomAvatarModel(role)
  })
  ipcMain.handle('bridge:save-mars-facility-level', (_e, facilityId: unknown, level: unknown) => {
    if (typeof facilityId === 'string' && typeof level === 'number' && Number.isFinite(level)) {
      return ctrl.saveMarsFacilityLevel(facilityId.slice(0, 40), level)
    }
    return undefined
  })
  ipcMain.handle('bridge:pick-app-exe-dialog', (_e, appId: unknown) => {
    if (typeof appId !== 'string' || !/^[a-zA-Z0-9_-]{2,32}$/.test(appId)) {
      return { ok: false, detail: '非法软件标识' }
    }
    return ctrl.pickAppExeDialog(appId)
  })
  ipcMain.handle('bridge:rebind-shortcuts', () => ctrl.rebindShortcuts())
  ipcMain.handle('bridge:diagnose-git-plain', (_e, repoPath: unknown) => {
    if (typeof repoPath !== 'string' || !repoPath.trim()) {
      return {
        repoName: '',
        repoPath: '',
        branch: 'main',
        changesCount: 0,
        aheadCount: 0,
        behindCount: 0,
        coreCount: 0,
        configCount: 0,
        categorySummaryZh: '未选择仓库',
        headlineZh: '未选择仓库',
        detailExplanationZh: '',
        riskLevel: 'clean',
        riskLabelZh: '',
        blockedFiles: [],
        changedFilesZh: [],
        suggestedCommitZh: '',
        options: []
      } satisfies PlainGitDiagnosis
    }
    return ctrl.diagnoseGitPlain(repoPath.trim())
  })
  ipcMain.handle(
    'bridge:execute-guided-git',
    (_e, repoPath: unknown, optionId: unknown, customCommitZh?: unknown) => {
      if (typeof repoPath !== 'string' || typeof optionId !== 'string') {
        return { ok: false, optionId: '', headlineZh: '参数缺失', stepsLogZh: [] }
      }
      return ctrl.executeGuidedGit(
        repoPath.trim(),
        optionId.trim().slice(0, 48),
        typeof customCommitZh === 'string' ? customCommitZh.slice(0, 140) : undefined
      )
    }
  )
  ipcMain.handle('bridge:diagnose-all-git-plain', () => ctrl.diagnoseAllGitPlain())
  ipcMain.handle('bridge:execute-batch-guided-git', (_e, rawPlan: unknown) => {
    const arr = Array.isArray(rawPlan) ? rawPlan.slice(0, 24) : []
    const plan: BatchGitPlanItem[] = arr
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((x) => ({
        repoPath: String(x.repoPath || ''),
        optionId: String(x.optionId || '').slice(0, 48),
        customCommitZh: typeof x.customCommitZh === 'string' ? x.customCommitZh.slice(0, 140) : undefined
      }))
      .filter((x) => Boolean(x.repoPath && x.optionId))
    return ctrl.executeBatchGuidedGit(plan)
  })
  ipcMain.handle('bridge:pick-docling-for-ingest-advisor', () => ctrl.pickDoclingForIngestAdvisor())
  ipcMain.handle('bridge:diagnose-ingest-plain', (_e, raw: unknown) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    return ctrl.diagnoseIngestPlain({
      title: String(r.title || '').slice(0, 180),
      url: String(r.url || '').slice(0, 1000),
      summary: typeof r.summary === 'string' ? r.summary.slice(0, 2000) : undefined,
      categoryHint: typeof r.categoryHint === 'string' ? r.categoryHint.slice(0, 80) : undefined
    })
  })
  ipcMain.handle('bridge:execute-guided-ingest', (_e, raw: unknown) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    return ctrl.executeGuidedIngest({
      optionId: String(r.optionId || 'save-recommended-structured').slice(0, 48),
      vaultPath: typeof r.vaultPath === 'string' ? r.vaultPath : undefined,
      title: String(r.title || '星桥知识卡').slice(0, 180),
      url: String(r.url || '').slice(0, 1000),
      source: String(r.source || '星桥认知馆').slice(0, 60),
      markdownBody: String(r.markdownBody || '').slice(0, 50_000),
      tags: Array.isArray(r.tags) ? r.tags.map((x) => String(x)).slice(0, 8) : undefined,
      duplicateNotePath: typeof r.duplicateNotePath === 'string' ? r.duplicateNotePath : undefined,
      autoGitSync: Boolean(r.autoGitSync)
    })
  })
  ipcMain.handle('bridge:generate-cognitive-article', (_e, kind: unknown) => {
    const safeKind = kind === 'three-day-curiosity' ? 'three-day-curiosity' : 'weekly-deep'
    return ctrl.generateCognitiveArticle(safeKind)
  })
  ipcMain.handle(
    'bridge:submit-cognitive-reflection',
    (_e, articleId: unknown, questionId: unknown, answer: unknown) => {
      if (typeof articleId !== 'string' || typeof questionId !== 'string' || typeof answer !== 'string') {
        return { ok: false, feedbackZh: '参数不完整', nextDifficulty: 2 }
      }
      return ctrl.submitCognitiveReflection(
        articleId.slice(0, 40),
        questionId.slice(0, 40),
        answer.slice(0, 4000)
      )
    }
  )
  ipcMain.handle('bridge:ask-card-question', (_e, raw: unknown) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    return ctrl.askCardQuestion({
      cardTitle: String(r.cardTitle || '').slice(0, 180),
      cardContext: String(r.cardContext || '').slice(0, 6000),
      cardUrl: String(r.cardUrl || '').slice(0, 1000),
      question: String(r.question || '').slice(0, 1000),
      linkedRepoName: typeof r.linkedRepoName === 'string' ? r.linkedRepoName.slice(0, 80) : undefined
    })
  })
  ipcMain.handle('bridge:select-copilot-mirror-file', (_e, fullPath: unknown) => {
    if (typeof fullPath !== 'string' || !fullPath.trim()) return false
    return ctrl.selectCopilotMirrorFile(fullPath.trim())
  })
  ipcMain.handle('bridge:translate-copilot-text', (_e, text: unknown) => {
    if (typeof text !== 'string' || !text.trim()) return null
    return ctrl.translateCopilotText(text.slice(0, 3000))
  })
  ipcMain.handle('bridge:translate-copilot-audio-chunk', (_e, audioBytes: unknown, extHint?: unknown) => {
    if (!(audioBytes instanceof Uint8Array) || audioBytes.byteLength === 0 || audioBytes.byteLength > 25 * 1024 * 1024) {
      return { ok: false, detail: '音频分片为空或超限' }
    }
    const safeExt = typeof extHint === 'string' && /^\.[a-z0-9]{2,5}$/i.test(extHint) ? extHint : '.webm'
    return ctrl.translateCopilotAudioChunk(audioBytes, safeExt)
  })
  ipcMain.handle('bridge:clear-copilot-bilingual', () => ctrl.clearCopilotBilingual())
}
