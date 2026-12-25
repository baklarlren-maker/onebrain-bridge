import React from 'react'
import {
  BOARD_NEXT_STATUS,
  BOARD_STATUS_LABELS,
  type NativeSlotId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

function resolveTargetSlot(to: string): NativeSlotId {
  const low = to.toLowerCase()
  if (low.includes('豆包') || low.includes('doubao')) return 'doubao'
  if (low.includes('gemini')) return 'gemini'
  if (low.includes('obsidian')) return 'obsidian'
  if (low.includes('github')) return 'githubDesktop'
  if (low.includes('飞书') || low.includes('妙记')) return 'feishuMinutes'
  return 'command'
}

/**
 * 底部任务板滚动条点击后的快捷操作确认浮层（附件 1 专属闭环）
 */
export const TaskConfirmPopover: React.FC = () => {
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const activeId = useBridgeStore((s) => s.activeTaskEntryId)
  const setActiveId = useBridgeStore((s) => s.setActiveTaskEntryId)
  const flashToast = useBridgeStore((s) => s.flashToast)

  if (!activeId) return null
  const entry = board.find((b) => b.id === activeId)
  if (!entry) return null

  const nextStatus = BOARD_NEXT_STATUS[entry.status]

  return (
    <div className="modal-backdrop" onClick={() => setActiveId(null)}>
      <div className="modal-card task-confirm-card" onClick={(e) => e.stopPropagation()}>
        <div className="git-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span className={`board-status-badge s-${entry.status}`}>
              {BOARD_STATUS_LABELS[entry.status]}
            </span>
            {entry.riskLevel && <span className="ticker-badge">{entry.riskLevel}</span>}
            <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {entry.title ?? `${entry.from} → ${entry.to}`}
            </strong>
          </div>
          <button className="hud-btn" onClick={() => setActiveId(null)}>
            关闭 (Esc)
          </button>
        </div>

        <div className="task-confirm-meta">
          <span>来源：{entry.from} → {entry.to}</span>
          <span className="mono">#{entry.id} · {entry.ts.replace('T', ' ').slice(5, 16)}</span>
        </div>

        <div className="task-confirm-body">{entry.text}</div>

        {entry.resolution && (
          <div className="task-confirm-resolution">
            <b>处理结论：</b>
            {entry.resolution}
          </div>
        )}

        {entry.artifacts && entry.artifacts.length > 0 && (
          <div className="board-artifacts">
            {entry.artifacts.map((art) => (
              <button
                key={art}
                className="mini-btn"
                onClick={() => void window.starbridge.openPathExternal(art)}
              >
                📎 {art.split(/[\\/]/).pop()}
              </button>
            ))}
          </div>
        )}

        <div className="task-confirm-actions">
          <button
            className="hud-btn primary"
            onClick={async () => {
              playSfx('click', sound)
              const targetSlot = resolveTargetSlot(entry.to)
              setActiveId(null)
              const res = await window.starbridge.dispatchText({
                to: targetSlot,
                text: entry.text,
                from: entry.from,
                ensembleId: entry.ensembleId,
                kind: entry.kind
              })
              flashToast(res.detail ?? '已重新派发至目标窗口')
            }}
          >
            ▶ 确认重新执行
          </button>

          <button
            className="hud-btn"
            onClick={async () => {
              playSfx('click', sound)
              setActiveId(null)
              const prompt = `【单条任务主 Agent 自动处理】请按 L1/L2/L3 护栏处理工单 #${entry.id}（${entry.from} → ${entry.to}），完成后用 starbridge.ps1 -Action board-update -TaskId ${entry.id} 回写状态与结论：\n${entry.text}`
              const res = await window.starbridge.dispatchText({
                to: 'command',
                text: prompt,
                from: '底栏任务确认',
                ensembleId: entry.ensembleId ?? 'command',
                kind: 'review'
              })
              flashToast(res.detail ?? '已移交主 Agent 自动处理')
            }}
          >
            🤖 交主 Agent 处理
          </button>

          {entry.status !== 'done' && (
            <button
              className="hud-btn"
              onClick={() => {
                playSfx('click', sound)
                void window.starbridge.advanceBoardStatus(entry.id)
                flashToast(`状态已推进至：${BOARD_STATUS_LABELS[nextStatus]}`)
              }}
            >
              → {BOARD_STATUS_LABELS[nextStatus]}
            </button>
          )}

          {entry.status !== 'done' && (
            <button
              className="hud-btn"
              onClick={() => {
                playSfx('click', sound)
                void window.starbridge.updateBoardStatus(entry.id, 'done')
                setActiveId(null)
                flashToast(`✓ 已结案工单 #${entry.id}`)
              }}
            >
              ✓ 标为完成
            </button>
          )}

          <button
            className="hud-btn danger"
            onClick={async () => {
              playSfx('click', sound)
              await window.starbridge.deleteBoardEntry(entry.id)
              setActiveId(null)
              flashToast(`🗑 已删除工单 #${entry.id}`)
            }}
          >
            🗑 删除
          </button>
        </div>
      </div>
    </div>
  )
}
