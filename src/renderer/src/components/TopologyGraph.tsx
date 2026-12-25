import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { DeckId, SlotId } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'

interface Props {
  expanded?: boolean
  onJumpDeck?: (deck: DeckId) => void
  onJumpSlot?: (slot: SlotId) => void
}

interface TopoNode {
  id: string
  label: string
  group: 'human' | 'ai' | 'project' | 'knowledge' | 'shared'
  ax: number // 语义锚点 x
  ay: number // 语义锚点 y
  x: number
  y: number
  vx: number
  vy: number
  r: number
  detail: string
  deck?: DeckId
  slot?: SlotId
  pinned?: boolean
}

interface TopoEdge {
  from: string
  to: string
  kind: 'human' | 'ensemble' | 'shared'
  active: boolean
}

const GROUP_COLORS: Record<TopoNode['group'], string> = {
  human: '#34d399',
  ai: '#38bdf8',
  project: '#a78bfa',
  knowledge: '#60a5fa',
  shared: '#f87171' // 致敬 METR 图里的 Shared 珊瑚红共享编队
}

const W = 380
const H = 266

/**
 * 交互式 METR 风格力导向物理 + 层级边捆绑星桥通信拓扑图：
 * - Verlet/Spring 物理引擎（库仑斥力 + 边弹簧引力 + 语义锚点弱拉力 + 阻尼，静止动能 < 0.08 自动停帧 -> 0% 核显空闲消耗）；
 * - 支持鼠标拖拽任意星球实时弹簧联动、点击节点高亮连边并联动过滤任务板、双击跳转甲板；
 * - 展开模态窗支持滚轮缩放与拖拽平移。
 */
export const TopologyGraph: React.FC<Props> = ({ expanded = false, onJumpDeck, onJumpSlot }) => {
  const dock = useBridgeStore((s) => s.state?.dock)
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const intel = useBridgeStore((s) => s.state?.intel)
  const boardCount = useBridgeStore((s) => s.state?.board.length ?? 0)
  const ensembles = useBridgeStore((s) => s.state?.ensembles ?? [])
  const effectiveFxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const selectedNode = useBridgeStore((s) => s.selectedEnsembleNode)
  const setSelectedNode = useBridgeStore((s) => s.setSelectedEnsembleNode)

  const [hoverId, setHoverId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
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
    const isOnline = (slot: SlotId): boolean => {
      const d = dock?.[slot as keyof typeof dock]
      return d?.status === 'docked' || d?.status === 'overflow' || d?.status === 'hidden'
    }
    const intelCount = (intel?.trending.length ?? 0) + (intel?.radar.length ?? 0)
    const sharedList = ensembles.filter((e) => e.role === 'shared')

    const baseNodes: Array<Omit<TopoNode, 'x' | 'y' | 'vx' | 'vy'>> = [
      { id: 'commander', label: '指挥官', group: 'human', ax: 190, ay: 22, r: 9.5, detail: '决策与 HITL 人工确认', pinned: true },
      { id: 'command', label: '反重力总控', group: 'ai', ax: 190, ay: 68, r: isOnline('command') ? 13 : 10.5, detail: 'Main Ensemble · 总控调度引擎', deck: 1, slot: 'command' },

      // 左翼：AI 专职舰队
      { id: 'doubao', label: '豆包', group: 'ai', ax: 62, ay: 108, r: isOnline('doubao') ? 10.5 : 8, detail: 'AI 专职编队 · 中文与角色执行', deck: 1, slot: 'doubao' },
      { id: 'gemini', label: 'Gemini', group: 'ai', ax: 94, ay: 152, r: isOnline('gemini') ? 10.5 : 8, detail: 'AI 专职编队 · 长上下文与交叉审稿', deck: 1, slot: 'gemini' },
      { id: 'ag2', label: '反重力2', group: 'ai', ax: 54, ay: 184, r: isOnline('antigravity2') ? 9.5 : 7.5, detail: '并行子会话 / M8 红蓝对抗', deck: 1, slot: 'antigravity2' },

      // 中轴：METR 珊瑚红共享编队（Shared）
      { id: 'board', label: '共享留言板', group: 'shared', ax: 190, ay: 126, r: Math.min(13, 8.5 + Math.floor(boardCount / 4)), detail: `Shared Message Board · ${boardCount} 条任务流转` },
      ...(sharedList.length > 0
        ? sharedList.slice(0, 4).map((ens, i) => ({
            id: ens.id,
            label: ens.shortLabel,
            group: 'shared' as const,
            ax: 146 + (i % 2) * 88,
            ay: 162 + Math.floor(i / 2) * 34,
            r: 7.5,
            detail: ens.description,
            deck: ens.deck,
            slot: ens.targetSlot
          }))
        : [
            { id: 'radar', label: '情报雷达', group: 'shared' as const, ax: 190, ay: 184, r: Math.min(12, 8 + Math.floor(intelCount / 8)), detail: `情报分级 · ${intelCount} 条`, deck: 3 as DeckId, slot: 'radar' as SlotId }
          ]),

      // 右翼：知识与代码
      { id: 'wiki', label: '飞书知识库', group: 'knowledge', ax: 308, ay: 92, r: 8.5, detail: '网页持久会话视图', deck: 2, slot: 'feishuWiki' },
      { id: 'minutes', label: '飞书妙记', group: 'knowledge', ax: 330, ay: 144, r: isOnline('feishuMinutes') ? 10.5 : 8, detail: '桌面端实时转写 + 纪要', deck: 4, slot: 'feishuMinutes' },
      { id: 'obsidian', label: 'Obsidian', group: 'knowledge', ax: 294, ay: 176, r: isOnline('obsidian') ? 10.5 : 8.5, detail: 'OneBrain 多库知识图谱', deck: 2, slot: 'obsidian' },
      { id: 'github', label: 'GitHub', group: 'knowledge', ax: 326, ay: 218, r: isOnline('githubDesktop') ? 10 : 8.5, detail: 'Desktop + 主页 + 飙升雷达', deck: 2, slot: 'githubDesktop' }
    ]

    // 底部：动态子项目编队（最多 4 个）
    const projList = projects.slice(0, 4)
    projList.forEach((p, idx) => {
      const span = projList.length > 1 ? 210 / (projList.length - 1) : 0
      const ax = projList.length > 1 ? 85 + idx * span : 190
      baseNodes.push({
        id: p.id,
        label: p.name.length > 8 ? p.name.slice(0, 7) + '…' : p.name,
        group: 'project',
        ax,
        ay: 238,
        r: Math.min(11, 7.5 + p.commits.length),
        detail: `${p.name} · ${p.branch ?? 'git'} · ↑${p.ahead} ↓${p.behind} ✎${p.changes}`
      })
    })

    const linkList: TopoEdge[] = [
      { from: 'commander', to: 'command', kind: 'human', active: true },
      { from: 'commander', to: 'minutes', kind: 'human', active: isOnline('feishuMinutes') },
      { from: 'commander', to: 'doubao', kind: 'human', active: isOnline('doubao') },
      { from: 'command', to: 'doubao', kind: 'ensemble', active: isOnline('doubao') },
      { from: 'command', to: 'gemini', kind: 'ensemble', active: isOnline('gemini') },
      { from: 'command', to: 'ag2', kind: 'ensemble', active: isOnline('antigravity2') },
      { from: 'command', to: 'board', kind: 'ensemble', active: true },
      { from: 'command', to: 'obsidian', kind: 'ensemble', active: true },
      { from: 'command', to: 'wiki', kind: 'ensemble', active: true },
      { from: 'obsidian', to: 'github', kind: 'ensemble', active: true },
      { from: 'minutes', to: 'board', kind: 'ensemble', active: isOnline('feishuMinutes') }
    ]

    for (const ens of sharedList.slice(0, 4)) {
      linkList.push({ from: 'board', to: ens.id, kind: 'shared', active: true })
      if (ens.action === 'minutes') linkList.push({ from: ens.id, to: 'minutes', kind: 'shared', active: true })
      if (ens.action === 'm8-review') linkList.push({ from: ens.id, to: 'gemini', kind: 'shared', active: true })
      if (ens.action === 'git-check') linkList.push({ from: ens.id, to: 'github', kind: 'shared', active: true })
    }

    for (const p of projList) {
      linkList.push({ from: 'board', to: p.id, kind: 'ensemble', active: true })
      linkList.push({ from: 'obsidian', to: p.id, kind: 'ensemble', active: Boolean(p.vaultName) })
    }

    return { baseNodes, edges: linkList }
  }, [dock, projects, intel, boardCount, ensembles])

  edgesRef.current = graphSpec.edges

  // 同步节点数组并保留已存在的物理坐标
  useEffect(() => {
    const prevById = new Map(simNodesRef.current.map((n) => [n.id, n]))
    simNodesRef.current = graphSpec.baseNodes.map((b) => {
      const old = prevById.get(b.id)
      return {
        ...b,
        x: old ? old.x : b.ax,
        y: old ? old.y : b.ay,
        vx: old ? old.vx : 0,
        vy: old ? old.vy : 0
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

      // 1. 节点间短距斥力（防重叠）
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i]
          const b = nodes[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const distSq = dx * dx + dy * dy + 1
          const minDist = a.r + b.r + 22
          if (distSq < minDist * minDist * 2.2) {
            const dist = Math.sqrt(distSq)
            const f = Math.min(3.5, 420 / distSq)
            const fx = (dx / dist) * f
            const fy = (dy / dist) * f
            if (!a.pinned) {
              a.vx -= fx * 0.45
              a.vy -= fy * 0.45
            }
            if (!b.pinned) {
              b.vx += fx * 0.45
              b.vy += fy * 0.45
            }
          }
        }
      }

      // 2. 弹簧边引力（始终读取最新 edgesRef，防止闭包陈旧）
      for (const e of edgesRef.current) {
        const a = byId.get(e.from)
        const b = byId.get(e.to)
        if (!a || !b) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const dist = Math.hypot(dx, dy) || 1
        const rest = e.kind === 'shared' ? 54 : 84
        const pull = (dist - rest) * 0.012
        const fx = (dx / dist) * pull
        const fy = (dy / dist) * pull
        if (!a.pinned) {
          a.vx += fx
          a.vy += fy
        }
        if (!b.pinned) {
          b.vx -= fx
          b.vy -= fy
        }
      }

      // 3. 语义锚点弹性回归 + 阻尼积分
      let energy = 0
      for (const n of nodes) {
        const isDragged = dragRef.current?.type === 'node' && dragRef.current.nodeId === n.id
        if (n.pinned || isDragged) {
          n.vx = 0
          n.vy = 0
          continue
        }
        n.vx += (n.ax - n.x) * 0.08
        n.vy += (n.ay - n.y) * 0.08
        n.vx *= 0.82
        n.vy *= 0.82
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
      const delta = e.deltaY < 0 ? 0.12 : -0.12
      setZoom((z) => Math.max(0.75, Math.min(2.2, +(z + delta).toFixed(2))))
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
      x: (nx - W / 2 - pan.x) / zoom + W / 2,
      y: (ny - H / 2 - pan.y) / zoom + H / 2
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
        n.x = Math.max(20, Math.min(W - 20, pt.x))
        n.y = Math.max(16, Math.min(H - 16, pt.y))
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
    if (drag?.type === 'node') {
      dragRef.current = null
      kickSim()
    } else {
      dragRef.current = null
    }
  }

  const nodes = simNodesRef.current
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const activeFocusId = hoverId ?? selectedNode
  const activeNodeObj = activeFocusId ? byId.get(activeFocusId) : null

  const counts = {
    ai: nodes.filter((n) => n.group === 'ai').length,
    shared: nodes.filter((n) => n.group === 'shared').length,
    project: nodes.filter((n) => n.group === 'project').length
  }

  return (
    <div className={`topo-wrap ${expanded ? 'expanded' : ''}`}>
      {expanded && (
        <div className="topo-toolbar">
          <span>可拖拽任意星球节点 · 滚轮缩放 · 单击联动筛选任务板 · 双击跳转甲板</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className="mini-btn" onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))}>
              +
            </button>
            <button className="mini-btn" onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.2).toFixed(2)))}>
              -
            </button>
            <button
              className="mini-btn"
              onClick={() => {
                setZoom(1)
                setPan({ x: 0, y: 0 })
                setSelectedNode(null)
              }}
            >
              重置视图
            </button>
          </div>
        </div>
      )}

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
        <g transform={`translate(${W / 2 + pan.x} ${H / 2 + pan.y}) scale(${zoom}) translate(${-W / 2} ${-H / 2})`}>
          {/* 层级边捆绑（向中心枢纽 190,132 聚束，还原 METR 弧线感） */}
          {graphSpec.edges.map((e, i) => {
            const a = byId.get(e.from)
            const b = byId.get(e.to)
            if (!a || !b) return null
            const cx = ((a.x + b.x) / 2) * 0.66 + 190 * 0.34
            const cy = ((a.y + b.y) / 2) * 0.66 + 132 * 0.34
            const highlighted = !activeFocusId || activeFocusId === e.from || activeFocusId === e.to
            const stroke =
              e.kind === 'human' ? '#34d399' : e.kind === 'shared' ? '#f87171' : 'var(--accent)'
            const d = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
            return (
              <g key={`${e.from}-${e.to}-${i}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={highlighted && activeFocusId ? 1.7 : e.kind === 'human' ? 1.45 : 1.05}
                  opacity={highlighted ? (e.active ? 0.66 : 0.24) : 0.08}
                />
                {expanded && e.active && effectiveFxTier === 'high' && i % 4 === 0 && (
                  <circle r="1.7" fill={stroke} opacity="0.88">
                    <animateMotion dur={`${3.4 + (i % 4)}s`} repeatCount="indefinite" path={d} />
                  </circle>
                )}
              </g>
            )
          })}

          {/* 星球编队节点 */}
          {nodes.map((n) => {
            const color = GROUP_COLORS[n.group]
            const isHot = hoverId === n.id
            const isSelected = selectedNode === n.id
            return (
              <g
                key={n.id}
                data-interactive="true"
                style={{ cursor: 'grab' }}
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
                  setSelectedNode(n.id)
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  if (n.deck && onJumpDeck) onJumpDeck(n.deck)
                  if (n.slot && onJumpSlot) onJumpSlot(n.slot)
                }}
              >
                {(isSelected || isHot) && (
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.r + 5}
                    fill="none"
                    stroke={color}
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                    opacity="0.9"
                  />
                )}
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={n.r + (isHot ? 2 : 0)}
                  fill={color}
                  fillOpacity={isHot || isSelected ? 0.96 : 0.8}
                  stroke="#e2f1ff"
                  strokeWidth={isSelected ? 1.8 : isHot ? 1.4 : 0.7}
                />
                <text
                  x={n.x}
                  y={n.y + n.r + 9}
                  textAnchor="middle"
                  fontSize={expanded ? 9 : 7.3}
                  fill="var(--text)"
                  opacity={activeFocusId && !isHot && !isSelected ? 0.45 : 0.96}
                >
                  {n.label}
                </text>
              </g>
            )
          })}
        </g>
      </svg>

      <div className="topo-legend">
        {activeNodeObj ? (
          <span style={{ color: 'var(--accent)' }}>
            {activeNodeObj.label}：{activeNodeObj.detail}（单击筛任务板 · 双击跳甲板）
          </span>
        ) : (
          <span>
            <i style={{ color: '#34d399' }}>●</i> 指挥官{' '}
            <i style={{ color: '#38bdf8' }}>●</i> AI({counts.ai}){' '}
            <i style={{ color: '#f87171' }}>●</i> Shared({counts.shared}){' '}
            <i style={{ color: '#a78bfa' }}>●</i> 项目({counts.project}){' '}
            <i style={{ color: '#60a5fa' }}>●</i> 知识代码
          </span>
        )}
      </div>
    </div>
  )
}
