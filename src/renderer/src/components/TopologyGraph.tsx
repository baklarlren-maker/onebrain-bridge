import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  BOARD_STATUS_LABELS,
  type DeckId,
  type NativeSlotId,
  type ProjectCardData,
  type SlotId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

interface Props {
  expanded?: boolean
  onJumpDeck?: (deck: DeckId) => void
  onJumpSlot?: (slot: SlotId) => void
}

type NodeGroup = 'human' | 'ai' | 'project' | 'knowledge' | 'shared'
type LayoutStyle = 'force' | 'orbital' | 'hierarchy'

interface TopoNode {
  id: string
  label: string
  group: NodeGroup
  ax: number
  ay: number
  x: number
  y: number
  vx: number
  vy: number
  r: number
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
  kind: 'human' | 'ensemble' | 'shared'
  active: boolean
  weight: number
}

const GROUP_COLORS: Record<NodeGroup, string> = {
  human: '#34d399',
  ai: '#38bdf8',
  project: '#a78bfa',
  knowledge: '#60a5fa',
  shared: '#f87171'
}

const GROUP_LABELS: Record<'all' | NodeGroup, string> = {
  all: '全部',
  human: '指挥官',
  ai: 'AI舰队',
  shared: 'Shared编队',
  project: '子项目',
  knowledge: '知识代码'
}

const AI_DISPATCH_SLOTS = new Set<NativeSlotId>(['command', 'doubao', 'gemini', 'antigravity2'])
const W = 420
const H = 286
const CX = W / 2
const CY = H / 2

/** 计算不同布局模式下的目标语义锚点 */
function computeAnchor(
  style: LayoutStyle,
  node: { id: string; group: NodeGroup; forceX: number; forceY: number },
  groupIdx: number,
  groupTotal: number
): { ax: number; ay: number } {
  if (style === 'force') {
    return { ax: node.forceX, ay: node.forceY }
  }

  if (style === 'orbital') {
    if (node.id === 'commander') return { ax: CX, ay: CY - 18 }
    if (node.id === 'command') return { ax: CX, ay: CY + 14 }
    if (node.group === 'ai') {
      const ang = -Math.PI * 0.85 + (groupIdx / Math.max(1, groupTotal - 1)) * (Math.PI * 0.65)
      return { ax: CX + Math.cos(ang) * 96, ay: CY + Math.sin(ang) * 74 }
    }
    if (node.group === 'shared') {
      const ang = Math.PI * 0.12 + (groupIdx / Math.max(1, groupTotal)) * Math.PI * 0.76
      return { ax: CX + Math.cos(ang) * 94, ay: CY + Math.sin(ang) * 76 }
    }
    if (node.group === 'knowledge') {
      const ang = -Math.PI * 0.35 + (groupIdx / Math.max(1, groupTotal - 1)) * (Math.PI * 0.72)
      return { ax: CX + Math.cos(ang) * 164, ay: CY + Math.sin(ang) * 112 }
    }
    // project outer bottom-left arc
    const ang = Math.PI * 0.58 + (groupIdx / Math.max(1, groupTotal - 1)) * (Math.PI * 0.62)
    return { ax: CX + Math.cos(ang) * 162, ay: CY + Math.sin(ang) * 114 }
  }

  // hierarchy（致敬 METR 顶到底 4 层指挥链）
  const spread = (idx: number, total: number, pad = 42): number => {
    if (total <= 1) return CX
    return pad + (idx / (total - 1)) * (W - pad * 2)
  }
  if (node.id === 'commander') return { ax: CX, ay: 22 }
  if (node.id === 'command') return { ax: CX, ay: 68 }
  if (node.group === 'ai') return { ax: spread(groupIdx, groupTotal, 56), ay: 118 }
  if (node.group === 'shared') return { ax: spread(groupIdx, groupTotal, 46), ay: 172 }
  if (node.group === 'knowledge') return { ax: spread(groupIdx, groupTotal, 46), ay: 222 }
  return { ax: spread(groupIdx, groupTotal, 58), ay: 262 }
}

/**
 * 星桥指挥星图 v2（全交互式 METR 多智能体编队指挥视图）：
 * - 三模式一键切换：力导向星团 / 同心星轨 / METR 指挥层级；
 * - 实时在线状态光环 + 任务板真实流量加权弧线 + 拖拽固定节点与解锁重排；
 * - 侧栏小窗与全屏展开均内置节点检视与实操指令（聚焦/启动/吸回/放大/触发共享编队/直连光束派单）。
 */
export const TopologyGraph: React.FC<Props> = ({ expanded = false, onJumpDeck }) => {
  const dock = useBridgeStore((s) => s.state?.dock)
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const intel = useBridgeStore((s) => s.state?.intel)
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const ensembles = useBridgeStore((s) => s.state?.ensembles ?? [])
  const effectiveFxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const selectedNode = useBridgeStore((s) => s.selectedEnsembleNode)
  const setSelectedNode = useBridgeStore((s) => s.setSelectedEnsembleNode)
  const setTopoExpanded = useBridgeStore((s) => s.setTopoExpanded)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [hoverId, setHoverId] = useState<string | null>(null)
  const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('force')
  const [groupFilter, setGroupFilter] = useState<'all' | NodeGroup>('all')
  const [searchText, setSearchText] = useState('')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [quickPrompt, setQuickPrompt] = useState('')
  const [sending, setSending] = useState(false)
  const [pulseTarget, setPulseTarget] = useState<string | null>(null)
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

  const graphSpec = useMemo(() => {
    const slotStatus = (slot: NativeSlotId): { status: TopoNode['status']; label: string; online: boolean } => {
      const d = dock?.[slot]
      if (!d || d.status === 'missing') return { status: 'offline', label: '未启动', online: false }
      if (d.status === 'docked' || d.status === 'hidden') return { status: 'online', label: '已吸附在线', online: true }
      if (d.status === 'maximized') return { status: 'warn', label: '原生全屏中', online: true }
      if (d.status === 'free') return { status: 'warn', label: '自由脱壳中', online: true }
      return { status: 'warn', label: '运行中(建议大格)', online: true }
    }

    const intelCount = (intel?.trending.length ?? 0) + (intel?.radar.length ?? 0)
    const sharedList = ensembles.filter((e) => e.role === 'shared')

    // 统计任务板中各节点真实消息流量
    const trafficMap = new Map<string, number>()
    for (const b of board) {
      const k = (b.ensembleId ?? b.to ?? '').toLowerCase()
      trafficMap.set(k, (trafficMap.get(k) ?? 0) + 1)
    }
    const getTraffic = (key: string): number => trafficMap.get(key.toLowerCase()) ?? 0

    const cmdSt = slotStatus('command')
    const doubaoSt = slotStatus('doubao')
    const geminiSt = slotStatus('gemini')
    const ag2St = slotStatus('antigravity2')
    const minSt = slotStatus('feishuMinutes')
    const obsSt = slotStatus('obsidian')
    const ghSt = slotStatus('githubDesktop')

    type RawNode = Omit<TopoNode, 'ax' | 'ay' | 'x' | 'y' | 'vx' | 'vy'> & {
      forceX: number
      forceY: number
    }

    const rawNodes: RawNode[] = [
      {
        id: 'commander',
        label: '指挥官',
        group: 'human',
        forceX: CX,
        forceY: 22,
        r: 10,
        detail: '决策中枢与 HITL 人工确认（派单绝不自动回车）',
        status: 'online',
        statusLabel: '在线指挥',
        pinned: true
      },
      {
        id: 'command',
        label: '反重力总控',
        group: 'ai',
        forceX: CX,
        forceY: 72,
        r: cmdSt.online ? 13.5 : 11,
        detail: 'Main Ensemble · 统筹拆解任务与跨引擎调度',
        status: cmdSt.status,
        statusLabel: cmdSt.label,
        deck: 1,
        slot: 'command',
        nativeSlot: 'command'
      },
      {
        id: 'doubao',
        label: '豆包',
        group: 'ai',
        forceX: 74,
        forceY: 112,
        r: doubaoSt.online ? 11.5 : 8.5,
        detail: 'AI 专职编队 · 中文对话、文案与视觉创意',
        status: doubaoSt.status,
        statusLabel: doubaoSt.label,
        deck: 1,
        slot: 'doubao',
        nativeSlot: 'doubao'
      },
      {
        id: 'gemini',
        label: 'Gemini',
        group: 'ai',
        forceX: 112,
        forceY: 162,
        r: geminiSt.online ? 11.5 : 8.5,
        detail: 'AI 专职编队 · 超长上下文、多模态梳理与 M8 交叉审稿',
        status: geminiSt.status,
        statusLabel: geminiSt.label,
        deck: 1,
        slot: 'gemini',
        nativeSlot: 'gemini'
      },
      {
        id: 'ag2',
        label: '反重力2',
        group: 'ai',
        forceX: 62,
        forceY: 198,
        r: ag2St.online ? 10 : 8,
        detail: 'AI 专职编队 · 并行子会话与红蓝对抗实验',
        status: ag2St.status,
        statusLabel: ag2St.label,
        deck: 1,
        slot: 'antigravity2',
        nativeSlot: 'antigravity2'
      },
      {
        id: 'board',
        label: '共享留言板',
        group: 'shared',
        forceX: CX,
        forceY: 134,
        r: Math.min(13.5, 9 + Math.floor(board.length / 4)),
        detail: `Shared Message Board · 5 态流转（当前 ${board.length} 条记录）`,
        status: 'shared',
        statusLabel: `${board.length} 条任务`
      },
      ...(sharedList.length > 0
        ? sharedList.slice(0, 4).map((ens, i) => ({
            id: ens.id,
            label: ens.shortLabel,
            group: 'shared' as const,
            forceX: 164 + (i % 2) * 92,
            forceY: 174 + Math.floor(i / 2) * 36,
            r: 8.5,
            detail: ens.description,
            status: 'shared' as const,
            statusLabel: '一键共享编队',
            deck: ens.deck,
            slot: ens.targetSlot,
            ensembleId: ens.id
          }))
        : [
            {
              id: 'radar',
              label: '情报雷达',
              group: 'shared' as const,
              forceX: CX,
              forceY: 192,
              r: Math.min(12, 8.5 + Math.floor(intelCount / 8)),
              detail: `六路情报价值分级 · 实测 ${intelCount} 条`,
              status: 'shared' as const,
              statusLabel: `${intelCount} 条情报`,
              deck: 3 as DeckId,
              slot: 'radar' as SlotId
            }
          ]),
      {
        id: 'wiki',
        label: '飞书知识库',
        group: 'knowledge',
        forceX: 338,
        forceY: 96,
        r: 9,
        detail: '嵌入式持久网页会话视图（甲板②）',
        status: 'online',
        statusLabel: '网页视图',
        deck: 2,
        slot: 'feishuWiki'
      },
      {
        id: 'minutes',
        label: '飞书妙记',
        group: 'knowledge',
        forceX: 364,
        forceY: 152,
        r: minSt.online ? 11 : 8.5,
        detail: '桌面端实时语音转写与纪要提炼（甲板④）',
        status: minSt.status,
        statusLabel: minSt.label,
        deck: 4,
        slot: 'feishuMinutes',
        nativeSlot: 'feishuMinutes'
      },
      {
        id: 'obsidian',
        label: 'Obsidian',
        group: 'knowledge',
        forceX: 322,
        forceY: 192,
        r: obsSt.online ? 11 : 9,
        detail: '本地多库知识图谱与一键切库',
        status: obsSt.status,
        statusLabel: obsSt.label,
        deck: 2,
        slot: 'obsidian',
        nativeSlot: 'obsidian'
      },
      {
        id: 'github',
        label: 'GitHub',
        group: 'knowledge',
        forceX: 358,
        forceY: 236,
        r: ghSt.online ? 10.5 : 8.5,
        detail: 'GitHub Desktop + 主页 + 飙升雷达',
        status: ghSt.status,
        statusLabel: ghSt.label,
        deck: 2,
        slot: 'githubDesktop',
        nativeSlot: 'githubDesktop'
      }
    ]

    const projList = projects.slice(0, 4)
    projList.forEach((p, idx) => {
      const span = projList.length > 1 ? 236 / (projList.length - 1) : 0
      const fx = projList.length > 1 ? 92 + idx * span : CX
      rawNodes.push({
        id: p.id,
        label: p.name.length > 8 ? p.name.slice(0, 7) + '…' : p.name,
        group: 'project',
        forceX: fx,
        forceY: 256,
        r: Math.min(11.5, 8 + p.commits.length),
        detail: `${p.name} · ${p.branch ?? 'git'} · ↑${p.ahead} ↓${p.behind} ✎${p.changes}`,
        status: p.error ? 'warn' : 'project',
        statusLabel: p.error ? '仓库异常' : `↑${p.ahead} ↓${p.behind} ✎${p.changes}`,
        project: p
      })
    })

    // 按当前 layoutStyle 计算每节点锚点
    const byGroupCounter = new Map<string, number>()
    const groupTotals = new Map<string, number>()
    for (const rn of rawNodes) {
      const gk = rn.id === 'commander' || rn.id === 'command' ? rn.id : rn.group
      groupTotals.set(gk, (groupTotals.get(gk) ?? 0) + 1)
    }

    const baseNodes: Array<Omit<TopoNode, 'x' | 'y' | 'vx' | 'vy'>> = rawNodes.map((rn) => {
      const gk = rn.id === 'commander' || rn.id === 'command' ? rn.id : rn.group
      const idx = byGroupCounter.get(gk) ?? 0
      byGroupCounter.set(gk, idx + 1)
      const total = groupTotals.get(gk) ?? 1
      const { ax, ay } = computeAnchor(layoutStyle, rn, idx, total)
      return { ...rn, ax, ay }
    })

    const linkList: TopoEdge[] = [
      { from: 'commander', to: 'command', kind: 'human', active: true, weight: 2 },
      { from: 'commander', to: 'minutes', kind: 'human', active: minSt.online, weight: 1.4 },
      { from: 'commander', to: 'doubao', kind: 'human', active: doubaoSt.online, weight: 1.4 },
      { from: 'command', to: 'doubao', kind: 'ensemble', active: doubaoSt.online, weight: 1 + Math.min(2, getTraffic('doubao') * 0.4) },
      { from: 'command', to: 'gemini', kind: 'ensemble', active: geminiSt.online, weight: 1 + Math.min(2, getTraffic('gemini') * 0.4) },
      { from: 'command', to: 'ag2', kind: 'ensemble', active: ag2St.online, weight: 1 + Math.min(2, getTraffic('antigravity2') * 0.4) },
      { from: 'command', to: 'board', kind: 'ensemble', active: true, weight: 1.6 },
      { from: 'command', to: 'obsidian', kind: 'ensemble', active: obsSt.online, weight: 1.1 },
      { from: 'command', to: 'wiki', kind: 'ensemble', active: true, weight: 1.1 },
      { from: 'obsidian', to: 'github', kind: 'ensemble', active: ghSt.online, weight: 1.1 },
      { from: 'minutes', to: 'board', kind: 'ensemble', active: minSt.online, weight: 1.2 }
    ]

    for (const ens of sharedList.slice(0, 4)) {
      linkList.push({ from: 'board', to: ens.id, kind: 'shared', active: true, weight: 1.2 + Math.min(1.5, getTraffic(ens.id) * 0.35) })
      if (ens.action === 'minutes') linkList.push({ from: ens.id, to: 'minutes', kind: 'shared', active: true, weight: 1.1 })
      if (ens.action === 'm8-review') linkList.push({ from: ens.id, to: 'gemini', kind: 'shared', active: true, weight: 1.1 })
      if (ens.action === 'git-check') linkList.push({ from: ens.id, to: 'github', kind: 'shared', active: true, weight: 1.1 })
    }

    for (const p of projList) {
      linkList.push({ from: 'board', to: p.id, kind: 'ensemble', active: true, weight: 1 + Math.min(1.6, getTraffic(p.id) * 0.4) })
      if (p.vaultName) linkList.push({ from: 'obsidian', to: p.id, kind: 'ensemble', active: true, weight: 1 })
    }

    return { baseNodes, edges: linkList }
  }, [dock, projects, intel, board, ensembles, layoutStyle])

  edgesRef.current = graphSpec.edges

  useEffect(() => {
    const prevById = new Map(simNodesRef.current.map((n) => [n.id, n]))
    simNodesRef.current = graphSpec.baseNodes.map((b) => {
      const old = prevById.get(b.id)
      const keepUserPin = old?.userPinned && layoutStyle === 'force'
      return {
        ...b,
        x: old ? old.x : b.ax,
        y: old ? old.y : b.ay,
        vx: old ? old.vx : 0,
        vy: old ? old.vy : 0,
        userPinned: keepUserPin
      }
    })
    kickSim()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphSpec])

  const kickSim = (): void => {
    if (rafRef.current) return
    const step = (): void => {
      rafRef.current = 0
      const nodes = simNodesRef.current
      const byId = new Map(nodes.map((n) => [n.id, n]))

      // 仅力导向模式下施加节点斥力与弹簧边引力；轨道/层级模式平滑缓动吸附到精确轨道点
      if (layoutStyle === 'force') {
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i]
            const b = nodes[j]
            const dx = b.x - a.x
            const dy = b.y - a.y
            const distSq = dx * dx + dy * dy + 1
            const minDist = a.r + b.r + 24
            if (distSq < minDist * minDist * 2.1) {
              const dist = Math.sqrt(distSq)
              const f = Math.min(3.4, 440 / distSq)
              const fx = (dx / dist) * f
              const fy = (dy / dist) * f
              if (!a.pinned && !a.userPinned) {
                a.vx -= fx * 0.44
                a.vy -= fy * 0.44
              }
              if (!b.pinned && !b.userPinned) {
                b.vx += fx * 0.44
                b.vy += fy * 0.44
              }
            }
          }
        }

        for (const e of edgesRef.current) {
          const a = byId.get(e.from)
          const b = byId.get(e.to)
          if (!a || !b) continue
          const dx = b.x - a.x
          const dy = b.y - a.y
          const dist = Math.hypot(dx, dy) || 1
          const rest = e.kind === 'shared' ? 58 : 88
          const pull = (dist - rest) * 0.011
          const fx = (dx / dist) * pull
          const fy = (dy / dist) * pull
          if (!a.pinned && !a.userPinned) {
            a.vx += fx
            a.vy += fy
          }
          if (!b.pinned && !b.userPinned) {
            b.vx -= fx
            b.vy -= fy
          }
        }
      }

      let energy = 0
      for (const n of nodes) {
        const isDragged = dragRef.current?.type === 'node' && dragRef.current.nodeId === n.id
        if (isDragged || n.userPinned) {
          n.vx = 0
          n.vy = 0
          continue
        }
        const springK = layoutStyle === 'force' ? (n.pinned ? 0.22 : 0.085) : 0.18
        n.vx += (n.ax - n.x) * springK
        n.vy += (n.ay - n.y) * springK
        n.vx *= layoutStyle === 'force' ? 0.82 : 0.72
        n.vy *= layoutStyle === 'force' ? 0.82 : 0.72
        n.x = Math.max(24, Math.min(W - 24, n.x + n.vx))
        n.y = Math.max(18, Math.min(H - 18, n.y + n.vy))
        energy += Math.abs(n.vx) + Math.abs(n.vy)
      }

      setTick((t) => (t + 1) & 0xffff)
      if (energy > 0.08 || dragRef.current?.type === 'node') {
        rafRef.current = requestAnimationFrame(step)
      }
    }
    rafRef.current = requestAnimationFrame(step)
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg || !expanded) return
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.14 : -0.14
      setZoom((z) => Math.max(0.7, Math.min(2.4, +(z + delta).toFixed(2))))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [expanded])

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const clientToSvg = (clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * W
    const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * H
    return {
      x: (nx - CX - pan.x) / zoom + CX,
      y: (ny - CY - pan.y) / zoom + CY
    }
  }

  const onSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current
    if (!drag) return
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
      drag.moved = true
    }
    if (drag.type === 'node' && drag.nodeId) {
      const pt = clientToSvg(e.clientX, e.clientY)
      const n = simNodesRef.current.find((x) => x.id === drag.nodeId)
      if (n) {
        n.x = Math.max(22, Math.min(W - 22, pt.x))
        n.y = Math.max(18, Math.min(H - 18, pt.y))
        n.userPinned = true
        kickSim()
      }
    } else if (drag.type === 'pan' && expanded) {
      setPan({
        x: drag.panStartX + (e.clientX - drag.startX) * 0.45,
        y: drag.panStartY + (e.clientY - drag.startY) * 0.45
      })
    }
  }

  const onSvgPointerUp = (): void => {
    const drag = dragRef.current
    if (drag?.moved) {
      suppressClickRef.current = true
      requestAnimationFrame(() => {
        suppressClickRef.current = false
      })
    }
    dragRef.current = null
    if (drag?.type === 'node') kickSim()
  }

  const unlockAllPins = (): void => {
    for (const n of simNodesRef.current) n.userPinned = false
    kickSim()
    flashToast('星图节点已解锁并自动弹性重排')
  }

  const nodes = simNodesRef.current
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const q = searchText.trim().toLowerCase()
  const matchesFilter = (n: TopoNode): boolean => {
    if (groupFilter !== 'all' && n.group !== groupFilter) return false
    if (q && !`${n.label} ${n.detail} ${n.id}`.toLowerCase().includes(q)) return false
    return true
  }

  const activeFocusId = hoverId ?? selectedNode
  const inspectedNode = selectedNode ? byId.get(selectedNode) ?? null : null
  const hoveredNode = hoverId ? byId.get(hoverId) ?? null : null
  const quickTargetNode = inspectedNode ?? hoveredNode

  const relatedBoard = useMemo(() => {
    if (!inspectedNode) return []
    const key = inspectedNode.id.toLowerCase()
    const lbl = inspectedNode.label.toLowerCase()
    return board
      .filter((b) => {
        const hay = `${b.ensembleId ?? ''} ${b.from} ${b.to} ${b.text}`.toLowerCase()
        return hay.includes(key) || hay.includes(lbl)
      })
      .slice(0, 4)
  }, [board, inspectedNode])

  const handleInlineDispatch = async (slot: NativeSlotId): Promise<void> => {
    const text = quickPrompt.trim()
    if (!text || sending) return
    setSending(true)
    playSfx('click', sound)
    try {
      const res = await window.starbridge.dispatchText({
        to: slot,
        text,
        from: '星桥星图直连',
        ensembleId: slot,
        kind: 'dispatch'
      })
      if (res.ok) {
        setQuickPrompt('')
        setPulseTarget(slot === 'antigravity2' ? 'ag2' : slot)
        setTimeout(() => {
          setPulseTarget(null)
          if (expanded) setTopoExpanded(false)
        }, 420)
      }
      flashToast(res.detail ?? (res.ok ? '已直连派单（请按回车确认）' : '派单失败'))
    } finally {
      setSending(false)
    }
  }

  const counts = {
    ai: nodes.filter((n) => n.group === 'ai').length,
    shared: nodes.filter((n) => n.group === 'shared').length,
    project: nodes.filter((n) => n.group === 'project').length
  }

  const hasPinned = nodes.some((n) => n.userPinned)

  return (
    <div className={`topo-wrap ${expanded ? 'expanded' : ''}`}>
      {expanded && (
        <div className="topo-command-bar">
          <div className="topo-filter-pills">
            {(['all', 'human', 'ai', 'shared', 'project', 'knowledge'] as const).map((g) => (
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
                ['force', '🌌 力导向'],
                ['orbital', '🪐 同心轨'],
                ['hierarchy', '🧭 指挥链']
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                className={`mini-btn ${layoutStyle === k ? 'accent' : ''}`}
                onClick={() => {
                  playSfx('click', sound)
                  setLayoutStyle(k)
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="topo-zoom-controls">
            <input
              className="hud-input topo-search"
              placeholder="搜节点..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            {hasPinned && (
              <button className="mini-btn accent" onClick={unlockAllPins}>
                🔓 解锁
              </button>
            )}
            <button className="mini-btn" onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(2)))}>
              +
            </button>
            <button className="mini-btn" onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.2).toFixed(2)))}>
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

      <div className={`topo-stage-body ${expanded && inspectedNode ? 'with-inspector' : ''}`}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="topo-svg"
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => {
            if (!expanded) return
            dragRef.current = {
              type: 'pan',
              startX: e.clientX,
              startY: e.clientY,
              panStartX: pan.x,
              panStartY: pan.y,
              moved: false
            }
          }}
          onPointerMove={onSvgPointerMove}
          onPointerUp={onSvgPointerUp}
          onPointerLeave={onSvgPointerUp}
        >
          <g transform={`translate(${CX + pan.x} ${CY + pan.y}) scale(${zoom}) translate(${-CX} ${-CY})`}>
            {/* 宇宙雷达辅助轨道圈（同心轨道模式清晰展示，力导向模式微淡衬底） */}
            <g opacity={layoutStyle === 'orbital' ? 0.34 : 0.11} pointerEvents="none">
              <ellipse cx={CX} cy={CY} rx="96" ry="74" fill="none" stroke="var(--accent)" strokeWidth="0.8" strokeDasharray="4 4" />
              <ellipse cx={CX} cy={CY} rx="164" ry="114" fill="none" stroke="var(--accent)" strokeWidth="0.7" strokeDasharray="3 6" />
              <line x1={CX - 180} y1={CY} x2={CX + 180} y2={CY} stroke="var(--accent)" strokeWidth="0.4" />
              <line x1={CX} y1={CY - 125} x2={CX} y2={CY + 125} stroke="var(--accent)" strokeWidth="0.4" />
            </g>

            {/* 层级边捆绑（线宽映射真实任务板流量） */}
            {graphSpec.edges.map((e, i) => {
              const a = byId.get(e.from)
              const b = byId.get(e.to)
              if (!a || !b) return null
              const visA = matchesFilter(a)
              const visB = matchesFilter(b)
              const cx = ((a.x + b.x) / 2) * 0.66 + CX * 0.34
              const cy = ((a.y + b.y) / 2) * 0.66 + CY * 0.34
              const isPulsing = pulseTarget !== null && (e.to === pulseTarget || e.from === pulseTarget)
              const highlighted =
                visA && visB && (!activeFocusId || activeFocusId === e.from || activeFocusId === e.to)
              const stroke = isPulsing
                ? '#fbbf24'
                : e.kind === 'human'
                  ? '#34d399'
                  : e.kind === 'shared'
                    ? '#f87171'
                    : 'var(--accent)'
              const d = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
              return (
                <g key={`${e.from}-${e.to}-${i}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isPulsing ? 2.4 : highlighted && activeFocusId ? Math.max(1.7, e.weight) : e.weight}
                    opacity={isPulsing ? 0.96 : highlighted ? (e.active ? 0.68 : 0.24) : 0.06}
                  />
                  {(isPulsing || (expanded && e.active && effectiveFxTier === 'high' && i % 3 === 0)) && (
                    <circle r={isPulsing ? 2.8 : 1.7} fill={stroke} opacity="0.92">
                      <animateMotion dur={isPulsing ? '0.9s' : `${3.2 + (i % 4)}s`} repeatCount="indefinite" path={d} />
                    </circle>
                  )}
                </g>
              )
            })}

            {/* 星球编队节点 + 实时在线遥测光环 */}
            {nodes.map((n) => {
              const color = GROUP_COLORS[n.group]
              const matched = matchesFilter(n)
              const isHot = hoverId === n.id
              const isSelected = selectedNode === n.id
              const haloColor =
                n.status === 'online'
                  ? '#34d399'
                  : n.status === 'warn'
                    ? '#fbbf24'
                    : n.status === 'shared'
                      ? '#f87171'
                      : 'transparent'

              return (
                <g
                  key={n.id}
                  data-interactive="true"
                  style={{ cursor: 'grab' }}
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
                    if (n.deck && onJumpDeck) onJumpDeck(n.deck)
                    if (n.nativeSlot) void window.starbridge.focusSlot(n.nativeSlot)
                  }}
                >
                  {/* 实时在线遥测外环 */}
                  {haloColor !== 'transparent' && (
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={n.r + 3.2}
                      fill="none"
                      stroke={haloColor}
                      strokeWidth="0.9"
                      opacity={isSelected || isHot ? 0.95 : 0.42}
                    />
                  )}
                  {(isSelected || isHot) && (
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={n.r + 6.5}
                      fill="none"
                      stroke={color}
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                      opacity="0.92"
                    />
                  )}
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.r + (isHot ? 1.8 : 0)}
                    fill={color}
                    fillOpacity={n.status === 'offline' ? 0.36 : isHot || isSelected ? 0.98 : 0.84}
                    stroke={n.status === 'offline' ? '#94a3b8' : '#e2f1ff'}
                    strokeDasharray={n.status === 'offline' ? '2 2' : undefined}
                    strokeWidth={isSelected ? 1.8 : isHot ? 1.4 : 0.75}
                  />
                  {n.userPinned && (
                    <circle cx={n.x + n.r * 0.7} cy={n.y - n.r * 0.7} r="2.2" fill="#fbbf24" />
                  )}
                  <text
                    x={n.x}
                    y={n.y + n.r + 9.5}
                    textAnchor="middle"
                    fontSize={expanded ? 8.8 : 7.3}
                    fontWeight={isSelected || isHot ? 700 : 500}
                    fill="var(--text)"
                    opacity={activeFocusId && !isHot && !isSelected ? 0.48 : 0.96}
                  >
                    {n.label}
                  </text>
                </g>
              )
            })}
          </g>
        </svg>

        {/* 展开模式：右侧实操节点检视与直连派单面板 */}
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

            {/* 一键直达实操按钮组 */}
            <div className="topo-inspector-actions">
              {inspectedNode.nativeSlot && (
                <>
                  {inspectedNode.status === 'offline' ? (
                    <button
                      className="hud-btn primary"
                      onClick={async () => {
                        const r = await window.starbridge.launchSlot(inspectedNode.nativeSlot!)
                        flashToast(r.ok ? `正在启动 ${inspectedNode.label}` : r.error ?? '启动失败')
                      }}
                    >
                      🚀 启动应用
                    </button>
                  ) : (
                    <>
                      <button
                        className="hud-btn primary"
                        onClick={() => {
                          setTopoExpanded(false)
                          if (inspectedNode.deck && onJumpDeck) onJumpDeck(inspectedNode.deck)
                          void window.starbridge.focusSlot(inspectedNode.nativeSlot!)
                        }}
                      >
                        🎯 聚焦窗口
                      </button>
                      <button
                        className="hud-btn"
                        onClick={() => void window.starbridge.snapSlotBack(inspectedNode.nativeSlot!)}
                      >
                        🧲 吸回格位
                      </button>
                    </>
                  )}
                  <button
                    className="hud-btn"
                    onClick={() => {
                      setTopoExpanded(false)
                      void window.starbridge.toggleFocus(inspectedNode.nativeSlot!)
                    }}
                  >
                    ⤢ 放大此格
                  </button>
                </>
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
                    🚀 立即继续推进
                  </button>
                  <button
                    className="hud-btn"
                    onClick={() => void window.starbridge.openPathExternal(inspectedNode.project!.repoPath)}
                  >
                    📂 目录
                  </button>
                  <button
                    className="hud-btn"
                    onClick={() => void window.starbridge.openRepoInDesktop(inspectedNode.project!.repoPath)}
                  >
                    🐙 GH
                  </button>
                  {inspectedNode.project.vaultName && (
                    <button
                      className="hud-btn"
                      onClick={() => void window.starbridge.openObsidianVault(inspectedNode.project!.vaultName!)}
                    >
                      💎 Obsidian
                    </button>
                  )}
                </>
              )}

              {inspectedNode.deck && !inspectedNode.nativeSlot && (
                <button
                  className="hud-btn primary"
                  onClick={() => {
                    if (onJumpDeck) onJumpDeck(inspectedNode.deck!)
                  }}
                >
                  🧭 跳转至甲板 {inspectedNode.deck}
                </button>
              )}
            </div>

            {/* AI 引擎星图直连派单 */}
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

            {/* 关联任务板动态 */}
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

      {/* 底部：侧栏紧凑实操条 / 展开态图例 */}
      {!expanded && quickTargetNode ? (
        <div className="topo-quick-bar">
          <span className="topo-quick-label" title={quickTargetNode.detail}>
            <i style={{ color: GROUP_COLORS[quickTargetNode.group] }}>●</i> {quickTargetNode.label} · {quickTargetNode.statusLabel}
          </span>
          <div className="topo-quick-btns">
            {quickTargetNode.nativeSlot && (
              <button
                className="mini-btn accent"
                onClick={() => {
                  if (quickTargetNode.status === 'offline') {
                    void window.starbridge.launchSlot(quickTargetNode.nativeSlot!)
                  } else {
                    if (quickTargetNode.deck && onJumpDeck) onJumpDeck(quickTargetNode.deck)
                    void window.starbridge.focusSlot(quickTargetNode.nativeSlot!)
                  }
                }}
              >
                {quickTargetNode.status === 'offline' ? '启动' : '聚焦'}
              </button>
            )}
            {quickTargetNode.ensembleId && (
              <button
                className="mini-btn shared-btn"
                onClick={async () => {
                  const res = await window.starbridge.triggerEnsemble(quickTargetNode.ensembleId!)
                  flashToast(res.detail ?? `已触发 ${quickTargetNode.label}`)
                }}
              >
                触发
              </button>
            )}
            {quickTargetNode.project && (
              <button
                className="mini-btn accent"
                onClick={async () => {
                  const p = quickTargetNode.project!
                  const res = await window.starbridge.dispatchText({
                    to: 'command',
                    text: p.continuePrompt,
                    from: p.name,
                    ensembleId: p.id,
                    kind: 'continue'
                  })
                  flashToast(res.detail ?? '已送往总控')
                }}
              >
                继续
              </button>
            )}
            <button className="mini-btn" onClick={() => setTopoExpanded(true)}>
              详情
            </button>
          </div>
        </div>
      ) : (
        <div className="topo-legend">
          <span>
            <i style={{ color: '#34d399' }}>●</i> 指挥官{' '}
            <i style={{ color: '#38bdf8' }}>●</i> AI({counts.ai}){' '}
            <i style={{ color: '#f87171' }}>●</i> Shared({counts.shared}){' '}
            <i style={{ color: '#a78bfa' }}>●</i> 项目({counts.project}){' '}
            <i style={{ color: '#60a5fa' }}>●</i> 知识代码 · 单击节点可实操，拖拽可固定
          </span>
        </div>
      )}
    </div>
  )
}
