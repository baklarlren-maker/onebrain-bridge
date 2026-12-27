import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  BOARD_STATUS_LABELS,
  ROW1_SLOTS,
  ROW3_SLOTS,
  UTIL_SLOTS,
  type DeckId,
  type NativeSlotId,
  type ProjectCardData,
  type Row1SlotId,
  type Row3SlotId,
  type SlotId,
  type UtilSlotId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

interface Props {
  expanded?: boolean
  onJumpDeck?: (deck: DeckId) => void
  onJumpSlot?: (slot: SlotId) => void
}

type NodeGroup = 'human' | 'ai' | 'shared' | 'knowledge' | 'project'
type LayoutStyle = 'hierarchy' | 'force' | 'orbital'

interface TopoNode {
  id: string
  label: string
  subBadge?: string
  layer: 1 | 2 | 3 | 4 | 5
  group: NodeGroup
  ax: number
  ay: number
  x: number
  y: number
  vx: number
  vy: number
  r: number
  pillW: number
  detail: string
  status: 'online' | 'warn' | 'offline' | 'shared' | 'project'
  statusLabel: string
  deck?: DeckId
  slot?: SlotId
  nativeSlot?: NativeSlotId
  ensembleId?: string
  project?: ProjectCardData
  pinned?: boolean
  userPinned?: boolean
}

interface TopoEdge {
  from: string
  to: string
  kind: 'human' | 'ensemble' | 'shared' | 'repo'
  active: boolean
  weight: number
}

const GROUP_COLORS: Record<NodeGroup, string> = {
  human: '#34d399',
  ai: '#38bdf8',
  shared: '#f87171',
  knowledge: '#60a5fa',
  project: '#a78bfa'
}

const GROUP_LABELS: Record<'all' | NodeGroup, string> = {
  all: '全部节点',
  human: 'L1 决策与总控',
  ai: 'L2 AI双引擎',
  shared: 'L3 共享任务流',
  knowledge: 'L4 8库与情报',
  project: 'L5 主力GitHub仓'
}

const LAYER_BANDS: Array<{ layer: 1 | 2 | 3 | 4 | 5; y: number; title: string; color: string }> = [
  { layer: 1, y: 46, title: 'L1 · 指挥官与反重力总控中枢', color: '#34d399' },
  { layer: 2, y: 120, title: 'L2 · AI 专职双引擎（双发赛马 & M8挑刺）', color: '#38bdf8' },
  { layer: 3, y: 194, title: 'L3 · METR 共享任务板与自动化编队总线', color: '#f87171' },
  { layer: 4, y: 268, title: 'L4 · 多 Obsidian 知识库集群 × 飞书 × 六路情报层', color: '#60a5fa' },
  { layer: 5, y: 344, title: 'L5 · 全部主力 GitHub 代码与内容仓库层', color: '#a78bfa' }
]

const AI_DISPATCH_SLOTS = new Set<NativeSlotId>(['command', 'doubao', 'gemini', 'antigravity2'])
const W = 650
const H = 388
const CX = W / 2
const CY = H / 2

function computeAnchor(
  style: LayoutStyle,
  layer: 1 | 2 | 3 | 4 | 5,
  idxInLayer: number,
  totalInLayer: number,
  forceX: number,
  forceY: number
): { ax: number; ay: number } {
  if (style === 'force') {
    return { ax: forceX, ay: forceY }
  }

  if (style === 'orbital') {
    if (layer === 1) {
      return { ax: idxInLayer === 0 ? CX - 48 : CX + 48, ay: CY }
    }
    const radiusMap: Record<number, { rx: number; ry: number; start: number; span: number }> = {
      2: { rx: 122, ry: 74, start: -Math.PI * 0.8, span: Math.PI * 0.6 },
      3: { rx: 158, ry: 98, start: -Math.PI * 0.15, span: Math.PI * 0.9 },
      4: { rx: 226, ry: 128, start: -Math.PI * 0.88, span: Math.PI * 0.76 },
      5: { rx: 246, ry: 138, start: Math.PI * 0.12, span: Math.PI * 0.76 }
    }
    const cfg = radiusMap[layer]
    const t = totalInLayer <= 1 ? 0.5 : idxInLayer / (totalInLayer - 1)
    const ang = cfg.start + t * cfg.span
    return { ax: CX + Math.cos(ang) * cfg.rx, ay: CY + Math.sin(ang) * cfg.ry }
  }

  // 默认最清晰：五层语义分层架构（零缠绕、零文字截断）
  const bandY = LAYER_BANDS.find((b) => b.layer === layer)?.y ?? 160
  if (totalInLayer <= 1) return { ax: CX, ay: bandY }
  const padX = layer === 5 ? 74 : layer === 2 ? 175 : 88
  const span = W - padX * 2
  return {
    ax: padX + (idxInLayer / (totalInLayer - 1)) * span,
    ay: bandY
  }
}

/**
 * 星桥全链路五层语义星图 v4.9（根治文字截断、补齐全部 5 大 GitHub 仓与 8 大 Obsidian 库、移除无效死节点）：
 * - 默认采用「🏛 五层清晰架构视图」（L1 指挥与总控 → L2 AI双引擎 → L3 METR任务总线 → L4 8库与六路情报 → L5 全部5大GitHub主力仓）；
 * - 全部节点采用高对比宽幅胶囊名牌，100% 完整展示项目全名与实时 Git 变更/在线徽章，彻底消灭 `...` 截断；
 * - 单击节点在右侧检视并直连派单；双击节点直接关闭弹窗并在外层三排手风琴中放大对应板块！
 */
export const TopologyGraph: React.FC<Props> = ({ expanded = false, onJumpDeck, onJumpSlot }) => {
  const mode = useBridgeStore((s) => s.state?.mode ?? 'panorama')
  const dock = useBridgeStore((s) => s.state?.dock)
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const obsidianVaults = useBridgeStore((s) => s.state?.obsidianVaults ?? [])
  const intel = useBridgeStore((s) => s.state?.intel)
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const ensembles = useBridgeStore((s) => s.state?.ensembles ?? [])
  const effectiveFxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const selectedNode = useBridgeStore((s) => s.selectedEnsembleNode)
  const setSelectedNode = useBridgeStore((s) => s.setSelectedEnsembleNode)
  const setTopoExpanded = useBridgeStore((s) => s.setTopoExpanded)
  const setGitModalRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [hoverId, setHoverId] = useState<string | null>(null)
  const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('hierarchy')
  const [groupFilter, setGroupFilter] = useState<'all' | NodeGroup>('all')
  const [searchText, setSearchText] = useState('')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [quickPrompt, setQuickPrompt] = useState('')
  const [sending, setSending] = useState(false)
  const [, setTick] = useState(0)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const simNodesRef = useRef<TopoNode[]>([])
  const edgesRef = useRef<TopoEdge[]>([])
  const suppressClickRef = useRef(false)
  const dragRef = useRef<{
    type: 'node' | 'pan'
    nodeId?: string
    startX: number
    startY: number
    panStartX: number
    panStartY: number
    moved: boolean
  } | null>(null)
  const rafRef = useRef<number>(0)

  const jumpAndExpandSlot = (slot?: SlotId, deck?: DeckId): void => {
    if (!slot) return
    setTopoExpanded(false)
    void window.starbridge.setObservatoryMode(false)
    if (onJumpSlot) {
      onJumpSlot(slot)
      return
    }
    if (mode === 'panorama') {
      if (ROW1_SLOTS.includes(slot as Row1SlotId)) {
        void window.starbridge.setRow1Slot(slot as Row1SlotId)
      } else if (UTIL_SLOTS.includes(slot as UtilSlotId)) {
        void window.starbridge.setUtilSlot(slot as UtilSlotId)
      } else if (ROW3_SLOTS.includes(slot as Row3SlotId)) {
        void window.starbridge.setRow3Slot(slot as Row3SlotId)
      } else {
        void window.starbridge.toggleFocus(slot)
      }
      flashToast(`⊞ 已在三排手风琴将「${slot}」放大为主视野`)
    } else if (deck && onJumpDeck) {
      onJumpDeck(deck)
    }
  }

  const graphSpec = useMemo(() => {
    const slotStatus = (slot: NativeSlotId): { status: TopoNode['status']; label: string; online: boolean } => {
      const d = dock?.[slot]
      if (!d || d.status === 'missing') return { status: 'offline', label: '待启动', online: false }
      if (d.status === 'docked' || d.status === 'hidden' || d.status === 'portal' || d.status === 'popout') {
        return { status: 'online', label: '实时在线', online: true }
      }
      if (d.status === 'maximized') return { status: 'warn', label: '全屏中', online: true }
      return { status: 'warn', label: '自由脱壳', online: true }
    }

    const intelCount = (intel?.trending.length ?? 0) + (intel?.radar.length ?? 0)
    const openTaskCount = board.filter((b) => b.status !== 'done').length
    const sharedList = ensembles.filter((e) => e.role === 'shared')

    const cmdSt = slotStatus('command')
    const doubaoSt = slotStatus('doubao')
    const geminiSt = slotStatus('gemini')
    const ag2St = slotStatus('antigravity2')
    const minSt = slotStatus('feishuMinutes')
    const obsSt = slotStatus('obsidian')
    const ghSt = slotStatus('githubDesktop')

    type RawSpec = Omit<TopoNode, 'ax' | 'ay' | 'x' | 'y' | 'vx' | 'vy'> & {
      forceX: number
      forceY: number
    }

    const rawNodes: RawSpec[] = [
      // L1: 指挥官 + 反重力总控
      {
        id: 'commander',
        label: '👨‍✈️ 指挥官 (HITL)',
        subBadge: '人工确认门禁',
        layer: 1,
        group: 'human',
        forceX: CX - 75,
        forceY: 36,
        r: 11,
        pillW: 112,
        detail: '最高决策中枢：派单仅粘贴不自动回车，L3 公开推送强制二次确认。',
        status: 'online',
        statusLabel: '在线掌舵',
        pinned: true
      },
      {
        id: 'command',
        label: '⚓ 反重力 · 总控',
        subBadge: cmdSt.online ? '主控在线' : '待启动',
        layer: 1,
        group: 'ai',
        forceX: CX + 75,
        forceY: 38,
        r: 13,
        pillW: 118,
        detail: 'Main Agent 自治核心 · L1/L2/L3 智能分诊、代码架构研发与跨窗总调度。',
        status: cmdSt.status,
        statusLabel: cmdSt.label,
        deck: 1,
        slot: 'command',
        nativeSlot: 'command'
      },

      // L2: 豆包 + Gemini（仅当反重力窗口2真实运行时才动态显示，彻底杜绝无效灰圈）
      {
        id: 'doubao',
        label: '💬 豆包工作引擎',
        subBadge: doubaoSt.online ? '在线 · 左翼' : '待启动',
        layer: 2,
        group: 'ai',
        forceX: 165,
        forceY: 102,
        r: 12,
        pillW: 114,
        detail: '第一排主引擎 · 高速中文长文拆解、文案润色与 STE 双发对比左翼。',
        status: doubaoSt.status,
        statusLabel: doubaoSt.label,
        deck: 1,
        slot: 'doubao',
        nativeSlot: 'doubao'
      },
      {
        id: 'gemini',
        label: '💎 Gemini (M8审稿)',
        subBadge: geminiSt.online ? '在线 · 右翼' : '待启动',
        layer: 2,
        group: 'ai',
        forceX: 455,
        forceY: 102,
        r: 12,
        pillW: 124,
        detail: '第一排主引擎 · 超长上下文复核、跨模态推理与 M8 独立苛刻挑刺（P0/P1）。',
        status: geminiSt.status,
        statusLabel: geminiSt.label,
        deck: 1,
        slot: 'gemini',
        nativeSlot: 'gemini'
      }
    ]

    if (ag2St.online) {
      rawNodes.push({
        id: 'ag2',
        label: '🛰 反重力 · 窗口2',
        subBadge: '并行在线',
        layer: 2,
        group: 'ai',
        forceX: CX,
        forceY: 98,
        r: 10.5,
        pillW: 112,
        detail: '并行子工程研发会话。',
        status: ag2St.status,
        statusLabel: ag2St.label,
        deck: 1,
        slot: 'antigravity2',
        nativeSlot: 'antigravity2'
      })
    }

    // L3: METR 共享任务板 + 4 大共享动作编队
    rawNodes.push({
      id: 'board',
      label: '📋 共享任务板',
      subBadge: `待办 ${openTaskCount} / 共 ${board.length}`,
      layer: 3,
      group: 'shared',
      forceX: CX,
      forceY: 160,
      r: 12.5,
      pillW: 112,
      detail: `METR 5 状态任务总线（待派发→待确认→执行中→待验收→已结案），当前未结案 ${openTaskCount} 项。`,
      status: 'shared',
      statusLabel: `${openTaskCount} 待办`
    })

    sharedList.slice(0, 4).forEach((ens, i) => {
      rawNodes.push({
        id: ens.id,
        label: `⚡ ${ens.shortLabel}`,
        subBadge: '一键编队',
        layer: 3,
        group: 'shared',
        forceX: 110 + i * 135,
        forceY: 168,
        r: 9.5,
        pillW: 96,
        detail: ens.description,
        status: 'shared',
        statusLabel: '共享动作编队',
        deck: ens.deck,
        slot: ens.targetSlot,
        ensembleId: ens.id
      })
    })

    // L4: Obsidian 8库集群 + 飞书知识库 + 飞书妙记 + GitHub Desktop + 六路科技雷达
    rawNodes.push(
      {
        id: 'obsidian',
        label: `📚 Obsidian (${obsidianVaults.length}库)`,
        subBadge: obsSt.online ? '多库已联通' : `${obsidianVaults.length}库就绪`,
        layer: 4,
        group: 'knowledge',
        forceX: 96,
        forceY: 232,
        r: 11.5,
        pillW: 118,
        detail: `已自动发现本机 ${obsidianVaults.length} 个 Obsidian 知识库：${obsidianVaults.map((v) => v.name).join('、') || '主库'}。`,
        status: obsSt.online ? 'online' : 'project',
        statusLabel: `${obsidianVaults.length} 个知识库`,
        deck: 2,
        slot: 'obsidian',
        nativeSlot: 'obsidian'
      },
      {
        id: 'wiki',
        label: '📘 飞书知识库',
        subBadge: '持久会话',
        layer: 4,
        group: 'knowledge',
        forceX: 235,
        forceY: 232,
        r: 10,
        pillW: 102,
        detail: '第一排内嵌持久登录网页舱 + 智能防刺眼深色融色。',
        status: 'online',
        statusLabel: '网页舱就绪',
        deck: 2,
        slot: 'feishuWiki'
      },
      {
        id: 'minutes',
        label: '🎙 飞书妙记转写',
        subBadge: minSt.online ? '实时在线' : '待启动',
        layer: 4,
        group: 'knowledge',
        forceX: 375,
        forceY: 232,
        r: 10.5,
        pillW: 110,
        detail: '第二排 1079px 宽幅语音转写与云文档三栏视图。',
        status: minSt.status,
        statusLabel: minSt.label,
        deck: 4,
        slot: 'feishuMinutes',
        nativeSlot: 'feishuMinutes'
      },
      {
        id: 'github',
        label: '🖥 GitHub Desktop',
        subBadge: ghSt.online ? 'Diff在线' : '多仓实况卡',
        layer: 4,
        group: 'knowledge',
        forceX: 495,
        forceY: 232,
        r: 10.5,
        pillW: 118,
        detail: '第二排本地多仓文件变更监控、行级 Diff 审查与零泄露提交。',
        status: ghSt.online ? 'online' : 'project',
        statusLabel: ghSt.online ? '在线' : '活卡监控中',
        deck: 2,
        slot: 'githubDesktop',
        nativeSlot: 'githubDesktop'
      },
      {
        id: 'radar',
        label: '📡 六路科技雷达',
        subBadge: `${intelCount} 条情报`,
        layer: 4,
        group: 'knowledge',
        forceX: 565,
        forceY: 232,
        r: 10.5,
        pillW: 110,
        detail: `第三排实时聚合 GitHub Trending / 7日飙升 / HN / HF 论文 / arXiv / 本地灵感卡（共 ${intelCount} 条）。`,
        status: 'online',
        statusLabel: `${intelCount} 条实时情报`,
        deck: 3,
        slot: 'radar'
      }
    )

    // L5: 全部主力 GitHub 代码与内容仓库（不截断、不漏第 5 仓！）
    const allProjects = projects.slice(0, 8)
    allProjects.forEach((p, idx) => {
      const span = allProjects.length > 1 ? (W - 140) / (allProjects.length - 1) : 0
      const fx = allProjects.length > 1 ? 70 + idx * span : CX
      const syncText =
        p.changes === 0 && p.ahead === 0 && p.behind === 0
          ? `✓ ${p.branch ?? 'main'} 已同步`
          : [
              p.behind > 0 ? `↓${p.behind}` : '',
              p.changes > 0 ? `✎${p.changes}` : '',
              p.ahead > 0 ? `↑${p.ahead}` : ''
            ]
              .filter(Boolean)
              .join(' ')
      rawNodes.push({
        id: p.id,
        label: p.name,
        subBadge: syncText,
        layer: 5,
        group: 'project',
        forceX: fx,
        forceY: 302,
        r: 10.5,
        pillW: Math.max(102, Math.min(126, p.name.length * 9 + 22)),
        detail: `${p.name}（分支 ${p.branch ?? 'main'}）· ${syncText} · 最新提交：${p.commits[0]?.subject ?? '就绪'}`,
        status: p.error ? 'warn' : p.changes > 0 || p.ahead > 0 ? 'warn' : 'project',
        statusLabel: syncText,
        slot: 'githubHome',
        project: p
      })
    })

    const layerCounts = new Map<number, number>()
    const layerIndices = new Map<number, number>()
    for (const n of rawNodes) {
      layerCounts.set(n.layer, (layerCounts.get(n.layer) ?? 0) + 1)
    }

    const baseNodes: Array<Omit<TopoNode, 'x' | 'y' | 'vx' | 'vy'>> = rawNodes.map((rn) => {
      const idx = layerIndices.get(rn.layer) ?? 0
      layerIndices.set(rn.layer, idx + 1)
      const total = layerCounts.get(rn.layer) ?? 1
      const { ax, ay } = computeAnchor(layoutStyle, rn.layer, idx, total, rn.forceX, rn.forceY)
      return { ...rn, ax, ay }
    })

    const edges: TopoEdge[] = [
      { from: 'commander', to: 'command', kind: 'human', active: true, weight: 2.2 },
      { from: 'command', to: 'doubao', kind: 'ensemble', active: true, weight: 1.7 },
      { from: 'command', to: 'gemini', kind: 'ensemble', active: true, weight: 1.7 },
      { from: 'command', to: 'board', kind: 'ensemble', active: true, weight: 1.9 },
      { from: 'doubao', to: 'board', kind: 'ensemble', active: doubaoSt.online, weight: 1.3 },
      { from: 'gemini', to: 'board', kind: 'ensemble', active: geminiSt.online, weight: 1.3 },
      { from: 'board', to: 'obsidian', kind: 'ensemble', active: true, weight: 1.4 },
      { from: 'board', to: 'wiki', kind: 'ensemble', active: true, weight: 1.2 },
      { from: 'board', to: 'minutes', kind: 'ensemble', active: minSt.online, weight: 1.2 },
      { from: 'board', to: 'github', kind: 'ensemble', active: true, weight: 1.4 },
      { from: 'radar', to: 'board', kind: 'shared', active: true, weight: 1.4 },
      { from: 'radar', to: 'obsidian', kind: 'shared', active: true, weight: 1.2 }
    ]

    if (ag2St.online) {
      edges.push({ from: 'command', to: 'ag2', kind: 'ensemble', active: true, weight: 1.4 })
    }

    for (const ens of sharedList.slice(0, 4)) {
      edges.push({ from: 'board', to: ens.id, kind: 'shared', active: true, weight: 1.3 })
      if (ens.action === 'minutes') edges.push({ from: ens.id, to: 'minutes', kind: 'shared', active: true, weight: 1.1 })
      if (ens.action === 'm8-review') edges.push({ from: ens.id, to: 'gemini', kind: 'shared', active: true, weight: 1.2 })
      if (ens.action === 'git-check') edges.push({ from: ens.id, to: 'github', kind: 'shared', active: true, weight: 1.2 })
      if (ens.action === 'radar') edges.push({ from: ens.id, to: 'radar', kind: 'shared', active: true, weight: 1.2 })
    }

    for (const p of allProjects) {
      edges.push({ from: 'github', to: p.id, kind: 'repo', active: true, weight: 1.3 })
      const matchesVault = Boolean(
        p.vaultName ||
          obsidianVaults.some((v) => v.path.toLowerCase() === p.repoPath.toLowerCase())
      )
      if (matchesVault) {
        edges.push({ from: 'obsidian', to: p.id, kind: 'repo', active: true, weight: 1.1 })
      }
    }

    return { baseNodes, edges }
  }, [dock, projects, obsidianVaults, intel, board, ensembles, layoutStyle])

  edgesRef.current = graphSpec.edges

  useEffect(() => {
    const prevById = new Map(simNodesRef.current.map((n) => [n.id, n]))
    simNodesRef.current = graphSpec.baseNodes.map((b) => {
      const old = prevById.get(b.id)
      const keepPin = Boolean(old?.userPinned && layoutStyle === 'force')
      return {
        ...b,
        x: keepPin && old ? old.x : b.ax,
        y: keepPin && old ? old.y : b.ay,
        vx: 0,
        vy: 0,
        userPinned: keepPin
      }
    })
    kickSim()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphSpec])

  const kickSim = (): void => {
    if (rafRef.current) return
    let frames = 0
    const step = (): void => {
      frames += 1
      const list = simNodesRef.current
      let maxMove = 0
      for (const n of list) {
        if (n.pinned || n.userPinned) continue
        const dx = (n.ax - n.x) * 0.22
        const dy = (n.ay - n.y) * 0.22
        n.x += dx
        n.y += dy
        maxMove = Math.max(maxMove, Math.abs(dx) + Math.abs(dy))
      }
      setTick((t) => (t + 1) % 10000)
      if (frames < 36 && maxMove > 0.15 && effectiveFxTier !== 'low') {
        rafRef.current = requestAnimationFrame(step)
      } else {
        for (const n of list) {
          if (!n.userPinned) {
            n.x = n.ax
            n.y = n.ay
          }
        }
        setTick((t) => (t + 1) % 10000)
        rafRef.current = 0
      }
    }
    rafRef.current = requestAnimationFrame(step)
  }

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const nodes = simNodesRef.current
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const activeFocusId = hoverId ?? selectedNode
  const inspectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNode) ?? nodes.find((n) => n.id === hoverId) ?? nodes[1] ?? null,
    [nodes, selectedNode, hoverId]
  )

  const relatedBoard = useMemo(() => {
    if (!inspectedNode) return []
    const kw = inspectedNode.label.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').split(/[ (（·]/)[0].toLowerCase()
    return board
      .filter((b) => `${b.from} ${b.to} ${b.title ?? ''} ${b.text}`.toLowerCase().includes(kw))
      .slice(0, 5)
  }, [board, inspectedNode])

  const matchesFilter = (n: TopoNode): boolean => {
    if (groupFilter !== 'all' && n.group !== groupFilter) return false
    const q = searchText.trim().toLowerCase()
    if (q && !`${n.label} ${n.detail} ${n.subBadge ?? ''}`.toLowerCase().includes(q)) return false
    return true
  }

  const handleInlineDispatch = async (slot: NativeSlotId): Promise<void> => {
    const text = quickPrompt.trim()
    if (!text || sending) return
    setSending(true)
    try {
      const res = await window.starbridge.dispatchText({
        to: slot,
        text,
        from: '星桥五层星图',
        ensembleId: slot,
        kind: 'dispatch'
      })
      setQuickPrompt('')
      flashToast(res.detail ?? '已投递至目标窗口')
    } finally {
      setSending(false)
    }
  }

  const toSvgDelta = (dxClient: number, dyClient: number): { dx: number; dy: number } => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return { dx: 0, dy: 0 }
    return {
      dx: (dxClient / rect.width) * (W / zoom),
      dy: (dyClient / rect.height) * (H / zoom)
    }
  }

  return (
    <div className={`topo-root ${expanded ? 'expanded' : 'compact'}`}>
      {expanded && (
        <div className="topo-toolbar">
          <div className="topo-filter-pills">
            {(['all', 'human', 'ai', 'shared', 'knowledge', 'project'] as const).map((g) => (
              <button
                key={g}
                className={`mini-btn ${groupFilter === g ? 'accent' : ''}`}
                onClick={() => setGroupFilter(g)}
              >
                {GROUP_LABELS[g]}
              </button>
            ))}
          </div>

          <div className="topo-layout-pills">
            {(
              [
                ['hierarchy', '🏛 五层清晰架构'],
                ['orbital', '🪐 同心星轨'],
                ['force', '⚡ 自由拖拽']
              ] as const
            ).map(([st, lbl]) => (
              <button
                key={st}
                className={`mini-btn ${layoutStyle === st ? 'accent' : ''}`}
                onClick={() => {
                  setLayoutStyle(st)
                  setZoom(1)
                  setPan({ x: 0, y: 0 })
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="topo-zoom-controls">
            <input
              className="hud-input topo-search"
              placeholder="搜仓库 / 知识库 / 编队..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <button className="mini-btn" onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(2))))}>
              +
            </button>
            <button className="mini-btn" onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))}>
              -
            </button>
            <button
              className="mini-btn"
              onClick={() => {
                setZoom(1)
                setPan({ x: 0, y: 0 })
                setGroupFilter('all')
                setSearchText('')
                setSelectedNode(null)
              }}
            >
              重置
            </button>
          </div>
        </div>
      )}

      <div className="topo-main-split">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="topo-svg"
          onWheel={(e) => {
            if (!expanded) return
            e.preventDefault()
            setZoom((z) => Math.max(0.75, Math.min(1.85, Number((z + (e.deltaY < 0 ? 0.12 : -0.12)).toFixed(2)))))
          }}
          onPointerDown={(e) => {
            if ((e.target as Element).closest('[data-interactive="true"]')) return
            dragRef.current = {
              type: 'pan',
              startX: e.clientX,
              startY: e.clientY,
              panStartX: pan.x,
              panStartY: pan.y,
              moved: false
            }
          }}
          onPointerMove={(e) => {
            const d = dragRef.current
            if (!d) return
            const rawDx = e.clientX - d.startX
            const rawDy = e.clientY - d.startY
            if (Math.hypot(rawDx, rawDy) > 4) d.moved = true
            if (d.type === 'pan' && expanded) {
              const { dx, dy } = toSvgDelta(rawDx, rawDy)
              setPan({ x: d.panStartX + dx, y: d.panStartY + dy })
            } else if (d.type === 'node' && d.nodeId) {
              const target = simNodesRef.current.find((n) => n.id === d.nodeId)
              if (target) {
                const { dx, dy } = toSvgDelta(e.movementX, e.movementY)
                target.x = Math.max(45, Math.min(W - 45, target.x + dx))
                target.y = Math.max(24, Math.min(H - 24, target.y + dy))
                target.userPinned = true
                setTick((t) => (t + 1) % 10000)
              }
            }
          }}
          onPointerUp={() => {
            if (dragRef.current?.moved) suppressClickRef.current = true
            dragRef.current = null
          }}
        >
          <g transform={`translate(${CX + pan.x}, ${CY + pan.y}) scale(${zoom}) translate(${-CX}, ${-CY})`}>
            {/* 五层语义泳道底纹（层标题严格高于节点胶囊顶部 9px，零文字碰撞） */}
            {layoutStyle === 'hierarchy' &&
              LAYER_BANDS.map((band) => (
                <g key={band.layer}>
                  <rect
                    x={10}
                    y={band.y - 34}
                    width={W - 20}
                    height={58}
                    rx={7}
                    fill="rgba(10, 22, 44, 0.38)"
                    stroke={band.color}
                    strokeOpacity={0.2}
                    strokeWidth={1}
                  />
                  {expanded && (
                    <text
                      x={18}
                      y={band.y - 22}
                      fill={band.color}
                      fillOpacity={0.88}
                      fontSize="8.2"
                      fontWeight={700}
                    >
                      {band.title}
                    </text>
                  )}
                </g>
              ))}

            {/* 贝塞尔数据流连线 */}
            {edgesRef.current.map((e, idx) => {
              const a = nodeMap.get(e.from)
              const b = nodeMap.get(e.to)
              if (!a || !b) return null
              const related = !activeFocusId || activeFocusId === e.from || activeFocusId === e.to
              const stroke =
                e.kind === 'human'
                  ? '#34d399'
                  : e.kind === 'shared'
                    ? '#f87171'
                    : e.kind === 'repo'
                      ? '#a78bfa'
                      : '#38bdf8'
              const midY = (a.y + b.y) * 0.5
              const dPath = `M ${a.x} ${a.y} C ${a.x} ${midY}, ${b.x} ${midY}, ${b.x} ${b.y}`
              return (
                <path
                  key={`${e.from}-${e.to}-${idx}`}
                  d={dPath}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={related && activeFocusId ? 2 : 1.25}
                  strokeOpacity={!matchesFilter(a) || !matchesFilter(b) ? 0.08 : related ? 0.68 : 0.16}
                  strokeDasharray={e.kind === 'shared' ? '4 3' : undefined}
                />
              )
            })}

            {/* 零截断宽幅胶囊节点（完整显示项目名 + 状态副标） */}
            {nodes.map((n) => {
              const color = GROUP_COLORS[n.group]
              const matched = matchesFilter(n)
              const isHot = hoverId === n.id
              const isSelected = selectedNode === n.id
              const pw = expanded ? n.pillW : Math.min(108, n.pillW)
              const ph = expanded ? 32 : 24

              return (
                <g
                  key={n.id}
                  data-interactive="true"
                  transform={`translate(${n.x}, ${n.y})`}
                  style={{ cursor: 'pointer' }}
                  opacity={matched ? 1 : 0.16}
                  onMouseEnter={() => setHoverId(n.id)}
                  onMouseLeave={() => setHoverId(null)}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    dragRef.current = {
                      type: 'node',
                      nodeId: n.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      panStartX: pan.x,
                      panStartY: pan.y,
                      moved: false
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false
                      return
                    }
                    playSfx('click', sound)
                    setSelectedNode(n.id)
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation()
                    if (n.project) {
                      setTopoExpanded(false)
                      setGitModalRepoPath(n.project.repoPath)
                    } else {
                      jumpAndExpandSlot(n.slot, n.deck)
                    }
                  }}
                >
                  <rect
                    x={-pw / 2}
                    y={-ph / 2}
                    width={pw}
                    height={ph}
                    rx={6}
                    fill={isSelected || isHot ? 'rgba(14, 34, 68, 0.96)' : 'rgba(7, 16, 34, 0.92)'}
                    stroke={isSelected || isHot ? '#ffffff' : color}
                    strokeWidth={isSelected ? 2 : isHot ? 1.6 : 1.2}
                  />
                  <circle
                    cx={-pw / 2 + 8}
                    cy={expanded && n.subBadge ? -5 : 0}
                    r={3.2}
                    fill={
                      n.status === 'online'
                        ? '#34d399'
                        : n.status === 'warn'
                          ? '#fbbf24'
                          : color
                    }
                  />
                  <text
                    x={3}
                    y={expanded && n.subBadge ? -2 : 3.5}
                    textAnchor="middle"
                    fill="#f0f9ff"
                    fontSize={expanded ? '9.6' : '8.4'}
                    fontWeight={700}
                  >
                    {n.label}
                  </text>
                  {expanded && n.subBadge && (
                    <text
                      x={0}
                      y={10.5}
                      textAnchor="middle"
                      fill={n.status === 'warn' ? '#fde68a' : '#93c5fd'}
                      fontSize="7.8"
                    >
                      {n.subBadge}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        </svg>

        {/* 展开模式：右侧节点详情与一键手风琴放大联动面板 */}
        {expanded && inspectedNode && (
          <aside className="topo-inspector">
            <div className="topo-inspector-head">
              <div>
                <span className="topo-inspector-dot" style={{ background: GROUP_COLORS[inspectedNode.group] }} />
                <strong>{inspectedNode.label}</strong>
                <span className="topo-status-pill">{inspectedNode.statusLabel}</span>
              </div>
              <button className="mini-btn" onClick={() => setSelectedNode(null)}>
                ×
              </button>
            </div>
            <div className="topo-inspector-desc">{inspectedNode.detail}</div>

            <div className="topo-inspector-actions">
              {inspectedNode.slot && (
                <button
                  className="hud-btn primary"
                  onClick={() => jumpAndExpandSlot(inspectedNode.slot, inspectedNode.deck)}
                >
                  ⊞ 在三排手风琴放大此框
                </button>
              )}

              {inspectedNode.nativeSlot && inspectedNode.status === 'offline' && (
                <button
                  className="hud-btn"
                  onClick={async () => {
                    const r = await window.starbridge.launchSlot(inspectedNode.nativeSlot!)
                    flashToast(r.ok ? `🚀 正在启动 ${inspectedNode.label}` : r.error ?? '启动失败')
                  }}
                >
                  🚀 启动软件
                </button>
              )}

              {inspectedNode.ensembleId && (
                <button
                  className="hud-btn primary"
                  onClick={async () => {
                    setTopoExpanded(false)
                    const res = await window.starbridge.triggerEnsemble(inspectedNode.ensembleId!)
                    flashToast(res.detail ?? `已触发共享编队：${inspectedNode.label}`)
                  }}
                >
                  ▶ 立即执行该共享编队
                </button>
              )}

              {inspectedNode.project && (
                <>
                  <button
                    className="hud-btn primary"
                    onClick={async () => {
                      const p = inspectedNode.project!
                      setTopoExpanded(false)
                      const res = await window.starbridge.dispatchText({
                        to: 'command',
                        text: p.continuePrompt,
                        from: p.name,
                        ensembleId: p.id,
                        kind: 'continue'
                      })
                      flashToast(res.detail ?? '已送往总控推进')
                    }}
                  >
                    🚀 派给总控继续推进
                  </button>
                  <button
                    className="hud-btn"
                    onClick={() => {
                      setTopoExpanded(false)
                      setGitModalRepoPath(inspectedNode.project!.repoPath)
                    }}
                  >
                    ⚡ Git同步面板
                  </button>
                  <button
                    className="hud-btn"
                    onClick={() => void window.starbridge.openPathExternal(inspectedNode.project!.repoPath)}
                  >
                    📂 打开目录
                  </button>
                </>
              )}
            </div>

            {inspectedNode.nativeSlot && AI_DISPATCH_SLOTS.has(inspectedNode.nativeSlot) && (
              <div className="topo-dispatch-box">
                <div className="topo-inspector-sub">⚡ 星图直连光束派单（仅粘贴不回车）</div>
                <textarea
                  className="hud-textarea"
                  rows={3}
                  placeholder={`向「${inspectedNode.label}」发射指令...`}
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      void handleInlineDispatch(inspectedNode.nativeSlot!)
                    }
                  }}
                />
                <button
                  className="hud-btn primary"
                  disabled={!quickPrompt.trim() || sending}
                  onClick={() => void handleInlineDispatch(inspectedNode.nativeSlot!)}
                >
                  {sending ? '光束传输中...' : `⚡ 发射至 ${inspectedNode.label}`}
                </button>
              </div>
            )}

            <div className="topo-inspector-sub" style={{ marginTop: 6 }}>
              关联任务留痕（{relatedBoard.length}）
            </div>
            <div className="topo-inspector-board">
              {relatedBoard.length === 0 ? (
                <div style={{ color: 'var(--muted)', fontSize: 10 }}>暂无该节点任务留痕</div>
              ) : (
                relatedBoard.map((b) => (
                  <div key={b.id} className="topo-board-mini">
                    <div className="board-meta">
                      <span>{b.from} → {b.to}</span>
                      <span>{BOARD_STATUS_LABELS[b.status]}</span>
                    </div>
                    <div className="topo-board-mini-text">{b.text}</div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      <div className="topo-legend">
        <span>
          <i style={{ color: '#34d399' }}>●</i> L1指挥与总控{' '}
          <i style={{ color: '#38bdf8' }}>●</i> L2双AI引擎{' '}
          <i style={{ color: '#f87171' }}>●</i> L3共享任务流{' '}
          <i style={{ color: '#60a5fa' }}>●</i> L4知识({obsidianVaults.length}库)&情报{' '}
          <i style={{ color: '#a78bfa' }}>●</i> L5主力仓({projects.length}仓) · 双击节点自动放大对应框
        </span>
      </div>
    </div>
  )
}
