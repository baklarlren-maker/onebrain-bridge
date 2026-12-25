import React, { useMemo, useState } from 'react'
import type { DeckId, ShellState, SlotId } from '@shared/types'

interface Props {
  state: ShellState
  expanded?: boolean
  onJumpDeck?: (deck: DeckId) => void
  onJumpSlot?: (slot: SlotId) => void
}

interface TopoNode {
  id: string
  label: string
  group: 'human' | 'ai' | 'project' | 'knowledge' | 'shared'
  x: number
  y: number
  r: number
  detail: string
  deck?: DeckId
  slot?: SlotId
}

interface TopoEdge {
  from: string
  to: string
  kind: 'human' | 'ensemble'
  active: boolean
}

const GROUP_COLORS: Record<TopoNode['group'], string> = {
  human: '#34d399',
  ai: '#38bdf8',
  project: '#a78bfa',
  knowledge: '#60a5fa',
  shared: '#f87171' // 致敬 METR 图里的 Shared 珊瑚红共享编队
}

/**
 * METR 风格力导向 + 层级边捆绑星桥通信拓扑图。
 * 节点大小映射真实活跃度（窗口在线 / 仓库提交 / 情报置顶 / 留言板消息），绿线=人工主控指令，灰青捆绑弧=跨工具联动。
 */
export const TopologyGraph: React.FC<Props> = ({ state, expanded = false, onJumpDeck, onJumpSlot }) => {
  const [hoverId, setHoverId] = useState<string | null>(null)

  const { nodes, edges } = useMemo(() => {
    const isOnline = (slot: SlotId): boolean => {
      const d = state.dock[slot as keyof typeof state.dock]
      return d?.status === 'docked' || d?.status === 'overflow' || d?.status === 'hidden'
    }
    const novelProj = state.projects.find((p) => p.name.includes('写小说') || p.repoPath.endsWith('写作'))
    const ipProj = state.projects.find((p) => p.name.includes('清清 IP'))
    const novelCommits = novelProj?.commits.length ?? 0
    const ipCommits = ipProj?.commits.length ?? 0
    const intelCount = state.intel.trending.length + state.intel.radar.length
    const boardCount = state.board.length

    const list: TopoNode[] = [
      { id: 'commander', label: '指挥官', group: 'human', x: 180, y: 24, r: 10, detail: '决策与 HITL 人工确认' },
      { id: 'command', label: '反重力总控', group: 'ai', x: 180, y: 74, r: isOnline('command') ? 14 : 11, detail: 'Main Ensemble · 总控调度引擎', deck: 1, slot: 'command' },

      // 左翼：AI 舰队
      { id: 'doubao', label: '豆包', group: 'ai', x: 64, y: 122, r: isOnline('doubao') ? 11 : 8, detail: 'AI 指挥甲板 · 半自动派单', deck: 1, slot: 'doubao' },
      { id: 'gemini', label: 'Gemini', group: 'ai', x: 112, y: 156, r: isOnline('gemini') ? 11 : 8, detail: 'AI 指挥甲板 · 半自动派单', deck: 1, slot: 'gemini' },
      { id: 'ag2', label: '反重力2', group: 'ai', x: 60, y: 184, r: isOnline('antigravity2') ? 10 : 7, detail: 'Conversations API 真自动会话', deck: 1, slot: 'antigravity2' },

      // 中轴：Shared 共享编队（红）
      { id: 'board', label: '共享留言板', group: 'shared', x: 180, y: 138, r: Math.min(13, 8 + Math.floor(boardCount / 3)), detail: `Shared Message Board · ${boardCount} 条记录` },
      { id: 'radar', label: '情报雷达', group: 'shared', x: 180, y: 196, r: Math.min(13, 8 + Math.floor(intelCount / 8)), detail: `Shared 情报分级 · 实测 ${intelCount} 条`, deck: 3, slot: 'radar' },

      // 右翼：知识与代码
      { id: 'wiki', label: '飞书知识库', group: 'knowledge', x: 288, y: 110, r: 9, detail: '网页持久会话视图', deck: 2, slot: 'feishuWiki' },
      { id: 'minutes', label: '飞书妙记', group: 'knowledge', x: 306, y: 158, r: isOnline('feishuMinutes') ? 11 : 8, detail: '电脑端实时转写 + 纪要', deck: 4, slot: 'feishuMinutes' },
      { id: 'obsidian', label: 'Obsidian', group: 'knowledge', x: 254, y: 178, r: isOnline('obsidian') ? 11 : 9, detail: 'OneBrain 多库知识图谱', deck: 2, slot: 'obsidian' },
      { id: 'github', label: 'GitHub', group: 'knowledge', x: 292, y: 214, r: isOnline('githubDesktop') ? 11 : 9, detail: 'Desktop + 主页 + 飙升雷达', deck: 2, slot: 'githubDesktop' },

      // 底部：长期项目编队
      { id: 'novel', label: '写小说', group: 'project', x: 118, y: 230, r: Math.min(12, 8 + novelCommits), detail: `ethnos-saga · 最近 ${novelCommits} 条提交` },
      { id: 'qingqing', label: '清清IP', group: 'project', x: 238, y: 232, r: Math.min(12, 8 + ipCommits), detail: `IP内容版本2 · 最近 ${ipCommits} 条提交` }
    ]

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
      { from: 'board', to: 'novel', kind: 'ensemble', active: true },
      { from: 'board', to: 'qingqing', kind: 'ensemble', active: true },
      { from: 'board', to: 'radar', kind: 'ensemble', active: intelCount > 0 },
      { from: 'radar', to: 'novel', kind: 'ensemble', active: intelCount > 0 },
      { from: 'radar', to: 'github', kind: 'ensemble', active: intelCount > 0 },
      { from: 'obsidian', to: 'github', kind: 'ensemble', active: true },
      { from: 'obsidian', to: 'novel', kind: 'ensemble', active: true },
      { from: 'obsidian', to: 'qingqing', kind: 'ensemble', active: true },
      { from: 'minutes', to: 'board', kind: 'ensemble', active: isOnline('feishuMinutes') }
    ]

    return { nodes: list, edges: linkList }
  }, [state.dock, state.projects, state.intel, state.board])

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const hovered = hoverId ? byId.get(hoverId) : null

  return (
    <div className={`topo-wrap ${expanded ? 'expanded' : ''}`}>
      <svg viewBox="0 0 360 256" className="topo-svg" preserveAspectRatio="xMidYMid meet">
        {/* 层级边捆绑（经中心枢纽 180,136 弯曲聚束） */}
        {edges.map((e, i) => {
          const a = byId.get(e.from)
          const b = byId.get(e.to)
          if (!a || !b) return null
          const cx = ((a.x + b.x) / 2) * 0.68 + 180 * 0.32
          const cy = ((a.y + b.y) / 2) * 0.68 + 132 * 0.32
          const highlighted = !hoverId || hoverId === e.from || hoverId === e.to
          const stroke = e.kind === 'human' ? '#34d399' : 'var(--accent)'
          const d = `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`
          return (
            <g key={i}>
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={e.kind === 'human' ? 1.5 : 1.05}
                opacity={highlighted ? (e.active ? 0.58 : 0.22) : 0.08}
              />
              {e.active && state.effectiveFxTier !== 'low' && i % 3 === 0 && (
                <circle r="1.8" fill={stroke} opacity="0.85">
                  <animateMotion dur={`${3.2 + (i % 4)}s`} repeatCount="indefinite" path={d} />
                </circle>
              )}
            </g>
          )
        })}

        {/* 星球节点 */}
        {nodes.map((n) => {
          const color = GROUP_COLORS[n.group]
          const isHot = hoverId === n.id
          return (
            <g
              key={n.id}
              data-interactive="true"
              style={{ cursor: n.deck ? 'pointer' : 'default' }}
              onMouseEnter={() => setHoverId(n.id)}
              onMouseLeave={() => setHoverId(null)}
              onClick={() => {
                if (n.deck && onJumpDeck) onJumpDeck(n.deck)
                if (n.slot && onJumpSlot) onJumpSlot(n.slot)
              }}
            >
              <circle
                cx={n.x}
                cy={n.y}
                r={n.r + (isHot ? 3 : 0)}
                fill={color}
                fillOpacity={isHot ? 0.95 : 0.78}
                stroke="#e2f1ff"
                strokeWidth={isHot ? 1.6 : 0.7}
              />
              <text
                x={n.x}
                y={n.y + n.r + 9}
                textAnchor="middle"
                fontSize={expanded ? 9 : 7.5}
                fill="var(--text)"
                opacity={hoverId && !isHot ? 0.55 : 0.95}
              >
                {n.label}
              </text>
            </g>
          )
        })}
      </svg>

      <div className="topo-legend">
        {hovered ? (
          <span style={{ color: 'var(--accent)' }}>
            {hovered.label}：{hovered.detail}
          </span>
        ) : (
          <span>
            <i style={{ color: '#34d399' }}>●</i> 指挥官{' '}
            <i style={{ color: '#38bdf8' }}>●</i> AI舰队{' '}
            <i style={{ color: '#f87171' }}>●</i> 共享编队{' '}
            <i style={{ color: '#a78bfa' }}>●</i> 项目{' '}
            <i style={{ color: '#60a5fa' }}>●</i> 知识代码
          </span>
        )}
      </div>
    </div>
  )
}
