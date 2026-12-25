import React, { useMemo } from 'react'
import {
  BOARD_STATUS_LABELS,
  COMPANION_LABELS,
  PRESET_LABELS,
  THEME_LABELS,
  type CompanionStyle,
  type FxTier,
  type PresetId,
  type Rect,
  type ThemeId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

interface Props {
  rect: Rect
}

export const StatusBar: React.FC<Props> = React.memo(({ rect }) => {
  const vpn = useBridgeStore((s) => s.state?.vpn)
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const noiseCount = useBridgeStore((s) => s.state?.noise.length ?? 0)
  const preset = useBridgeStore((s) => s.state?.preset ?? 'default')
  const theme = useBridgeStore((s) => s.state?.theme ?? 'deep-space')
  const fxTier = useBridgeStore((s) => s.state?.fxTier ?? 'auto')
  const effectiveFxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'high')
  const companionStyle = useBridgeStore((s) => s.state?.companionStyle ?? 'auto')
  const effectiveCompanion = useBridgeStore((s) => s.state?.effectiveCompanion ?? 'astronaut')
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const onBattery = useBridgeStore((s) => s.state?.onBattery ?? false)
  const tagline = useBridgeStore((s) => s.state?.tagline ?? '')

  const toast = useBridgeStore((s) => s.toast)
  const gitOpen = useBridgeStore((s) => s.gitOpen)
  const setGitOpen = useBridgeStore((s) => s.setGitOpen)
  const noiseOpen = useBridgeStore((s) => s.noiseOpen)
  const setNoiseOpen = useBridgeStore((s) => s.setNoiseOpen)
  const setActiveTaskEntryId = useBridgeStore((s) => s.setActiveTaskEntryId)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const gitSummary = useMemo(
    () =>
      repos.reduce(
        (acc, r) => ({
          ahead: acc.ahead + r.ahead,
          behind: acc.behind + r.behind,
          changes: acc.changes + r.changes
        }),
        { ahead: 0, behind: 0, changes: 0 }
      ),
    [repos]
  )

  const openTasks = useMemo(() => board.filter((b) => b.status !== 'done').slice(0, 12), [board])

  if (!vpn) return null

  return (
    <footer
      className="status-bar"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    >
      <button
        className="status-pill"
        onClick={() => void window.starbridge.reconnectVpn()}
        title="点击检查 / 重连英国节点（兼容 7890 系统代理）"
      >
        <span
          className={`led ${
            vpn.status === 'ok' ? 'ok' : vpn.status === 'connecting' ? 'info' : 'warn'
          }`}
        />
        <span>VPN</span>
        <span className="mono">
          {vpn.node ? `${vpn.node}${vpn.delay ? ` ${vpn.delay}ms` : ''}` : vpn.detail ?? '未连接'}
        </span>
      </button>

      <button
        className={`status-pill ${gitOpen ? 'active' : ''}`}
        onClick={() => {
          setNoiseOpen(false)
          setGitOpen(!gitOpen)
        }}
      >
        <span>Git</span>
        <span className="mono">
          ↑{gitSummary.ahead} ↓{gitSummary.behind} ✎{gitSummary.changes}
        </span>
      </button>

      <button className="status-pill" onClick={() => void window.starbridge.openMinutes()}>
        <span>🎙 妙记</span>
      </button>

      <button
        className={`status-pill ${noiseOpen ? 'active' : ''}`}
        title="Not for human escalation：查看被自动降噪的低分情报、热键冲突与启动提示"
        onClick={() => {
          setGitOpen(false)
          setNoiseOpen(!noiseOpen)
        }}
      >
        <span>🔇 降噪</span>
        <span className="mono">{noiseCount}</span>
      </button>

      <div className="preset-group">
        {(['default', 'focus-code', 'meeting'] as PresetId[]).map((p) => (
          <button
            key={p}
            className={`hud-btn ${preset === p ? 'active' : ''}`}
            onClick={() => void window.starbridge.setPreset(p)}
          >
            {PRESET_LABELS[p]}
          </button>
        ))}
      </div>

      {/* 附件 2 升级：三套视觉主题整合为 1 个紧凑下拉选框，净省 ~135px 空间让给任务滚动确认条 */}
      <select
        className="hud-select"
        aria-label="切换舰桥主题"
        title="切换视觉语言主题（深空舰桥 / 全息蓝图 / 火星基地）"
        value={theme}
        onChange={(e) => {
          playSfx('click', sound)
          void window.starbridge.setTheme(e.target.value as ThemeId)
        }}
      >
        {(['deep-space', 'holo-blueprint', 'mars-outpost'] as ThemeId[]).map((t) => (
          <option key={t} value={t}>
            主题:{THEME_LABELS[t]}
          </option>
        ))}
      </select>

      {/* 双风格伴飞指针切换 */}
      <select
        className="hud-select"
        title={`当前生效光标伴飞：${effectiveCompanion}`}
        value={companionStyle}
        onChange={(e) => void window.starbridge.setCompanionStyle(e.target.value as CompanionStyle)}
      >
        {(['auto', 'astronaut', 'mech-bot', 'off'] as CompanionStyle[]).map((c) => (
          <option key={c} value={c}>
            {c === 'auto'
              ? `伴飞:${effectiveCompanion === 'astronaut' ? '宇航员' : '机器人'}`
              : COMPANION_LABELS[c]}
          </option>
        ))}
      </select>

      {/* 动效性能分级 & 静音 */}
      <select
        className="hud-select"
        title={`当前生效动效档位：${effectiveFxTier}${onBattery ? '（电池模式）' : ''}`}
        value={fxTier}
        onChange={(e) => void window.starbridge.setFxTier(e.target.value as 'auto' | FxTier)}
      >
        <option value="auto">动效:{effectiveFxTier}</option>
        <option value="high">动效:高</option>
        <option value="mid">动效:中</option>
        <option value="low">动效:低</option>
      </select>

      <button
        className="hud-btn"
        title="一键静音 / 开启科幻音效"
        onClick={() => void window.starbridge.setSound(!sound)}
      >
        {sound ? '🔊' : '🔇'}
      </button>

      {/* 附件 1 升级：右侧空白区改为可点击确认的「任务板实时滚动条」+ 一键交主 Agent 接管 */}
      <div className="status-task-zone">
        {toast ? (
          <div className="status-toast-pill" title={toast}>
            {toast}
          </div>
        ) : openTasks.length > 0 ? (
          <>
            <button
              className="mini-btn accent status-triage-btn"
              title="将当前全部待办与 Git 快照一键交由左侧「反重力·总控」主 Agent 按 L1/L2/L3 护栏自动分诊处理"
              onClick={async () => {
                playSfx('click', sound)
                const res = await window.starbridge.dispatchAutoTriage()
                flashToast(res.detail ?? '已发给主 Agent 自动接管分诊')
              }}
            >
              🤖 接管({openTasks.length})
            </button>
            <div className="status-task-marquee" title="悬停暂停；单击任意待办弹出操作确认卡片">
              <div
                className={`status-task-track ${openTasks.length <= 1 ? 'single' : ''}`}
              >
                {(openTasks.length > 1 ? [...openTasks, ...openTasks] : openTasks).map((item, idx) => (
                  <button
                    key={`${item.id}-${idx}`}
                    className="status-task-chip"
                    tabIndex={-1}
                    onClick={() => {
                      playSfx('click', sound)
                      setActiveTaskEntryId(item.id)
                    }}
                  >
                    <span className={`board-status-badge s-${item.status}`}>
                      {BOARD_STATUS_LABELS[item.status]}
                    </span>
                    <span className="status-task-from">{item.from}</span>
                    <span className="status-task-title">
                      {item.title ?? item.text.slice(0, 32)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="tagline" title={tagline}>
            ✓ 全部任务已清零 · {tagline}
          </div>
        )}
      </div>
    </footer>
  )
})
