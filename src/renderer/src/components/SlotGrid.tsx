import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  DECK_SLOTS,
  DEFAULT_PANO_ROW_WEIGHTS,
  TALL_ROW2_PANO_WEIGHTS
} from '@shared/layout'
import {
  AI_STAGE_SLOTS,
  BOARD_STATUS_LABELS,
  FOCUS_TOOL_SLOTS,
  NATIVE_SLOTS,
  ROW1_SLOTS,
  ROW3_SLOTS,
  SLOT_LABELS,
  UTIL_SLOTS,
  type FocusToolSlotId,
  type IntelItem,
  type NativeSlotId,
  type Rect,
  type RepoStatus,
  type Row1SlotId,
  type Row3SlotId,
  type SlotId,
  type UtilSlotId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import {
  buildSlotContextualTicker,
  type SlotContextualPill
} from '../utils/slotContextualTickers'
import { CopilotFlowMirror } from './CopilotFlowMirror'
import { KnowledgeHubPanel } from './KnowledgeHubPanel'
import { TiltCard } from './TiltCard'

const NATIVE_SET = new Set<string>(NATIVE_SLOTS)
const GIT_TICKER_SLOTS = new Set<SlotId>([
  'command',
  'antigravity2',
  'doubao',
  'gemini',
  'obsidian',
  'githubDesktop'
])
const LAST_VAULT_STORAGE_KEY = 'starbridge:lastObsidianVault'

const SOURCE_LABELS: Record<IntelItem['source'], string> = {
  trending: 'GH Trending',
  'github-rising': 'GH 7日飙升',
  hn: 'HN',
  hf: 'HF 论文',
  arxiv: 'arXiv',
  'local-insight': '写作灵感卡'
}

const UTIL_SHORT_LABELS: Record<UtilSlotId, string> = {
  obsidian: 'Obsidian',
  githubDesktop: 'GitHub Desktop',
  feishuMinutes: '总控/转写'
}

const ROW1_SHORT_LABELS: Record<Row1SlotId, string> = {
  doubao: '豆包',
  gemini: 'Gemini',
  feishuWiki: '知识库',
  githubHome: '我的GH仓'
}

const ROW3_SHORT_LABELS: Record<Row3SlotId, string> = {
  xList: '🧠 破界奇闻',
  trending: '🔥 GH飙升卡',
  radar: '📡 前沿速览'
}

const FOCUS_TOOL_LABELS: Record<FocusToolSlotId, string> = {
  doubao: '豆包',
  gemini: 'Gemini',
  obsidian: 'Obsidian',
  githubDesktop: 'GitHub Desktop',
  feishuMinutes: '总控联动'
}

function formatRepoAlert(r: RepoStatus): { text: string; tone: 'danger' | 'warn' | 'info' | 'ok' } {
  const parts: string[] = []
  if (r.behind > 0) parts.push(`${r.behind}版待拉回`)
  if (r.changes > 0) parts.push(`${r.changes}处待存档`)
  if (r.ahead > 0) parts.push(`${r.ahead}版待传云端`)
  if (parts.length === 0 && r.needsFetch) parts.push('待检云端')
  if (parts.length === 0) return { text: `${r.name} ✓已同步`, tone: 'ok' }
  const tone = r.behind > 0 ? 'danger' : r.changes > 0 ? 'warn' : 'info'
  return { text: `${r.name}：${parts.join(' · ')}`, tone }
}

/**
 * 按槽位职责与显式绑库关系筛选顶栏 Git 提醒队列（严格多仓隔离、零重复刷屏）：
 * 1. 若用户通过「📌 绑库」显式绑定了仓库，严格只展示该窗口绑定的仓库；
 * 2. 若未显式绑库：窗口标题命中某仓库名时展示该仓；Obsidian 展示与知识库同路径的仓库；
 *    仅「反重力·总控」与「GitHub Desktop」默认汇总待同步仓库，其余未绑库 AI 窗口（豆包/Gemini/反重力2）保持清爽零刷屏。
 */
function pickSlotRepos(
  slotId: NativeSlotId,
  repos: RepoStatus[],
  bindings: Partial<Record<NativeSlotId, string[]>>,
  windowTitle?: string,
  vaultPaths: string[] = []
): RepoStatus[] {
  if (repos.length === 0) return []
  const explicitPaths = (bindings[slotId] ?? []).map((p) => p.toLowerCase())
  if (explicitPaths.length > 0) {
    const boundSet = new Set(explicitPaths)
    return repos
      .filter((r) => boundSet.has(r.path.toLowerCase()))
      .sort((a, b) => b.behind * 10 + b.changes * 4 + b.ahead * 2 - (a.behind * 10 + a.changes * 4 + a.ahead * 2))
  }

  const titleLow = (windowTitle ?? '').toLowerCase()
  if (titleLow) {
    const titleMatched = repos.filter((r) => {
      const shortName = r.name.split(/[·(（]/)[0].trim().toLowerCase()
      return shortName.length >= 2 && titleLow.includes(shortName)
    })
    if (titleMatched.length > 0) return titleMatched
  }

  if (slotId === 'obsidian') {
    const vaultSet = new Set(vaultPaths.map((p) => p.toLowerCase()))
    return repos.filter((r) => vaultSet.has(r.path.toLowerCase()))
  }

  if (slotId !== 'command' && slotId !== 'githubDesktop') {
    return []
  }

  const scored = [...repos].sort(
    (a, b) => b.behind * 10 + b.changes * 4 + b.ahead * 2 - (a.behind * 10 + a.changes * 4 + a.ahead * 2)
  )
  const urgent = scored.filter((r) => r.changes > 0 || r.ahead > 0 || r.behind > 0 || r.needsFetch)
  return urgent.length > 0 ? urgent : scored.slice(0, 1)
}

export const SlotGrid: React.FC = React.memo(() => {
  const layout = useBridgeStore((s) => s.state?.layout)
  const dockMap = useBridgeStore((s) => s.state?.dock)
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const mode = useBridgeStore((s) => s.state?.mode ?? 'deck')
  const deck = useBridgeStore((s) => s.state?.deck ?? 1)
  const preset = useBridgeStore((s) => s.state?.preset ?? 'default')
  const focus = useBridgeStore((s) => s.state?.focus ?? null)
  const popoutSlot = useBridgeStore((s) => s.state?.popoutSlot ?? null)
  const observatoryMode = useBridgeStore((s) => s.state?.observatoryMode ?? false)
  const stageViewMode = useBridgeStore((s) => s.state?.stageViewMode ?? 'focus')
  const activeFocusTool = useBridgeStore((s) => s.state?.activeFocusTool ?? 'doubao')
  const row1ViewMode = useBridgeStore((s) => s.state?.row1ViewMode ?? 'accordion')
  const activeRow1Slot = useBridgeStore((s) => s.state?.activeRow1Slot ?? 'doubao')
  const utilViewMode = useBridgeStore((s) => s.state?.utilViewMode ?? 'tabs')
  const activeUtilSlot = useBridgeStore((s) => s.state?.activeUtilSlot ?? 'obsidian')
  const row3ViewMode = useBridgeStore((s) => s.state?.row3ViewMode ?? 'accordion')
  const activeRow3Slot = useBridgeStore((s) => s.state?.activeRow3Slot ?? 'radar')
  const magnet = useBridgeStore((s) => s.state?.magnet)
  const theme = useBridgeStore((s) => s.state?.theme ?? 'deep-space')
  const fxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const webUrls = useBridgeStore((s) => s.state?.webUrls)
  const webNavState = useBridgeStore((s) => s.state?.webNavState ?? {})
  const obsidianVaults = useBridgeStore((s) => s.state?.obsidianVaults ?? [])
  const slotSnapshots = useBridgeStore((s) => s.state?.slotSnapshots ?? {})
  const slotRepoBindings = useBridgeStore((s) => s.state?.slotRepoBindings ?? {})
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const radarSettings = useBridgeStore(
    (s) =>
      s.state?.radarSettings ?? {
        keywords: [],
        escalateThreshold: 55,
        maxEscalated: 6,
        sources: { hackerNews: true, huggingFaceDailyPapers: true, arxiv: true, localInsights: true }
      }
  )
  const bridgePort = useBridgeStore((s) => s.state?.bridgePort)
  const panoRowWeights = useBridgeStore((s) => s.state?.panoRowWeights)
  const localAiHealth = useBridgeStore((s) => s.state?.localAiHealth)
  const intel = useBridgeStore((s) => s.state?.intel)
  const flashToast = useBridgeStore((s) => s.flashToast)
  const setNoiseOpen = useBridgeStore((s) => s.setNoiseOpen)
  const setGitModalRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const setActiveTaskEntryId = useBridgeStore((s) => s.setActiveTaskEntryId)
  const vaultPickerIntel = useBridgeStore((s) => s.vaultPickerIntel)
  const setVaultPickerIntel = useBridgeStore((s) => s.setVaultPickerIntel)
  const openIngestAdvisor = useBridgeStore((s) => s.openIngestAdvisor)
  const dispatchPickerIntel = useBridgeStore((s) => s.dispatchPickerIntel)
  const setDispatchPickerIntel = useBridgeStore((s) => s.setDispatchPickerIntel)
  const repoBindingSlot = useBridgeStore((s) => s.repoBindingSlot)
  const setRepoBindingSlot = useBridgeStore((s) => s.setRepoBindingSlot)

  const [showFoldedIntel, setShowFoldedIntel] = useState(false)
  const [xInput, setXInput] = useState('')
  const [intelQuery, setIntelQuery] = useState('')
  const [selectedDispatchRepo, setSelectedDispatchRepo] = useState<string>('')
  const [minutesStudioOpen, setMinutesStudioOpen] = useState<boolean>(false)

  const handleToggleWhisperStudio = (forceNext?: boolean): void => {
    const next = typeof forceNext === 'boolean' ? forceNext : !minutesStudioOpen
    setMinutesStudioOpen(next)
    if (next) {
      if (dockMap?.feishuMinutes?.status === 'docked') {
        void window.starbridge.detachSlot('feishuMinutes')
      }
    } else if (dockMap?.feishuMinutes && dockMap.feishuMinutes.status !== 'missing') {
      void window.starbridge.snapSlotBack('feishuMinutes')
    }
  }
  const [whisperBusy, setWhisperBusy] = useState<boolean>(false)
  const [micRecording, setMicRecording] = useState<boolean>(false)
  const [micSeconds, setMicSeconds] = useState<number>(0)
  const [transcriptMd, setTranscriptMd] = useState<string>('')
  const [transcriptTitle, setTranscriptTitle] = useState<string>('')
  const [doclingModalOpen, setDoclingModalOpen] = useState<boolean>(false)
  const [doclingBusy, setDoclingBusy] = useState<boolean>(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const micChunksRef = useRef<Blob[]>([])
  const micTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => {
      if (micTimerRef.current) clearInterval(micTimerRef.current)
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop()
        } catch {
          // ignore
        }
      }
    }
  }, [])
  const [lastVaultPath, setLastVaultPath] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_VAULT_STORAGE_KEY) || ''
    } catch {
      return ''
    }
  })

  const activeObsVault = useMemo(() => {
    const title = (dockMap?.obsidian?.title ?? '').toLowerCase()
    return (
      obsidianVaults.find((v) => title && title.includes(v.name.toLowerCase())) ??
      obsidianVaults[0] ??
      null
    )
  }, [obsidianVaults, dockMap?.obsidian?.title])

  const orderedVaults = useMemo(() => {
    if (obsidianVaults.length <= 1) return obsidianVaults
    const prefLow = (lastVaultPath || activeObsVault?.path || '').toLowerCase()
    return [...obsidianVaults].sort((a, b) => {
      const aHit = a.path.toLowerCase() === prefLow ? 1 : 0
      const bHit = b.path.toLowerCase() === prefLow ? 1 : 0
      return bHit - aHit
    })
  }, [obsidianVaults, lastVaultPath, activeObsVault?.path])

  // 深空待命/观景态下隐去槽位遮罩框，让整块银河系⇄地月交互画布 100% 通透呈现
  if (observatoryMode || !layout || !dockMap || !webUrls || !intel) return null

  const slotEntries = Object.entries(layout.slots) as [SlotId, Rect][]
  const enableTilt = fxTier === 'high'
  const isRow2TallEmbedded = Boolean(panoRowWeights && panoRowWeights[1] >= 0.48)

  const toggleRow2TallEmbed = (): void => {
    if (isRow2TallEmbedded) {
      void window.starbridge.setPanoSplitWeights({ rowWeights: null })
      flashToast('↕ 已恢复三排均衡黄金高度比例')
    } else {
      void window.starbridge.setPanoSplitWeights({ rowWeights: TALL_ROW2_PANO_WEIGHTS })
      flashToast('↕ 已开启「二排 690px 满血直嵌模式」：GitHub Desktop 与飞书可直接 1:1 原生嵌入免弹起！')
    }
  }

  const startSplitterDrag = (
    kind: 'colCmd' | 'row12' | 'row23',
    e: React.PointerEvent<HTMLDivElement>
  ): void => {
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startY = e.clientY
    const curWeights: [number, number, number] = panoRowWeights
      ? [...panoRowWeights]
      : [...DEFAULT_PANO_ROW_WEIGHTS]
    const totalStageH = Math.max(540, window.innerHeight - 86)
    const totalW = Math.max(1200, window.innerWidth - 12)
    const startCmdFrac = (layout.slots.command?.w ?? totalW * 0.235) / totalW
    let lastSent = 0

    const applyDelta = (clientX: number, clientY: number, finalCommit: boolean): void => {
      const now = performance.now()
      if (!finalCommit && now - lastSent < 65) return
      lastSent = now
      if (kind === 'colCmd') {
        const df = (clientX - startX) / totalW
        const nextFrac = Number(Math.max(0.18, Math.min(0.36, startCmdFrac + df)).toFixed(4))
        void window.starbridge.setPanoSplitWeights({ commandWidthFrac: nextFrac })
      } else {
        const df = (clientY - startY) / totalStageH
        let [w0, w1, w2] = curWeights
        if (kind === 'row12') {
          w0 = Math.max(0.17, Math.min(0.62, curWeights[0] + df))
          w1 = Math.max(0.17, Math.min(0.62, curWeights[1] - df))
        } else {
          w1 = Math.max(0.17, Math.min(0.62, curWeights[1] + df))
          w2 = Math.max(0.17, Math.min(0.62, curWeights[2] - df))
        }
        void window.starbridge.setPanoSplitWeights({
          rowWeights: [Number(w0.toFixed(4)), Number(w1.toFixed(4)), Number(w2.toFixed(4))]
        })
      }
    }

    const onMove = (ev: PointerEvent): void => applyDelta(ev.clientX, ev.clientY, false)
    const onUp = (ev: PointerEvent): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      applyDelta(ev.clientX, ev.clientY, true)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const handleFileWhisperTranscribe = async (): Promise<void> => {
    if (whisperBusy) return
    setWhisperBusy(true)
    try {
      const res = await window.starbridge.pickAndTranscribeAudio()
      if (res.ok) {
        setTranscriptTitle(res.sourceName)
        setTranscriptMd(res.markdown)
        flashToast(res.detail)
      } else if (res.detail !== '已取消选择') {
        flashToast(res.detail)
      }
    } finally {
      setWhisperBusy(false)
    }
  }

  const handleToggleMicRecord = async (): Promise<void> => {
    if (micRecording) {
      if (micTimerRef.current) {
        clearInterval(micTimerRef.current)
        micTimerRef.current = null
      }
      setMicRecording(false)
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop()
      }
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      micChunksRef.current = []
      const rec = new MediaRecorder(stream)
      mediaRecorderRef.current = rec
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) micChunksRef.current.push(ev.data)
      }
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(micChunksRef.current, { type: rec.mimeType || 'audio/webm' })
        if (blob.size < 256) return
        setWhisperBusy(true)
        try {
          const ab = await blob.arrayBuffer()
          const res = await window.starbridge.transcribeMicAudio(new Uint8Array(ab), '.webm')
          if (res.ok) {
            setTranscriptTitle(`麦克风速记_${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`)
            setTranscriptMd(res.markdown)
          }
          flashToast(res.detail)
        } finally {
          setWhisperBusy(false)
        }
      }
      rec.start(400)
      setMicSeconds(0)
      setMicRecording(true)
      micTimerRef.current = setInterval(() => setMicSeconds((s) => s + 1), 1000)
      flashToast('🔴 已开始本地麦克风录音，再点「⏹ 停止并转写」即由 RTX 5070 Ti 秒出逐字稿')
    } catch {
      flashToast('⚠ 未检测到可用麦克风设备，你可直接点击「📂 选音视频」转写本地录音/视频文件')
    }
  }

  const handleSaveTranscriptToVault = async (vaultPath: string): Promise<void> => {
    if (!transcriptMd.trim() || !vaultPath) return
    const saved = await window.starbridge.saveIntelToObsidian({
      title: `语音逐字稿 · ${transcriptTitle || '本地转写'}`,
      url: 'local://faster-whisper-cuda',
      source: 'faster-whisper CUDA',
      summary: transcriptMd,
      meta: 'RTX 5070 Ti 本地无限转写',
      vaultPath
    })
    flashToast(saved.detail)
  }

  const renderWhisperStudio = (): React.ReactElement => {
    const targetVault = orderedVaults[0]
    return (
      <div className="whisper-studio-box" onClick={(e) => e.stopPropagation()}>
        <div className="whisper-toolbar">
          <button
            type="button"
            className="mini-btn accent"
            disabled={whisperBusy || micRecording}
            onClick={() => void handleFileWhisperTranscribe()}
          >
            {whisperBusy ? '⚡ GPU转写中...' : '📂 选音视频转写'}
          </button>
          <button
            type="button"
            className={`mini-btn ${micRecording ? 'danger' : ''}`}
            disabled={whisperBusy}
            onClick={() => void handleToggleMicRecord()}
          >
            {micRecording ? `⏹ 停止并转写 (${micSeconds}s)` : '🔴 麦克风速录'}
          </button>
          <span className="beacon-state">
            {localAiHealth?.whisperReady ? '🟢 5070Ti CUDA 无限额度' : '⚪ 待装 whisper-ctranslate2'}
          </span>
          <button
            type="button"
            className="mini-btn"
            style={{ marginLeft: 'auto' }}
            onClick={() => {
              if (dockMap?.feishuMinutes?.status === 'missing') {
                void window.starbridge.launchSlot('feishuMinutes')
              } else {
                void window.starbridge.popoutPortal('feishuMinutes')
              }
            }}
          >
            🎙 弹起飞书妙记
          </button>
        </div>

        <textarea
          className="hud-textarea whisper-transcript-area"
          rows={5}
          placeholder="点击上方「📂 选音视频转写」(支持 mp3/m4a/wav/mp4/mkv) 或「🔴 麦克风速录」，本机 RTX 5070 Ti 将在数秒内离线生成带时间戳 Markdown 逐字稿，也可直接在此粘贴会议记录后一键归档或提炼纪要..."
          value={transcriptMd}
          onChange={(e) => setTranscriptMd(e.target.value)}
        />

        <div className="whisper-footer-actions">
          {targetVault && (
            <button
              type="button"
              className="mini-btn accent"
              disabled={!transcriptMd.trim()}
              onClick={() =>
                openIngestAdvisor({
                  title: `语音逐字稿 · ${transcriptTitle || '本地转写'}`,
                  url: 'local://faster-whisper-cuda',
                  source: '5070Ti Whisper 语音转写',
                  markdownBody: transcriptMd,
                  summary: transcriptMd
                })
              }
              title="弹出中文智能入库判断（自动查重、匹配最佳库与目录、可顺手同步 GitHub）"
            >
              🧭 智能判断入库
            </button>
          )}
          <button
            type="button"
            className="mini-btn accent"
            disabled={!transcriptMd.trim()}
            onClick={async () => {
              const prompt = `【会议/语音逐字稿行动项提炼】请将下方逐字稿提炼为：1) 3条核心结论；2) 带负责人的可执行行动清单；3) 需跟进风险点：\n\n${transcriptMd.slice(0, 6000)}`
              const res = await window.starbridge.dispatchDualAi({
                text: prompt,
                from: '5070Ti Whisper转写舱'
              })
              flashToast(res.detail || '✓ 已将逐字稿同时派发给豆包与 Gemini 提炼纪要')
            }}
          >
            ⚡ 派豆包+Gemini提炼纪要
          </button>
          {transcriptMd && (
            <button type="button" className="mini-btn" onClick={() => setTranscriptMd('')}>
              清空
            </button>
          )}
        </div>
      </div>
    )
  }

  const renderMajorReposHub = (slotWidth = 420): React.ReactElement => {
    const totalChanges = repos.reduce((acc, r) => acc + r.changes, 0)
    const totalAhead = repos.reduce((acc, r) => acc + r.ahead, 0)
    const isCompact = slotWidth < 290
    const isWide = slotWidth >= 720

    if (isCompact) {
      return (
        <div
          className="slot-body scroll-panel major-repos-hub compact-accordion-card"
          onClick={() => void window.starbridge.setRow1Slot('githubHome')}
          title="单击立即在第一排放大至 931px 双列宽幅仓库总览"
        >
          <div className="compact-expand-hint">
            <span>
              🐙 5仓实况 · {totalChanges}处待存 · {totalAhead}版待传
            </span>
            <span className="compact-expand-cta">放大 ⤢</span>
          </div>
          <div className="major-repos-list">
            {repos.map((repo, idx) => {
              const alert = formatRepoAlert(repo)
              return (
                <div key={repo.path} className="ghd-live-row">
                  <div className="ghd-live-top">
                    <strong className="ghd-live-name">
                      #{idx + 1} {repo.name}
                    </strong>
                    <span className={`slot-git-pill tone-${alert.tone}`}>
                      {repo.changes === 0 && repo.ahead === 0 && repo.behind === 0
                        ? '✓同步'
                        : `${repo.changes}待存·${repo.ahead}待传`}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )
    }

    return (
      <div className="slot-body scroll-panel major-repos-hub">
        <div className="major-repos-summary">
          <span>
            🐙 主要仓库 <b>{repos.length}</b> 个 · 待存档 <b>{totalChanges}</b> 处 · 待传云端 <b>{totalAhead}</b> 版
          </span>
          <button
            className="mini-btn accent"
            onClick={async () => {
              const res = await window.starbridge.addRepoDialog()
              if (res.added) flashToast(`已接入新仓库：${res.name}`)
            }}
          >
            + 接入新仓
          </button>
        </div>

        <div className={`major-repos-list ${isWide ? 'two-col-repos' : ''}`}>
          {repos.map((repo, idx) => {
            const alert = formatRepoAlert(repo)
            const proj = projects.find((p) => p.repoPath.toLowerCase() === repo.path.toLowerCase())
            const remoteUrl = repo.remoteUrl || proj?.remoteUrl
            const commitLine = repo.lastCommit
              ? `${repo.lastCommit.hash} ${repo.lastCommit.subject}`
              : proj?.commits[0]
                ? `${proj.commits[0].hash} ${proj.commits[0].subject}`
                : repo.error || '暂无提交记录'

            return (
              <div key={repo.path} className="major-repo-card">
                <div className="major-repo-top">
                  <div className="major-repo-title-wrap">
                    <span className="major-repo-idx">#{idx + 1}</span>
                    <strong className="major-repo-name" title={repo.path}>
                      {repo.name}
                    </strong>
                    {repo.branch && <span className="major-branch-tag">⎇ {repo.branch}</span>}
                  </div>
                  <span className={`slot-git-pill tone-${alert.tone}`}>
                    {repo.changes === 0 && repo.ahead === 0 && repo.behind === 0
                      ? '✓ 已同步'
                      : [
                          repo.behind > 0 ? `${repo.behind}版待拉` : '',
                          repo.changes > 0 ? `${repo.changes}处待存` : '',
                          repo.ahead > 0 ? `${repo.ahead}版待传` : ''
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </span>
                </div>

                <div className="major-repo-commit" title={commitLine}>
                  {commitLine}
                </div>

                <div className="major-repo-actions">
                  {remoteUrl ? (
                    <button
                      className="mini-btn accent"
                      title={`在浏览器打开 GitHub 远端仓库：${remoteUrl}`}
                      onClick={() => void window.starbridge.openPathExternal(remoteUrl)}
                    >
                      🐙 GitHub仓 ↗
                    </button>
                  ) : (
                    <span className="beacon-state">本地 Git 仓</span>
                  )}
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="mini-btn"
                      title="在 GitHub Desktop 中打开此仓库看完整 Diff"
                      onClick={() => {
                        void window.starbridge.openRepoInDesktop(repo.path)
                        flashToast(`🖥 正在 GitHub Desktop 打开：${repo.name}`)
                      }}
                    >
                      🖥 Desktop
                    </button>
                    <button
                      className="mini-btn accent"
                      title="打开中文智能同步建议舱（人话翻译改动 + 推荐方案 + 一键执行）"
                      onClick={() => setGitModalRepoPath(repo.path)}
                    >
                      🧭 中文建议同步
                    </button>
                    <button
                      className="mini-btn"
                      title="打开本地文件夹"
                      onClick={() => void window.starbridge.openPathExternal(repo.path)}
                    >
                      📁
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  const renderIntelList = (
    items: IntelItem[],
    errorMsg?: string,
    slotWidth = 420,
    compactSlotId?: Row3SlotId
  ): React.ReactElement => {
    if (compactSlotId && slotWidth < 380) {
      const topCompact = items.slice(0, 6)
      return (
        <div
          className="slot-body scroll-panel intel-opt-panel compact-accordion-card"
          onClick={() => void window.starbridge.setRow3Slot(compactSlotId)}
          title="单击立即在第三排放大至 990px 宽幅多列深度阅读"
        >
          <div className="compact-expand-hint">
            <span>
              🔥 精选 <b>{items.filter((x) => x.escalated).length}</b> / {items.length} 条
            </span>
            <span className="compact-expand-cta">点击放大主读 ⤢</span>
          </div>
          <div className="portal-notes-list">
            {topCompact.map((it) => (
              <div key={it.id} className="compact-intel-row" title={it.title}>
                <span className="ticker-badge">{it.score}</span>
                <span className="compact-intel-title">
                  {it.escalated ? '🔥 ' : ''}
                  {it.title}
                </span>
              </div>
            ))}
          </div>
        </div>
      )
    }

    const q = intelQuery.trim().toLowerCase()
    const filtered = q
      ? items.filter((x) => `${x.title} ${x.summary ?? ''} ${x.meta ?? ''} ${x.source}`.toLowerCase().includes(q))
      : items
    const escalated = filtered.filter((x) => x.escalated)
    const folded = filtered.filter((x) => !x.escalated)
    const visible = q || showFoldedIntel ? filtered : escalated.length > 0 ? escalated : filtered.slice(0, 8)
    const hasCachedFallback = Boolean(intel.cachedSources && intel.cachedSources.length > 0)
    const useThreeCol = slotWidth >= 920
    const useTwoCol = !useThreeCol && slotWidth >= 560

    return (
      <div className="slot-body scroll-panel intel-opt-panel">
        <div className="intel-toolbar-compact">
          <input
            className="hud-input intel-search-input"
            placeholder="🔎 筛选仓库 / 论文 / 语言..."
            value={intelQuery}
            onChange={(e) => setIntelQuery(e.target.value)}
          />
          {intelQuery && (
            <button className="mini-btn" onClick={() => setIntelQuery('')}>
              ×
            </button>
          )}
          <span className="intel-count-tag">
            🔥<b>{escalated.length}</b>/{filtered.length}
          </span>
          {folded.length > 0 && !q && (
            <button className="mini-btn" onClick={() => setShowFoldedIntel((v) => !v)}>
              {showFoldedIntel ? '仅置顶' : `全部(${filtered.length})`}
            </button>
          )}
          <button className="mini-btn" title="查看自动降噪折叠池" onClick={() => setNoiseOpen(true)}>
            降噪
          </button>
        </div>
        {errorMsg && items.length === 0 && <div className="intel-error">{errorMsg}</div>}
        {hasCachedFallback && (
          <div className="intel-cache-notice">
            📦 部分外网源瞬时超时，已无缝补齐本地真实缓存
          </div>
        )}
        {filtered.length === 0 ? (
          <div style={{ color: 'var(--muted)', padding: 8 }}>
            {items.length === 0
              ? '暂无实时情报（可点右上角「刷新」重新抓取）。'
              : `未找到包含「${intelQuery}」的条目。`}
          </div>
        ) : (
          <div className={`intel-cards-grid ${useThreeCol ? 'three-col' : useTwoCol ? 'two-col' : ''}`}>
            {visible.map((item) => (
              <TiltCard
                key={item.id}
                enabled={enableTilt && item.escalated && !useTwoCol}
                className={`intel-card ${item.escalated ? 'escalated' : ''}`}
              >
                <div className="intel-top">
                  <button
                    className="intel-title"
                    onClick={() => void window.starbridge.openPathExternal(item.url)}
                    title={`${item.title}\n${item.url}`}
                  >
                    {item.escalated ? '🔥 ' : ''}
                    {item.title}
                  </button>
                  <span className="ticker-badge">
                    {SOURCE_LABELS[item.source]} · {item.score}
                  </span>
                </div>
                {item.summary && <div className="intel-summary">{item.summary}</div>}
                <div className="intel-footer">
                  <span className="intel-meta" title={item.meta}>
                    {item.meta}
                  </span>
                  <div className="intel-card-btns">
                    <button
                      className="mini-btn"
                      title="弹出多 Obsidian 知识库选单，确认存入哪个库的 Inbox"
                      onClick={() => setVaultPickerIntel(item)}
                    >
                      📥 入库
                    </button>
                    <button
                      className="mini-btn accent"
                      title="选择要关联的单个 GitHub 仓库（或不关联仓库）并指定派发给豆包 / Gemini / 双发 / 总控"
                      onClick={() => setDispatchPickerIntel(item)}
                    >
                      🚀 解读
                    </button>
                  </div>
                </div>
              </TiltCard>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {/* 实窗弹起态 4 重缩回护栏：1) 全屏半透明点空白即缩回遮罩；2) 顶部醒目缩回横幅；3) 顶栏 0~34px 常驻缩回键；4) 右下悬浮胶囊 */}
      {popoutSlot && (
        <>
          <div
            className="popout-backdrop"
            title="点击周围任意空白区域立即将弹起实窗缩回星桥"
            onClick={() => void window.starbridge.popoutPortal(null)}
          />
          <div className="popout-return-banner" onClick={(e) => e.stopPropagation()}>
            <span>
              🎯 <b>{SLOT_LABELS[popoutSlot]}</b> 正在 1:1 实窗交互（点周围空白处 / 顶栏 / Esc 立即缩回）
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="mini-btn"
                title="切换至全舞台满血大窗（无需浮动弹起即可 1:1 容纳原生最小宽高）"
                onClick={() => void window.starbridge.toggleFocus(popoutSlot)}
              >
                ⤢ 切全舞台满血
              </button>
              <button
                className="mini-btn"
                title="脱离星桥独立自由浮动运行"
                onClick={() => {
                  const target = popoutSlot
                  void window.starbridge.popoutPortal(null).then(() => {
                    void window.starbridge.detachSlot(target)
                  })
                }}
              >
                ↗ 自由脱壳
              </button>
              <button
                className="hud-btn primary"
                onClick={() => void window.starbridge.popoutPortal(null)}
              >
                ↩ 缩回星桥 (Esc / Ctrl+Alt+End)
              </button>
            </div>
          </div>
        </>
      )}

      {slotEntries.map(([slotId, rect]) => {
        const isNative = NATIVE_SET.has(slotId)
        const dock = isNative ? dockMap[slotId as NativeSlotId] : undefined
        const isFocused = focus === slotId
        const isPortal = dock?.status === 'portal'
        const isPopout = dock?.status === 'popout'
        const isMagnetHot = magnet?.targetSlot === slotId && magnet.kind !== null
        const isSwapHot = isMagnetHot && magnet?.kind === 'swap'
        const isEmbeddedWeb = slotId === 'feishuWiki' || slotId === 'githubHome'
        const webUrl = isEmbeddedWeb ? webUrls[slotId] : ''
        const hasValidWeb = Boolean(
          webUrl && /^https?:\/\//i.test(webUrl) && !webUrl.includes('<your-tenant>')
        )
        const isCopilotMirrorSlot =
          slotId === 'feishuMinutes' &&
          (preset === 'meeting' || (mode === 'deck' && preset === 'default' && deck === 4))

        const isDeck1 = mode === 'deck' && preset === 'default' && focus === null && deck === 1
        const isPanoActive = mode === 'panorama' && preset === 'default' && focus === null
        const isPanoRow1 = isPanoActive && ROW1_SLOTS.includes(slotId as Row1SlotId)
        const isPanoMainRow1 = isPanoRow1 && row1ViewMode === 'accordion' && slotId === activeRow1Slot
        const isPanoSideRow1 = isPanoRow1 && row1ViewMode === 'accordion' && slotId !== activeRow1Slot

        const isPanoUtil = isPanoActive && UTIL_SLOTS.includes(slotId as UtilSlotId)
        const isPanoMainUtil = isPanoUtil && utilViewMode === 'tabs' && slotId === activeUtilSlot
        const isPanoSideUtil = isPanoUtil && utilViewMode === 'tabs' && slotId !== activeUtilSlot

        const isPanoRow3 = isPanoActive && ROW3_SLOTS.includes(slotId as Row3SlotId)
        const isPanoMainRow3 = isPanoRow3 && row3ViewMode === 'accordion' && slotId === activeRow3Slot
        const isPanoSideRow3 = isPanoRow3 && row3ViewMode === 'accordion' && slotId !== activeRow3Slot

        const isCompactAccordionSide = isPanoSideRow1 || isPanoSideUtil || isPanoSideRow3

        const isDeck1FocusMain = isDeck1 && stageViewMode === 'focus' && FOCUS_TOOL_SLOTS.includes(slotId as FocusToolSlotId)
        const isDeck1Ai = isDeck1 && stageViewMode !== 'focus' && AI_STAGE_SLOTS.includes(slotId as NativeSlotId)
        const isDeck1Util = isDeck1 && stageViewMode !== 'focus' && UTIL_SLOTS.includes(slotId as UtilSlotId)
        const githubWebEnabled = Boolean(webNavState.githubHome?.webEnabled)
        const isMountedWeb =
          isEmbeddedWeb && rect.w >= 280 && hasValidWeb && (slotId !== 'githubHome' || githubWebEnabled)
        const isDeck2Switch =
          mode === 'deck' &&
          preset === 'default' &&
          focus === null &&
          deck === 2 &&
          slotId !== 'command' &&
          DECK_SLOTS[2].includes(slotId)

        const contextualPills = buildSlotContextualTicker(slotId, {
          repos,
          projects,
          board,
          intel,
          obsidianVaults,
          dockMap,
          slotRepoBindings,
          radarSettings,
          webUrls,
          bridgePort
        })
        const snapshotUrl = isNative ? slotSnapshots[slotId as NativeSlotId] : undefined

        const expandInRowAccordion = (): void => {
          if (isPanoRow1) void window.starbridge.setRow1Slot(slotId as Row1SlotId)
          else if (isPanoUtil) void window.starbridge.setUtilSlot(slotId as UtilSlotId)
          else if (isPanoRow3) void window.starbridge.setRow3Slot(slotId as Row3SlotId)
        }

        const handleTickerPillClick = (pill: SlotContextualPill, e: React.MouseEvent): void => {
          e.stopPropagation()
          if (pill.kind === 'git' && pill.repoPath) {
            setGitModalRepoPath(pill.repoPath)
          } else if (pill.kind === 'task' && pill.taskId) {
            setActiveTaskEntryId(pill.taskId)
          } else if (pill.kind === 'note' && pill.vaultName && pill.noteRelPath) {
            void window.starbridge.openObsidianNote(pill.vaultName, pill.noteRelPath)
          } else if (pill.kind === 'url' && pill.url) {
            void window.starbridge.openPathExternal(pill.url)
          } else if (isCompactAccordionSide) {
            expandInRowAccordion()
          }
        }

        const ledClass = isCopilotMirrorSlot
          ? 'ok'
          : !isNative
            ? hasValidWeb || slotId === 'xList' || slotId === 'trending' || slotId === 'radar' || slotId === 'githubHome'
              ? 'ok'
              : 'info'
            : dock?.status === 'docked' || dock?.status === 'portal' || dock?.status === 'popout'
              ? 'ok'
              : dock?.status === 'overflow' || dock?.status === 'free' || dock?.status === 'maximized'
                ? 'warn'
                : 'fail'

        const boxClasses = [
          'hud-box',
          dock?.status === 'docked' ? 'slot-docked' : '',
          isPortal ? 'slot-portal' : '',
          isCompactAccordionSide ? 'slot-accordion-side' : '',
          isPanoMainRow1 || isPanoMainUtil || isPanoMainRow3 ? 'slot-accordion-main' : '',
          isFocused || isPopout ? 'slot-focused' : '',
          isMagnetHot ? 'magnet-hot' : '',
          isSwapHot ? 'magnet-swap' : isMagnetHot ? 'magnet-return' : ''
        ]
          .filter(Boolean)
          .join(' ')

        const shortSlotTitle =
          isPanoRow1
            ? ROW1_SHORT_LABELS[slotId as Row1SlotId]
            : isDeck1Util || isPanoUtil
              ? rect.w < 310 && slotId === 'githubDesktop'
                ? 'Desktop'
                : UTIL_SHORT_LABELS[slotId as UtilSlotId]
              : isPanoRow3
                ? ROW3_SHORT_LABELS[slotId as Row3SlotId]
                : SLOT_LABELS[slotId]

        return (
          <section
            key={slotId}
            data-slot-id={slotId}
            className={boxClasses}
            style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
          >
            {theme === 'cyber-mech' && rect.w >= 460 && (
              <span className="cad-dim-badge" aria-hidden="true">
                MECH · {Math.round(rect.w)}×{Math.round(rect.h)}
              </span>
            )}

            <div
              className="slot-header"
              onClick={() => {
                if (isCompactAccordionSide) expandInRowAccordion()
              }}
              onDoubleClick={() => {
                if (isPopout) void window.starbridge.popoutPortal(null)
                else if (isPortal && !isCompactAccordionSide) void window.starbridge.popoutPortal(slotId as NativeSlotId)
                else void window.starbridge.toggleFocus(slotId)
              }}
              title={
                isCompactAccordionSide
                  ? `单击立即在本排放大「${SLOT_LABELS[slotId]}」为主阅读框，其余同排框自动收为动态小卡`
                  : isPortal
                    ? '单击画面或点「交互」弹出隔离 1:1 实窗，双击可全舞台聚焦'
                    : '双击全舞台聚焦 / Ctrl+Alt+End 随时缩回星桥'
              }
            >
              <div className="slot-title-group">
                <span className={`led ${ledClass}`} />
                {isPanoMainRow1 ? (
                  <div className="stage-switcher">
                    {ROW1_SLOTS.map((r1Id) => (
                      <button
                        key={r1Id}
                        className={`stage-pill-tab ${r1Id === slotId ? 'active' : ''}`}
                        title={`第一排手风琴切换主框：${SLOT_LABELS[r1Id]}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.starbridge.setRow1Slot(r1Id)
                        }}
                      >
                        {ROW1_SHORT_LABELS[r1Id]}
                      </button>
                    ))}
                  </div>
                ) : isDeck1Ai && stageViewMode === 'tabs' ? (
                  <div className="stage-switcher">
                    {AI_STAGE_SLOTS.map((sid) => (
                      <button
                        key={sid}
                        className={`stage-pill-tab ${sid === slotId ? 'active' : ''}`}
                        onClick={() => void window.starbridge.setStageSlot(1, sid)}
                      >
                        {SLOT_LABELS[sid]}
                      </button>
                    ))}
                  </div>
                ) : (isDeck1Util && utilViewMode === 'tabs') || isPanoMainUtil ? (
                  <div className="stage-switcher">
                    {UTIL_SLOTS.map((uid) => (
                      <button
                        key={uid}
                        className={`stage-pill-tab ${uid === slotId ? 'active' : ''}`}
                        title={`第二排手风琴切换主框：${SLOT_LABELS[uid]}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.starbridge.setUtilSlot(uid)
                        }}
                      >
                        {UTIL_SHORT_LABELS[uid]}
                      </button>
                    ))}
                  </div>
                ) : isPanoMainRow3 ? (
                  <div className="stage-switcher">
                    {ROW3_SLOTS.map((r3Id) => (
                      <button
                        key={r3Id}
                        className={`stage-pill-tab ${r3Id === slotId ? 'active' : ''}`}
                        title={`第三排手风琴切换主框：${SLOT_LABELS[r3Id]}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.starbridge.setRow3Slot(r3Id)
                        }}
                      >
                        {ROW3_SHORT_LABELS[r3Id]}
                      </button>
                    ))}
                  </div>
                ) : isDeck2Switch && stageViewMode === 'tabs' ? (
                  <div className="stage-switcher">
                    {DECK_SLOTS[2].map((sid) => (
                      <button
                        key={sid}
                        className={`stage-pill-tab ${sid === slotId ? 'active' : ''}`}
                        onClick={() => void window.starbridge.setStageSlot(2, sid)}
                      >
                        {SLOT_LABELS[sid]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="slot-name">
                    {isCopilotMirrorSlot
                      ? '🔗 总控实时联动副驾 · 全工作流流动镜 & 中英同声翻译'
                      : isCompactAccordionSide
                        ? shortSlotTitle
                        : SLOT_LABELS[slotId]}
                  </span>
                )}
              </div>

              {/* 11 框各自独立的上下文强关联滚动提醒条（零跨框重复，悬停暂停，点击直达对应工单/仓库/笔记/原文） */}
              {contextualPills.length > 0 && rect.w >= 185 && (
                <div
                  className={`slot-git-ticker ${isCompactAccordionSide ? 'compact-ticker' : ''}`}
                  onDoubleClick={(e) => e.stopPropagation()}
                  title={`本框专属动态提醒（共 ${contextualPills.length} 条，悬停暂停，点击直达对应事项）`}
                >
                  <div className="slot-git-track">
                    {[...contextualPills, ...contextualPills].map((pill, idx) => (
                      <button
                        key={`${pill.id}-${idx}`}
                        className={`slot-git-pill tone-${pill.tone}`}
                        tabIndex={-1}
                        onClick={(e) => handleTickerPillClick(pill, e)}
                      >
                        <span>{pill.text}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="slot-actions" onClick={(e) => e.stopPropagation()}>
                {isCompactAccordionSide ? (
                  <>
                    {slotId === 'obsidian' && obsidianVaults.length > 0 && (
                      <button
                        className="mini-btn accent"
                        title="打开智能入库判断舱：支持 PDF/Word/PPT/Excel (5070Ti Docling 提纯) 或剪贴板自动查重推荐落库并顺手同步云端"
                        onClick={() =>
                          openIngestAdvisor({
                            title: '',
                            url: 'local://docling',
                            source: 'RTX 5070 Ti Docling 文档提纯',
                            markdownBody: ''
                          })
                        }
                      >
                        📄 Docling入库
                      </button>
                    )}
                    <button
                      className="mini-btn accent"
                      title={`在本排将「${SLOT_LABELS[slotId]}」放大为主阅读窗`}
                      onClick={expandInRowAccordion}
                    >
                      放大
                    </button>
                  </>
                ) : (
                  <>
                    {(isPanoMainRow1 || (isPanoRow1 && row1ViewMode === 'split')) && (
                      <button
                        className={`mini-btn ${row1ViewMode === 'split' ? 'accent' : ''}`}
                        title={
                          row1ViewMode === 'accordion'
                            ? '切换第一排为四格均分并排'
                            : '切回第一排手风琴主次点击放大模式'
                        }
                        onClick={() =>
                          void window.starbridge.setRow1ViewMode(row1ViewMode === 'accordion' ? 'split' : 'accordion')
                        }
                      >
                        {row1ViewMode === 'accordion' ? '平铺' : '主次'}
                      </button>
                    )}
                    {isDeck1FocusMain && (
                      <>
                        <button
                          className="mini-btn"
                          title="切至 6 窗高密度总览（豆包+Gemini并排 + 底部三合一工具舱）"
                          onClick={() => {
                            void window.starbridge.setUtilViewMode('split')
                            void window.starbridge.setStageViewMode('split')
                          }}
                        >
                          6窗总览
                        </button>
                        <button
                          className="mini-btn"
                          title="切至上下分格（上方 AI + 下方工具舱 + 右侧固定栏）"
                          onClick={() => void window.starbridge.setStageViewMode('tabs')}
                        >
                          上下分格
                        </button>
                      </>
                    )}
                    {isDeck1Ai && (
                      <>
                        <button
                          className="mini-btn"
                          onClick={() => void window.starbridge.setStageViewMode('focus')}
                        >
                          宽窗
                        </button>
                        <button
                          className={`mini-btn ${stageViewMode === 'split' ? 'accent' : ''}`}
                          onClick={() =>
                            void window.starbridge.setStageViewMode(stageViewMode === 'tabs' ? 'split' : 'tabs')
                          }
                        >
                          {stageViewMode === 'tabs' ? '并排' : '大格'}
                        </button>
                      </>
                    )}
                    {(isDeck1Util || isPanoMainUtil || (isPanoUtil && utilViewMode === 'split')) && (
                      <>
                        <button
                          className={`mini-btn ${utilViewMode === 'split' ? 'accent' : ''}`}
                          title={
                            utilViewMode === 'tabs'
                              ? '切换第二排为三等分并排模式'
                              : '切回第二排手风琴主次点击放大模式'
                          }
                          onClick={() =>
                            void window.starbridge.setUtilViewMode(utilViewMode === 'tabs' ? 'split' : 'tabs')
                          }
                        >
                          {utilViewMode === 'tabs' ? '平铺' : '主次'}
                        </button>
                        {isPanoUtil && (
                          <button
                            className={`mini-btn ${isRow2TallEmbedded ? 'accent' : ''}`}
                            title="一键将第二排扩高至 ~700px（也可拖拽排间分隔线），让 GitHub Desktop 与飞书 1:1 原生直嵌免弹起"
                            onClick={toggleRow2TallEmbed}
                          >
                            {isRow2TallEmbedded ? '↕ 恢复均排' : '↕ 二排直嵌'}
                          </button>
                        )}
                      </>
                    )}
                    {(isPanoMainRow3 || (isPanoRow3 && row3ViewMode === 'split')) && (
                      <button
                        className={`mini-btn ${row3ViewMode === 'split' ? 'accent' : ''}`}
                        title={
                          row3ViewMode === 'accordion'
                            ? '切换第三排为三宽栏并排'
                            : '切回第三排手风琴主次点击放大模式'
                        }
                        onClick={() =>
                          void window.starbridge.setRow3ViewMode(row3ViewMode === 'accordion' ? 'split' : 'accordion')
                        }
                      >
                        {row3ViewMode === 'accordion' ? '平铺' : '主次'}
                      </button>
                    )}
                    {isDeck2Switch && (
                      <button
                        className="mini-btn"
                        onClick={() =>
                          void window.starbridge.setStageViewMode(stageViewMode === 'tabs' ? 'split' : 'tabs')
                        }
                      >
                        {stageViewMode === 'tabs' ? '并排' : '大格'}
                      </button>
                    )}
                    {GIT_TICKER_SLOTS.has(slotId) && repos.length > 0 && (
                      <button
                        className={`mini-btn ${(slotRepoBindings[slotId as NativeSlotId]?.length ?? 0) > 0 ? 'accent' : ''}`}
                        title="为此窗口显式指定关联的 GitHub 仓库"
                        onClick={() => setRepoBindingSlot(slotId as NativeSlotId)}
                      >
                        📌
                        {(slotRepoBindings[slotId as NativeSlotId]?.length ?? 0) > 0
                          ? slotRepoBindings[slotId as NativeSlotId]!.length
                          : rect.w >= 420
                            ? '绑库'
                            : ''}
                      </button>
                    )}
                    {slotId === 'obsidian' && obsidianVaults.length > 0 && (
                      <>
                        <button
                          className="mini-btn accent"
                          title="打开智能入库判断舱：支持 PDF/Word/PPT/Excel (5070Ti Docling 提纯) 或剪贴板自动查重推荐落库并顺手同步云端"
                          onClick={() =>
                            openIngestAdvisor({
                              title: '',
                              url: 'local://docling',
                              source: 'RTX 5070 Ti Docling 文档提纯',
                              markdownBody: ''
                            })
                          }
                        >
                          📄 Docling入库
                        </button>
                        <select
                          className="hud-select"
                          defaultValue=""
                          title="一键切换 Obsidian 知识库"
                          onChange={(e) => {
                            if (e.target.value) {
                              void window.starbridge.openObsidianVault(e.target.value)
                              flashToast(`正在切到 Obsidian 库：${e.target.value}`)
                              e.target.value = ''
                            }
                          }}
                        >
                          <option value="">切库 ▾</option>
                          {obsidianVaults.map((v) => (
                            <option key={v.path} value={v.name}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                    {isCopilotMirrorSlot && (
                      <button
                        className="mini-btn accent"
                        title="返回三排全景舰桥视图"
                        onClick={() => {
                          void window.starbridge.setPreset('default')
                          void window.starbridge.setModeOverride('panorama')
                        }}
                      >
                        ↩ 回全景
                      </button>
                    )}
                    {slotId === 'feishuMinutes' && !isPanoSideUtil && !isCopilotMirrorSlot && (
                      <>
                        <button
                          className="mini-btn accent"
                          title="进入「🔗 总控联动」大屏：左侧固定反重力总控，右侧同屏查看工作流流动镜与中英同声翻译"
                          onClick={() => void window.starbridge.setPreset('meeting')}
                        >
                          🔗 总控联动
                        </button>
                        <button
                          className={`mini-btn ${minutesStudioOpen || dock?.status === 'missing' ? 'accent' : ''}`}
                          title="切换内置 RTX 5070 Ti 本地无限语音转写舱（自动让位/恢复原生飞书窗口）"
                          onClick={() => handleToggleWhisperStudio()}
                        >
                          {minutesStudioOpen ? '🎙 切回飞书' : '⚡ 本地Whisper'}
                        </button>
                      </>
                    )}
                    {slotId === 'githubHome' && (
                      <>
                        {hasValidWeb && (
                          <button
                            className={`mini-btn ${githubWebEnabled ? 'accent' : ''}`}
                            onClick={() => void window.starbridge.navWebSlot('githubHome', 'toggle-web')}
                          >
                            {githubWebEnabled ? '📋 仓库卡' : '🌐 网页'}
                          </button>
                        )}
                        {!githubWebEnabled && (
                          <>
                            <button className="mini-btn" onClick={() => void window.starbridge.refreshProjects()}>
                              刷新
                            </button>
                            {hasValidWeb && (
                              <button
                                className="mini-btn"
                                onClick={() => void window.starbridge.openPathExternal(webUrl)}
                              >
                                ↗
                              </button>
                            )}
                          </>
                        )}
                      </>
                    )}
                    {isMountedWeb && (
                      <>
                        <button
                          className={`mini-btn ${webNavState[slotId]?.smartTint ? 'accent' : ''}`}
                          title="一键切换此网页的智能防刺眼深色融色滤镜"
                          onClick={() => void window.starbridge.navWebSlot(slotId, 'toggle-tint')}
                        >
                          🎨
                        </button>
                        <button
                          className="mini-btn"
                          disabled={!webNavState[slotId]?.canGoBack}
                          onClick={() => void window.starbridge.navWebSlot(slotId, 'back')}
                        >
                          ←
                        </button>
                        <button
                          className="mini-btn"
                          disabled={!webNavState[slotId]?.canGoForward}
                          onClick={() => void window.starbridge.navWebSlot(slotId, 'forward')}
                        >
                          →
                        </button>
                        <button
                          className="mini-btn"
                          onClick={() => void window.starbridge.navWebSlot(slotId, 'zoom-out')}
                        >
                          -
                        </button>
                        <button
                          className="mini-btn"
                          onClick={() => void window.starbridge.navWebSlot(slotId, 'zoom-reset')}
                        >
                          {Math.round((webNavState[slotId]?.zoomFactor ?? 1) * 100)}%
                        </button>
                        <button
                          className="mini-btn"
                          onClick={() => void window.starbridge.navWebSlot(slotId, 'zoom-in')}
                        >
                          +
                        </button>
                        <button
                          className="mini-btn"
                          onClick={() => void window.starbridge.navWebSlot(slotId, 'reload')}
                        >
                          ↻
                        </button>
                        <button
                          className="mini-btn"
                          onClick={() =>
                            void window.starbridge.openPathExternal(webNavState[slotId]?.currentUrl || webUrl)
                          }
                        >
                          ↗
                        </button>
                      </>
                    )}
                    {(slotId === 'trending' || slotId === 'radar') && (
                      <button className="mini-btn" onClick={() => void window.starbridge.refreshIntel()}>
                        刷新
                      </button>
                    )}
                    {isNative && !isCopilotMirrorSlot && dock?.status === 'missing' && (
                      <button
                        className="mini-btn accent"
                        onClick={() => void window.starbridge.launchSlot(slotId as NativeSlotId)}
                      >
                        启动
                      </button>
                    )}
                    {isNative && !isCopilotMirrorSlot && isPortal && (
                      <button
                        className="mini-btn accent"
                        onClick={() => void window.starbridge.popoutPortal(slotId as NativeSlotId)}
                      >
                        交互
                      </button>
                    )}
                    {isNative && !isCopilotMirrorSlot && isPopout && (
                      <button
                        className="mini-btn accent"
                        onClick={() => void window.starbridge.popoutPortal(null)}
                      >
                        缩回
                      </button>
                    )}
                    {isNative && !isCopilotMirrorSlot && (dock?.status === 'free' || dock?.status === 'maximized') && (
                      <button
                        className="mini-btn accent"
                        onClick={() => void window.starbridge.snapSlotBack(slotId as NativeSlotId)}
                      >
                        🧲 吸回
                      </button>
                    )}
                    {isNative && !isCopilotMirrorSlot && dock && (dock.status === 'docked' || dock.status === 'overflow') && (
                      <>
                        <button
                          className="mini-btn"
                          onClick={() => void window.starbridge.focusSlot(slotId as NativeSlotId)}
                        >
                          聚焦
                        </button>
                        {!(isDeck1Util && utilViewMode === 'split') && (
                          <button
                            className="mini-btn"
                            onClick={() => void window.starbridge.detachSlot(slotId as NativeSlotId)}
                          >
                            脱壳
                          </button>
                        )}
                      </>
                    )}
                    <button
                      className="mini-btn"
                      title={isFocused || isPopout ? '还原回星桥网格 (Esc / Ctrl+Alt+End)' : '全舞台独享放大 (1:1 满血容纳)'}
                      onClick={() => {
                        if (isPopout) void window.starbridge.popoutPortal(null)
                        else if (isFocused) void window.starbridge.toggleFocus(null)
                        else void window.starbridge.toggleFocus(slotId)
                      }}
                    >
                      {isFocused || isPopout ? '还原' : '⤢'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {isCopilotMirrorSlot ? (
              <CopilotFlowMirror />
            ) : slotId === 'xList' || slotId === 'trending' || slotId === 'radar' ? (
              <KnowledgeHubPanel
                slotId={slotId}
                width={rect.w}
                height={rect.h}
                isCompactSide={isPanoSideRow3}
              />
            ) : slotId === 'githubHome' && !githubWebEnabled ? (
              renderMajorReposHub(rect.w)
            ) : isPanoSideRow1 && slotId === 'feishuWiki' ? (
              <div
                className="slot-body portal-stage compact-accordion-card"
                onClick={() => void window.starbridge.setRow1Slot('feishuWiki')}
                title="单击立即在第一排放大飞书知识库至 931px 宽幅完整阅读"
              >
                <div className="portal-rich-overlay full-card">
                  <div className="portal-rich-head">
                    <span>📘 飞书知识库</span>
                    <span className="compact-expand-cta">放大 ⤢</span>
                  </div>
                  <div className="feishu-quick-body">
                    <div className="feishu-quick-desc">
                      {hasValidWeb
                        ? '持久登录态已就绪，点击此卡片即可在第一排展开 931px 宽窗阅读知识库文档与多维表。'
                        : '点击放大或在「⚙ 配置」填入飞书知识库链接。'}
                    </div>
                    <button
                      className="hud-btn primary"
                      style={{ width: '100%' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        void window.starbridge.setRow1Slot('feishuWiki')
                      }}
                    >
                      ⇄ 展开 931px 知识库主视野
                    </button>
                  </div>
                </div>
              </div>
            ) : isEmbeddedWeb ? (
              <div className="slot-body docked-bg">
                {webNavState[slotId]?.error ? (
                  <>
                    <div style={{ color: 'var(--warn)', fontWeight: 600 }}>
                      ⚠ 网页加载异常：{webNavState[slotId]?.error}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{webUrl}</div>
                    <button
                      className="hud-btn primary"
                      onClick={() => void window.starbridge.navWebSlot(slotId, 'reload')}
                    >
                      ↻ 重新加载网页
                    </button>
                  </>
                ) : (
                  <>
                    <div style={{ color: 'var(--accent)' }}>网页视图已挂载（独立持久登录会话 · 智能融色）</div>
                    <div style={{ fontSize: 10 }}>{webNavState[slotId]?.currentUrl || webUrl}</div>
                  </>
                )}
              </div>
            ) : slotId === 'feishuMinutes' &&
                !isPanoSideUtil &&
                (minutesStudioOpen || dock?.status === 'missing') ? (
              <div className="slot-body portal-stage">
                <div className="portal-rich-overlay full-card">
                  <div className="portal-rich-head">
                    <span>🎙 5070Ti 本地无限语音转写舱 (faster-whisper CUDA)</span>
                    {dock && dock.status !== 'missing' && (
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => handleToggleWhisperStudio(false)}
                      >
                        🎙 恢复飞书实窗
                      </button>
                    )}
                  </div>
                  {renderWhisperStudio()}
                </div>
              </div>
            ) : isPortal ||
                isPanoSideRow1 ||
                (dock?.status === 'missing' &&
                  (slotId === 'githubDesktop' || isPanoSideUtil || isPanoSideRow1)) ? (
              /* 三排手风琴零黑屏高对比度实时活卡（豆包 / Gemini / Obsidian / GitHub Desktop / 飞书妙记） */
              <div
                className="slot-body portal-stage"
                onClick={() => {
                  if (isCompactAccordionSide) {
                    expandInRowAccordion()
                  } else if (dock?.status === 'missing') {
                    void window.starbridge.launchSlot(slotId as NativeSlotId)
                  } else {
                    void window.starbridge.popoutPortal(slotId as NativeSlotId)
                  }
                }}
                title={
                  isCompactAccordionSide
                    ? `单击卡片即可在本排将「${SLOT_LABELS[slotId]}」放大为主阅读大框`
                    : '单击空白处弹起 1:1 实窗交互'
                }
              >
                {snapshotUrl && slotId !== 'githubDesktop' && !isPanoSideRow1 && (
                  <img
                    src={snapshotUrl}
                    alt={`${SLOT_LABELS[slotId]} 预览快照`}
                    className="portal-snapshot-img"
                  />
                )}

                {(slotId === 'doubao' || slotId === 'gemini') && (
                  <div className="portal-rich-overlay full-card">
                    <div className="portal-rich-head">
                      <span>{slotId === 'doubao' ? '💬 豆包引擎舱' : '💎 Gemini 审稿舱'}</span>
                      <span className="compact-expand-cta">放大 ⤢</span>
                    </div>
                    <div className="portal-notes-list">
                      <div className="feishu-quick-desc">
                        {dock && dock.status !== 'missing'
                          ? `🟢 已在后台保活待命，单击卡片即刻展开 931px 1:1 原生对话窗。`
                          : `⚪ 尚未启动，单击展开主框或点下方按钮一键拉起。`}
                      </div>
                      {board
                        .filter((b) =>
                          `${b.to} ${b.from}`.toLowerCase().includes(slotId === 'doubao' ? '豆包' : 'gemini')
                        )
                        .slice(0, 3)
                        .map((b) => (
                          <div
                            key={b.id}
                            className="portal-note-row"
                            onClick={(e) => {
                              e.stopPropagation()
                              setActiveTaskEntryId(b.id)
                            }}
                          >
                            [{BOARD_STATUS_LABELS[b.status]}] {b.title ?? b.text.slice(0, 22)}
                          </div>
                        ))}
                      <button
                        className="hud-btn primary"
                        style={{ width: '100%', marginTop: 4 }}
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.starbridge.setRow1Slot(slotId as Row1SlotId)
                        }}
                      >
                        ⇄ 展开 {SLOT_LABELS[slotId]} 931px 主窗
                      </button>
                    </div>
                  </div>
                )}

                {slotId === 'obsidian' && activeObsVault && (
                  <div
                    className="portal-rich-overlay full-card"
                    onClick={() => {
                      if (isPanoSideUtil) void window.starbridge.setUtilSlot('obsidian')
                    }}
                  >
                    <div className="portal-rich-head">
                      <span>📚 {activeObsVault.name} ({obsidianVaults.length}库)</span>
                      <button
                        className="mini-btn accent"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (isPanoSideUtil) {
                            void window.starbridge.setUtilSlot('obsidian')
                          } else {
                            void window.starbridge.toggleFocus('obsidian')
                          }
                        }}
                      >
                        {isPanoSideUtil ? '⇄ 放大主读' : '⤢ 全舞台满血'}
                      </button>
                    </div>
                    <div className="portal-notes-list">
                      {(activeObsVault.recentNotes ?? []).slice(0, 8).map((note) => (
                        <button
                          key={note.fullPath}
                          className="portal-note-row"
                          title={`在 Obsidian「${activeObsVault.name}」库中打开：${note.relPath}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            void window.starbridge.openObsidianNote(activeObsVault.name, note.relPath)
                            flashToast(`📚 正在 Obsidian 中打开：${note.name}`)
                          }}
                        >
                          <span>📄 {note.name}</span>
                        </button>
                      ))}
                      {(!activeObsVault.recentNotes || activeObsVault.recentNotes.length === 0) && (
                        <div className="portal-note-empty">点击卡片展开 1079px 宽窗查看完整笔记与关系图谱</div>
                      )}
                    </div>
                  </div>
                )}

                {slotId === 'githubDesktop' && (
                  <div
                    className="portal-rich-overlay full-card"
                    onClick={() => {
                      if (isPanoSideUtil) void window.starbridge.setUtilSlot('githubDesktop')
                    }}
                  >
                    <div className="portal-rich-head">
                      <span>🔀 本地 5 仓变更实况</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {isPanoSideUtil && (
                          <button
                            className="mini-btn accent"
                            onClick={(e) => {
                              e.stopPropagation()
                              void window.starbridge.setUtilSlot('githubDesktop')
                            }}
                          >
                            ⇄ 放大
                          </button>
                        )}
                        <button
                          className="mini-btn accent"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (dock?.status === 'missing') {
                              void window.starbridge.launchSlot('githubDesktop')
                            } else {
                              void window.starbridge.popoutPortal('githubDesktop')
                            }
                          }}
                        >
                          {dock?.status === 'missing' ? '🚀 启动' : '🎯 弹起 Diff'}
                        </button>
                      </div>
                    </div>
                    <div className={`portal-notes-list ${rect.w >= 680 ? 'two-col-repos' : ''}`}>
                      {repos.map((r) => {
                        const info = formatRepoAlert(r)
                        const filesPreview =
                          r.changedFiles && r.changedFiles.length > 0
                            ? r.changedFiles.slice(0, 3).join(', ')
                            : r.lastCommit?.subject || ''
                        return (
                          <div key={r.path} className="ghd-live-row" onClick={(e) => e.stopPropagation()}>
                            <div className="ghd-live-top">
                              <strong className="ghd-live-name" title={r.path}>
                                {r.name}
                              </strong>
                              <span className={`slot-git-pill tone-${info.tone}`}>
                                {r.changes === 0 && r.ahead === 0 && r.behind === 0
                                  ? '✓已同步'
                                  : [
                                      r.behind > 0 ? `${r.behind}待拉` : '',
                                      r.changes > 0 ? `${r.changes}待存` : '',
                                      r.ahead > 0 ? `${r.ahead}待传` : ''
                                    ]
                                      .filter(Boolean)
                                      .join('·')}
                              </span>
                            </div>
                            {filesPreview && (
                              <div className="ghd-live-files" title={filesPreview}>
                                {filesPreview}
                              </div>
                            )}
                            <div className="ghd-live-btns">
                              <button
                                className="mini-btn"
                                onClick={() => {
                                  void window.starbridge.openRepoInDesktop(r.path)
                                }}
                              >
                                🖥 看差异
                              </button>
                              <button
                                className="mini-btn accent"
                                onClick={() => setGitModalRepoPath(r.path)}
                              >
                                🧭 中文建议同步
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {slotId === 'feishuMinutes' && (
                  <div
                    className="portal-rich-overlay full-card"
                    onClick={(e) => {
                      if (isPanoSideUtil) {
                        e.stopPropagation()
                        void window.starbridge.setUtilSlot('feishuMinutes')
                      }
                    }}
                  >
                    <div className="portal-rich-head">
                      <span>🎙 {isPanoSideUtil ? '飞书妙记 · 本地Whisper' : '5070Ti 无限转写舱 & 飞书妙记'}</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {!isPanoSideUtil && (
                          <button
                            className={`mini-btn ${minutesStudioOpen ? 'accent' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              setMinutesStudioOpen((v) => !v)
                            }}
                          >
                            {minutesStudioOpen ? '切飞书面板' : '⚡ 切本地转写'}
                          </button>
                        )}
                        <button
                          className="mini-btn accent"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (isPanoSideUtil) {
                              void window.starbridge.setUtilSlot('feishuMinutes')
                            } else {
                              void window.starbridge.toggleFocus('feishuMinutes')
                            }
                          }}
                        >
                          {isPanoSideUtil ? '⇄ 放大主读' : '⤢ 全屏满血'}
                        </button>
                      </div>
                    </div>
                    {!isPanoSideUtil && minutesStudioOpen ? (
                      renderWhisperStudio()
                    ) : (
                      <div className="feishu-quick-body" onClick={(e) => e.stopPropagation()}>
                        <div className="feishu-quick-desc">
                          {isPanoSideUtil
                            ? '点击即可在第二排展开 1079px 本地 5070Ti 无限语音转写舱与飞书妙记双引擎：'
                            : '可点上方「↕ 二排直嵌」原地 1:1 嵌入飞书，或弹起独立实窗交互（点周围空白处即刻缩回）：'}
                        </div>
                        <button
                          className="hud-btn primary"
                          style={{ width: '100%' }}
                          onClick={() => {
                            if (isPanoSideUtil) {
                              void window.starbridge.setUtilSlot('feishuMinutes')
                            } else if (dock?.status === 'missing') {
                              void window.starbridge.launchSlot('feishuMinutes')
                            } else {
                              void window.starbridge.popoutPortal('feishuMinutes')
                            }
                          }}
                        >
                          {isPanoSideUtil
                            ? '⇄ 在第二排展开转写舱'
                            : dock?.status === 'missing'
                              ? '🚀 启动飞书妙记'
                              : '🎯 1:1 弹起飞书实窗交互（带一键缩回）'}
                        </button>
                        <button
                          className="mini-btn accent"
                          style={{ width: '100%' }}
                          onClick={async () => {
                            const res = await window.starbridge.triggerEnsemble('shared-minutes')
                            flashToast(res.detail ?? '已将逐字稿提炼模板派往总控')
                          }}
                        >
                          ⚡ 一键派发逐字稿提炼模板
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="portal-footer-strip">
                  <span>{isCompactAccordionSide ? '👆 单击放大为主窗' : '🎯 弹起 1:1 实窗'}</span>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    {isCompactAccordionSide ? (
                      <button
                        className="mini-btn accent"
                        onClick={(e) => {
                          e.stopPropagation()
                          expandInRowAccordion()
                        }}
                      >
                        ⇄ 本排放大
                      </button>
                    ) : (
                      FOCUS_TOOL_SLOTS.includes(slotId as FocusToolSlotId) && (
                        <button
                          className="mini-btn accent"
                          onClick={(e) => {
                            e.stopPropagation()
                            void window.starbridge.setFocusTool(slotId as FocusToolSlotId)
                          }}
                        >
                          全屏满血
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="slot-body docked-bg">
                {isMagnetHot ? (
                  <div className={`magnet-lock-stage ${isSwapHot ? 'swap' : 'return'}`}>
                    <div className="magnet-ring outer" />
                    <div className="magnet-ring inner" />
                    <div className={`magnet-banner ${isSwapHot ? 'swap' : ''}`}>
                      {isSwapHot && magnet?.draggedSlot
                        ? `⇄ 松手与「${SLOT_LABELS[magnet.draggedSlot]}」互换格位`
                        : '🧲 松手自动磁吸归位'}
                    </div>
                  </div>
                ) : isPopout ? (
                  <>
                    <div style={{ color: 'var(--accent)', fontWeight: 600 }}>实窗交互展开中</div>
                    <div style={{ fontSize: 11, maxWidth: 280 }}>{dock?.detail}</div>
                    <button
                      className="hud-btn primary"
                      onClick={() => void window.starbridge.popoutPortal(null)}
                    >
                      ↩ 缩回自适应视口 (Ctrl+Alt+End)
                    </button>
                  </>
                ) : dock?.status === 'free' || dock?.status === 'maximized' ? (
                  <>
                    <div style={{ color: 'var(--warn)', fontWeight: 600 }}>
                      {dock.status === 'maximized' ? '原生全屏放大中' : '已自由脱壳（独立运行中）'}
                    </div>
                    <div style={{ fontSize: 11, maxWidth: 280 }}>{dock.detail}</div>
                    <button
                      className="hud-btn primary"
                      onClick={() => void window.starbridge.snapSlotBack(slotId as NativeSlotId)}
                    >
                      🧲 磁吸回格位
                    </button>
                  </>
                ) : dock?.status === 'docked' || dock?.status === 'overflow' ? (
                  <>
                    <div style={{ color: 'var(--accent)', fontWeight: 600 }}>原生窗口已吸附到此格位</div>
                    {dock.detail && <div style={{ color: 'var(--warn)', fontSize: 11 }}>{dock.detail}</div>}
                    <button className="hud-btn" onClick={() => void window.starbridge.redockAll()}>
                      重新对齐此格位
                    </button>
                  </>
                ) : (
                  <>
                    <div>{dock?.detail ?? '等待应用启动'}</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="hud-btn primary"
                        onClick={() => void window.starbridge.launchSlot(slotId as NativeSlotId)}
                      >
                        启动 {SLOT_LABELS[slotId]}
                      </button>
                      <button className="hud-btn" onClick={() => void window.starbridge.redockAll()}>
                        扫描吸附
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        )
      })}

      {/* 第 4 项：4K 全景三排磁性分隔线（自由拖拽调宽/调高，双击 0ms 恢复默认黄金比例） */}
      {layout.regions.colSplitterCmd && (
        <div
          className="pano-splitter col-splitter"
          title="左右拖拽调整左侧「反重力 · 总控」列宽（双击恢复默认比例）"
          style={{
            left: layout.regions.colSplitterCmd.x,
            top: layout.regions.colSplitterCmd.y,
            width: layout.regions.colSplitterCmd.w,
            height: layout.regions.colSplitterCmd.h
          }}
          onPointerDown={(e) => startSplitterDrag('colCmd', e)}
          onDoubleClick={() => {
            void window.starbridge.setPanoSplitWeights({ commandWidthFrac: null })
            flashToast('↺ 已恢复左侧总控默认列宽')
          }}
        />
      )}
      {layout.regions.rowSplitter12 && (
        <div
          className="pano-splitter row-splitter"
          title="上下拖拽调整第一排与第二排高度比（双击恢复默认三排比例）"
          style={{
            left: layout.regions.rowSplitter12.x,
            top: layout.regions.rowSplitter12.y,
            width: layout.regions.rowSplitter12.w,
            height: layout.regions.rowSplitter12.h
          }}
          onPointerDown={(e) => startSplitterDrag('row12', e)}
          onDoubleClick={() => {
            void window.starbridge.setPanoSplitWeights({ rowWeights: null })
            flashToast('↺ 已恢复三排默认高度比')
          }}
        />
      )}
      {layout.regions.rowSplitter23 && (
        <div
          className="pano-splitter row-splitter"
          title="上下拖拽调整第二排与第三排高度比（拉高第二排即可 1:1 原生直嵌 GitHub Desktop 与飞书，双击恢复默认）"
          style={{
            left: layout.regions.rowSplitter23.x,
            top: layout.regions.rowSplitter23.y,
            width: layout.regions.rowSplitter23.w,
            height: layout.regions.rowSplitter23.h
          }}
          onPointerDown={(e) => startSplitterDrag('row23', e)}
          onDoubleClick={() => {
            void window.starbridge.setPanoSplitWeights({ rowWeights: null })
            flashToast('↺ 已恢复三排默认高度比')
          }}
        />
      )}

      {/* 第 2 项：本机 RTX 5070 Ti Docling CUDA 文档秒级提纯入库弹窗 */}
      {doclingModalOpen && (
        <div className="modal-backdrop" onClick={() => !doclingBusy && setDoclingModalOpen(false)}>
          <div className="modal-card multi-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="git-modal-head">
              <div>
                <strong style={{ color: 'var(--accent)', fontSize: 13.5 }}>
                  📄 RTX 5070 Ti · Docling CUDA 文档高保真提纯入库
                </strong>
                <div className="git-modal-sub">
                  点击下方任意 Obsidian 知识库，即可选择 PDF / Word / PPT / Excel / 网页秒转结构化 Markdown 归档至该库{' '}
                  <code>00-Inbox/</code>，并点亮深空文献恒星信标！
                </div>
              </div>
              <button
                className="hud-btn"
                disabled={doclingBusy}
                onClick={() => setDoclingModalOpen(false)}
              >
                关闭 (Esc)
              </button>
            </div>

            <div className="multi-vault-list">
              {orderedVaults.map((v, idx) => (
                <div key={v.path} className={`vault-pick-row ${idx === 0 ? 'preferred' : ''}`}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                      📚 {v.name} {idx === 0 ? <span className="ticker-badge">推荐首选</span> : null}
                    </div>
                    <div className="vault-pick-path">{v.path}</div>
                  </div>
                  <button
                    className="hud-btn primary"
                    disabled={doclingBusy}
                    onClick={async () => {
                      setDoclingBusy(true)
                      try {
                        try {
                          localStorage.setItem(LAST_VAULT_STORAGE_KEY, v.path)
                          setLastVaultPath(v.path)
                        } catch {
                          // ignore
                        }
                        const res = await window.starbridge.pickAndIngestDocling(v.path)
                        if (res.ok) {
                          flashToast(res.detail || '✓ 已将逐字稿同时派发给豆包与 Gemini 提炼纪要')
                          setDoclingModalOpen(false)
                        } else if (res.detail !== '已取消选择') {
                          flashToast(res.detail || '✓ 已将逐字稿同时派发给豆包与 Gemini 提炼纪要')
                        }
                      } finally {
                        setDoclingBusy(false)
                      }
                    }}
                  >
                    {doclingBusy ? '⚡ GPU提纯中...' : `📂 选文档存入「${v.name}」`}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 方案 α：底部 44px 极简「星桥工具快切带」（1 点 0ms 顶替满血大窗，告别邮票窗） */}
      {layout.regions.focusDockStrip && (
        <nav
          className="focus-dock-strip"
          aria-label="宽窗焦点工具快切带"
          style={{
            left: layout.regions.focusDockStrip.x,
            top: layout.regions.focusDockStrip.y,
            width: layout.regions.focusDockStrip.w,
            height: layout.regions.focusDockStrip.h
          }}
        >
          <div className="focus-dock-tools">
            {FOCUS_TOOL_SLOTS.map((tid, idx) => {
              const info = dockMap[tid]
              const isAct = activeFocusTool === tid
              const led =
                info?.status === 'docked' || info?.status === 'hidden' || info?.status === 'portal'
                  ? 'ok'
                  : info?.status === 'free' || info?.status === 'maximized' || info?.status === 'overflow'
                    ? 'warn'
                    : 'fail'
              return (
                <button
                  key={tid}
                  className={`focus-tool-pill ${isAct ? 'active' : ''}`}
                  title={`点击 0ms 切至满血大窗（全局 Alt+Shift+${idx + 1}）`}
                  onClick={() => void window.starbridge.setFocusTool(tid)}
                >
                  <span className={`led ${led}`} />
                  <span>{FOCUS_TOOL_LABELS[tid]}</span>
                  <kbd>{idx + 1}</kbd>
                </button>
              )
            })}
          </div>
          <div className="focus-dock-modes">
            <button
              className="mini-btn accent"
              title="当前：宽窗可读焦点流（全部工具 1:1 满血原生大窗）"
              onClick={() => void window.starbridge.setStageViewMode('focus')}
            >
              宽窗焦点
            </button>
            <button
              className="mini-btn"
              title="1 键切至高密度 6 窗总览（豆包+Gemini 并排 + 底部三合一工具舱）"
              onClick={() => {
                void window.starbridge.setUtilViewMode('split')
                void window.starbridge.setStageViewMode('split')
              }}
            >
              6窗总览
            </button>
            <button
              className="mini-btn"
              title="1 键切至上下双区（上方 AI + 下方工具舱 + 右侧固定栏）"
              onClick={() => void window.starbridge.setStageViewMode('tabs')}
            >
              上下分格
            </button>
          </div>
        </nav>
      )}

      {/* 弹窗 1：多 Obsidian 知识库确认选单（你拥有多个 Obsidian 库，每次保存明确确认目标库并记忆上次选择） */}
      {vaultPickerIntel && (
        <div className="modal-backdrop" onClick={() => setVaultPickerIntel(null)}>
          <div className="modal-card multi-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="git-modal-head">
              <div>
                <strong style={{ color: 'var(--accent)', fontSize: 13.5 }}>
                  📥 选择要存入哪个 Obsidian 知识库（共识别 {orderedVaults.length} 个库）
                </strong>
                <div className="git-modal-sub">
                  情报：{vaultPickerIntel.title} · 自动写入目标库的 <code>00-Inbox/</code>（无则建{' '}
                  <code>StarBridge-Inbox/</code>）
                </div>
              </div>
              <button className="hud-btn" onClick={() => setVaultPickerIntel(null)}>
                关闭 (Esc)
              </button>
            </div>

            {orderedVaults.length === 0 ? (
              <div style={{ color: 'var(--warn)', fontSize: 12 }}>
                未在本机检测到已注册的 Obsidian 知识库，请先打开一次 Obsidian。
              </div>
            ) : (
              <div className="multi-vault-list">
                {orderedVaults.map((v, idx) => {
                  const isPreferred =
                    idx === 0 &&
                    Boolean(
                      (lastVaultPath && v.path.toLowerCase() === lastVaultPath.toLowerCase()) ||
                        (activeObsVault && v.path.toLowerCase() === activeObsVault.path.toLowerCase())
                    )
                  const saveNow = async (openAfter: boolean): Promise<void> => {
                    const item = vaultPickerIntel
                    setLastVaultPath(v.path)
                    try {
                      localStorage.setItem(LAST_VAULT_STORAGE_KEY, v.path)
                    } catch {
                      // ignore
                    }
                    const res = await window.starbridge.saveIntelToObsidian({
                      title: item.title,
                      url: item.url,
                      source: SOURCE_LABELS[item.source] || item.source,
                      summary: item.summary,
                      meta: item.meta,
                      score: item.score,
                      vaultPath: v.path
                    })
                    setVaultPickerIntel(null)
                    flashToast(res.detail || '✓ 已将逐字稿同时派发给豆包与 Gemini 提炼纪要')
                    if (res.ok && openAfter && res.obsidianUri) {
                      void window.starbridge.openPathExternal(res.obsidianUri)
                    }
                  }

                  return (
                    <div key={v.path} className={`vault-pick-row ${isPreferred ? 'preferred' : ''}`}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong>📚 {v.name}</strong>
                          {isPreferred && <span className="ticker-badge">上次使用 / 当前激活</span>}
                        </div>
                        <div className="vault-pick-path">{v.path}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                        <button className="hud-btn primary" onClick={() => void saveNow(false)}>
                          📥 存入此库
                        </button>
                        <button
                          className="hud-btn"
                          title="存入后立即在 Obsidian 内打开该笔记"
                          onClick={() => void saveNow(true)}
                        >
                          存入并打开 ↗
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 弹窗 2：情报派发解读 —— 显式确认关联哪个 GitHub 仓库 + 派给哪个 AI（严防多仓库串味） */}
      {dispatchPickerIntel && (
        <div className="modal-backdrop" onClick={() => setDispatchPickerIntel(null)}>
          <div className="modal-card multi-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="git-modal-head">
              <div>
                <strong style={{ color: 'var(--accent)', fontSize: 13.5 }}>
                  🚀 选择关联 GitHub 仓库与目标解读引擎（严格单仓隔离）
                </strong>
                <div className="git-modal-sub">{dispatchPickerIntel.title}</div>
              </div>
              <button className="hud-btn" onClick={() => setDispatchPickerIntel(null)}>
                关闭 (Esc)
              </button>
            </div>

            <div className="picker-step-block">
              <div className="picker-step-label">
                第一步：确认要结合哪个 GitHub 仓库评估（共 {projects.length} 个仓库，默认不混入其他项目）
              </div>
              <div className="repo-radio-grid">
                <button
                  className={`hud-btn ${selectedDispatchRepo === '' ? 'active' : ''}`}
                  onClick={() => setSelectedDispatchRepo('')}
                >
                  🌐 纯技术拆解（不关联具体仓库）
                </button>
                {projects.map((p) => (
                  <button
                    key={p.repoPath}
                    className={`hud-btn ${selectedDispatchRepo === p.repoPath ? 'active' : ''}`}
                    onClick={() => setSelectedDispatchRepo(p.repoPath)}
                    title={p.repoPath}
                  >
                    📁 {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="picker-step-block">
              <div className="picker-step-label">
                第二步：选择投递目标（未打开的软件将自动拉起并保留剪贴板兜底）
              </div>
              <div className="dispatch-target-grid">
                {(
                  [
                    { key: 'doubao', label: '🚀 派给豆包深度解读', dual: false },
                    { key: 'gemini', label: '💎 派给 Gemini 审慎评估', dual: false },
                    { key: 'dual', label: '⚡ 豆包 + Gemini 双发对比', dual: true },
                    { key: 'command', label: '🎯 派给反重力 · 总控落地', dual: false }
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    className={`hud-btn ${t.dual ? 'primary' : ''}`}
                    onClick={async () => {
                      const item = dispatchPickerIntel
                      const pickedProj = projects.find((p) => p.repoPath === selectedDispatchRepo)
                      const scopeLine = pickedProj
                        ? `请仅针对我的专项仓库「${pickedProj.name}」（分支 ${pickedProj.branch ?? 'main'}）分析这条情报的借鉴价值与 1 条具体可落地动作（严禁混入其他无关项目）：`
                        : '请客观拆解这条最新前沿情报的核心技术原理、适用场景与潜在局限：'
                      const prompt = [
                        scopeLine,
                        `标题：${item.title}`,
                        `来源：${item.meta ?? item.source}`,
                        `链接：${item.url}`,
                        item.summary ? `摘要：${item.summary}` : ''
                      ]
                        .filter(Boolean)
                        .join('\n')
                      setDispatchPickerIntel(null)
                      if (t.dual) {
                        const res = await window.starbridge.dispatchDualAi({
                          text: prompt,
                          from: pickedProj ? `情报雷达(${pickedProj.name})` : '情报雷达'
                        })
                        flashToast(res.detail ?? '⚡ 已同步投递至豆包 + Gemini')
                      } else {
                        const res = await window.starbridge.dispatchText({
                          to: t.key,
                          text: prompt,
                          from: pickedProj ? `情报雷达(${pickedProj.name})` : '情报雷达',
                          ensembleId: t.key,
                          kind: 'intel'
                        })
                        flashToast(res.detail ?? '已投递至目标窗口')
                      }
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 弹窗 3：智能体窗口专属 GitHub 仓库绑定面板（📌 绑库） */}
      {repoBindingSlot && (
        <div className="modal-backdrop" onClick={() => setRepoBindingSlot(null)}>
          <div className="modal-card multi-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="git-modal-head">
              <div>
                <strong style={{ color: 'var(--accent)', fontSize: 13.5 }}>
                  📌 为「{SLOT_LABELS[repoBindingSlot]}」绑定专属监控的 GitHub 仓库
                </strong>
                <div className="git-modal-sub">
                  勾选后该窗口顶栏仅滚动你指定的仓库变更；不勾选时豆包/Gemini 保持清爽零打扰。
                </div>
              </div>
              <button className="hud-btn" onClick={() => setRepoBindingSlot(null)}>
                完成 (Esc)
              </button>
            </div>

            <div className="multi-vault-list">
              {repos.map((r) => {
                const curList = slotRepoBindings[repoBindingSlot] ?? []
                const checked = curList.some((p) => p.toLowerCase() === r.path.toLowerCase())
                const info = formatRepoAlert(r)
                return (
                  <label key={r.path} className={`vault-pick-row clickable ${checked ? 'preferred' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...curList, r.path]
                            : curList.filter((p) => p.toLowerCase() !== r.path.toLowerCase())
                          void window.starbridge.setSlotRepoBindings(repoBindingSlot, next)
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{r.name}</div>
                        <div className="vault-pick-path">{r.path}</div>
                      </div>
                    </div>
                    <span className={`slot-git-pill tone-${info.tone}`}>{info.text}</span>
                  </label>
                )
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                className="hud-btn"
                onClick={() => {
                  void window.starbridge.setSlotRepoBindings(repoBindingSlot, [])
                  flashToast(`已清空「${SLOT_LABELS[repoBindingSlot]}」的手动绑库`)
                }}
              >
                清空绑定（恢复默认分工）
              </button>
              <button className="hud-btn primary" onClick={() => setRepoBindingSlot(null)}>
                确认生效
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
})
