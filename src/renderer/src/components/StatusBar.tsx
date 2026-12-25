import React, { useMemo } from 'react'
import {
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
        <span>🔇 降噪池</span>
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

      {/* 三套主题视觉语言切换 */}
      <div className="preset-group">
        {(['deep-space', 'holo-blueprint', 'mars-outpost'] as ThemeId[]).map((t) => (
          <button
            key={t}
            className={`hud-btn ${theme === t ? 'active' : ''}`}
            onClick={() => {
              playSfx('click', sound)
              void window.starbridge.setTheme(t)
            }}
          >
            {THEME_LABELS[t]}
          </button>
        ))}
      </div>

      {/* 双风格伴飞指针切换（宇航员太空步 / 战术机器人 / 自动 / 关） */}
      <select
        className="hud-select"
        title={`当前生效光标伴飞：${effectiveCompanion}（深空自动=太空步宇航员，蓝图/火星自动=战术机器人）`}
        value={companionStyle}
        onChange={(e) => void window.starbridge.setCompanionStyle(e.target.value as CompanionStyle)}
      >
        {(['auto', 'astronaut', 'mech-bot', 'off'] as CompanionStyle[]).map((c) => (
          <option key={c} value={c}>
            {c === 'auto'
              ? `伴飞:自动(${effectiveCompanion === 'astronaut' ? '宇航员' : '机器人'})`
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
        <option value="auto">动效:自动({effectiveFxTier})</option>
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

      <div className="tagline" title={toast ?? tagline}>
        {toast ?? tagline}
      </div>
    </footer>
  )
})
