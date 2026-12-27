import React, { useMemo } from 'react'
import {
  BOARD_STATUS_LABELS,
  COMPANION_LABELS,
  PRESET_LABELS,
  THEME_LABELS,
  TINT_SHIELD_LABELS,
  type CompanionStyle,
  type FxTier,
  type PresetId,
  type Rect,
  type ThemeId,
  type TintShieldLevel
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
  const intel = useBridgeStore((s) => s.state?.intel)
  const noiseCount = useBridgeStore((s) => s.state?.noise.length ?? 0)
  const preset = useBridgeStore((s) => s.state?.preset ?? 'default')
  const theme = useBridgeStore((s) => s.state?.theme ?? 'deep-space')
  const tintShield = useBridgeStore((s) => s.state?.tintShield ?? 'off')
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
  const setGitModalRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const openIngestAdvisor = useBridgeStore((s) => s.openIngestAdvisor)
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

  const ambientFeed = useMemo(() => {
    const pills: Array<{
      id: string
      badge: string
      badgeClass: string
      label: string
      onClick: () => void
    }> = []

    for (const r of repos) {
      const parts = [
        r.behind > 0 ? `${r.behind}版待拉回` : '',
        r.changes > 0 ? `${r.changes}处待存档` : '',
        r.ahead > 0 ? `${r.ahead}版待传云端` : ''
      ].filter(Boolean)
      const hasPending = parts.length > 0
      pills.push({
        id: `repo:${r.path}`,
        badge: hasPending ? '待同步' : '已同步',
        badgeClass: r.behind > 0 ? 's-queued' : hasPending ? 's-review' : 's-done',
        label: `${r.name} ${hasPending ? parts.join(' · ') : '✓本机与云端一致'}`,
        onClick: () => setGitModalRepoPath(r.path)
      })
    }

    const doneRecent = board.filter((b) => b.status === 'done').slice(0, 3)
    for (const b of doneRecent) {
      pills.push({
        id: `done:${b.id}`,
        badge: '已结案',
        badgeClass: 's-done',
        label: `${b.from}→${b.to} · ${b.title ?? b.text.slice(0, 28)}`,
        onClick: () => setActiveTaskEntryId(b.id)
      })
    }

    const hotIntel = [
      ...(intel?.trending.filter((x) => x.escalated).slice(0, 2) ?? []),
      ...(intel?.radar.filter((x) => x.escalated).slice(0, 3) ?? [])
    ]
    for (const it of hotIntel) {
      pills.push({
        id: `intel:${it.id}`,
        badge: `🔥${it.score}分`,
        badgeClass: 's-running',
        label: it.title,
        onClick: () => void window.starbridge.openPathExternal(it.url)
      })
    }

    return pills
  }, [repos, board, intel, setGitModalRepoPath, setActiveTaskEntryId])

  if (!vpn) return null

  return (
    <footer
      className="status-bar"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    >
      <button
        className="status-pill"
        onClick={async () => {
          playSfx('click', sound)
          flashToast('正在实测本地代理外网连通延迟...')
          const res = await window.starbridge.probeVpn('probe')
          flashToast(res.detail)
        }}
        onContextMenu={async (e) => {
          e.preventDefault()
          playSfx('click', sound)
          const res = await window.starbridge.probeVpn('wake')
          flashToast(res.detail)
        }}
        title="左键：实测当前系统代理 / VPN 外网连通延迟并刷新端口｜右键：一键唤起或置前代理客户端窗口"
      >
        <span
          className={`led ${
            vpn.status === 'ok' ? 'ok' : vpn.status === 'connecting' ? 'info' : 'warn'
          }`}
        />
        <span>VPN</span>
        <span className="mono">
          {vpn.node ? `${vpn.node}${vpn.delay ? ` · ${vpn.delay}ms` : ''}` : vpn.detail ?? '未连接'}
        </span>
      </button>

      <button
        className={`status-pill ${gitOpen ? 'active' : ''}`}
        title="点击打开「全仓中文同步总参谋 & 逐仓闯关向导」：大白话看懂改了什么、选推荐方案、一键自动执行"
        onClick={() => {
          setNoiseOpen(false)
          setGitOpen(!gitOpen)
        }}
      >
        <span>
          {gitSummary.changes === 0 && gitSummary.ahead === 0 && gitSummary.behind === 0
            ? `🟢 版本同步：${repos.length}仓全部一致`
            : `🧭 版本同步：${[
                gitSummary.behind > 0 ? `${gitSummary.behind}版待拉` : '',
                gitSummary.changes > 0 ? `${gitSummary.changes}处待存` : '',
                gitSummary.ahead > 0 ? `${gitSummary.ahead}版待传` : ''
              ]
                .filter(Boolean)
                .join(' · ')}`}
        </span>
      </button>

      <button
        className="status-pill"
        title="打开统一「智能入库判断舱」：导入 PDF/Word/Excel 文档或剪贴板内容，自动跨 8 库查重、推荐目录并可顺手同步 GitHub"
        onClick={() => {
          playSfx('click', sound)
          openIngestAdvisor({
            title: '',
            url: 'local://starbridge-note',
            source: '底栏智能入库',
            markdownBody: ''
          })
        }}
      >
        <span>📥 智能入库</span>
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

      {/* 三套完整差异化视觉主题（深空舰桥 / 机甲纪元 / 火星殖民）+ 全域融色护盾 + 一键外部软件深色统一 */}
      <select
        className="hud-select"
        aria-label="切换舰桥主题"
        title="切换全域视觉语言主题（深空舰桥 / 机甲纪元 / 火星殖民），自动联动 Win11 窗口发光边框、网页皮肤与对应交互世界"
        value={theme}
        onChange={(e) => {
          playSfx('click', sound)
          void window.starbridge.setTheme(e.target.value as ThemeId)
        }}
      >
        {(['deep-space', 'cyber-mech', 'mars-outpost'] as ThemeId[]).map((t) => (
          <option key={t} value={t}>
            主题:{THEME_LABELS[t]}
          </option>
        ))}
      </select>

      <select
        className="hud-select"
        aria-label="切换全域融色滤光罩"
        title="0延迟点击穿透主题融色滤光罩：柔化反重力/飞书等亮白窗口刺眼反差，统一全屏座舱色调"
        value={tintShield}
        onChange={(e) => {
          playSfx('click', sound)
          void window.starbridge.setTintShield(e.target.value as TintShieldLevel)
        }}
      >
        {(['off', 'soft', 'deep'] as TintShieldLevel[]).map((lv) => (
          <option key={lv} value={lv}>
            🛡 {TINT_SHIELD_LABELS[lv]}
          </option>
        ))}
      </select>

      <button
        className="hud-btn"
        title="一键将本机 Obsidian (8库) 与反重力编辑器同步为原生深色底，并提示飞书深色快捷键"
        onClick={async () => {
          playSfx('click', sound)
          const res = await window.starbridge.syncExternalDarkTheme()
          flashToast(res.detail)
        }}
      >
        🌗 深色统一
      </button>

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
        ) : ambientFeed.length > 0 ? (
          <>
            <span className="status-clear-tag" title={tagline}>
              ✓ 待办清零
            </span>
            <div className="status-task-marquee" title="悬停暂停；点击任一仓库弹出 Git 面板，点击情报直达原文">
              <div className={`status-task-track ${ambientFeed.length <= 1 ? 'single' : ''}`}>
                {(ambientFeed.length > 1 ? [...ambientFeed, ...ambientFeed] : ambientFeed).map((pill, idx) => (
                  <button
                    key={`${pill.id}-${idx}`}
                    className="status-task-chip"
                    tabIndex={-1}
                    onClick={() => {
                      playSfx('click', sound)
                      pill.onClick()
                    }}
                  >
                    <span className={`board-status-badge ${pill.badgeClass}`}>{pill.badge}</span>
                    <span className="status-task-title">{pill.label}</span>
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
