import React, { useEffect, useMemo, useState } from 'react'
import {
  DECK_LABELS,
  NATIVE_SLOTS,
  PRESET_LABELS,
  SLOT_LABELS,
  type DeckId,
  type NativeSlotId,
  type PresetId,
  type Rect,
  type ShellState,
  type SlotId
} from '@shared/types'

const NATIVE_SET = new Set<string>(NATIVE_SLOTS)

const MODE_LABELS = {
  deck: '舰桥 + 甲板',
  panorama: '全景平铺',
  dual: '双屏舰桥'
} as const

const WEB_P2_HINTS: Record<string, string> = {
  feishuWiki: 'P2 接入飞书知识库网页视图（持久登录会话）',
  githubHome: 'P2 接入 GitHub 个人仓库主页视图',
  xList: 'P2 接入 X 关注列表实时滚动视图',
  trending: 'P2 接入 GitHub Trending + 近 7 日飙升仓库',
  radar: 'P2 接入 HN / Hugging Face / arXiv / 写作 04-Insight 灵感雷达'
}

function rectStyle(r: Rect): React.CSSProperties {
  return { left: r.x, top: r.y, width: r.w, height: r.h }
}

export default function App(): React.ReactElement {
  const [state, setState] = useState<ShellState | null>(null)
  const [gitOpen, setGitOpen] = useState(false)

  useEffect(() => {
    void window.starbridge.getState().then((s) => {
      if (s) setState(s)
    })
    const off = window.starbridge.onState((next) => setState(next))
    return off
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && state?.focus) {
        void window.starbridge.toggleFocus(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state?.focus])

  const gitSummary = useMemo(() => {
    const repos = state?.repos ?? []
    return repos.reduce(
      (acc, r) => ({
        ahead: acc.ahead + r.ahead,
        behind: acc.behind + r.behind,
        changes: acc.changes + r.changes
      }),
      { ahead: 0, behind: 0, changes: 0 }
    )
  }, [state?.repos])

  if (!state) {
    return (
      <div className="hud-root" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: '#38bdf8', fontFamily: 'var(--font-mono)' }}>
          正在初始化星桥舰桥...
        </div>
      </div>
    )
  }

  const { layout } = state
  const slotEntries = Object.entries(layout.slots) as [SlotId, Rect][]

  return (
    <div className="hud-root">
      {/* 顶部情报跑马灯 & 甲板栏 */}
      {layout.regions.ticker && (
        <header className="ticker-bar" style={rectStyle(layout.regions.ticker)}>
          <div className="brand-chip">
            <span>✦ 星桥 ONE-BRAIN BRIDGE</span>
            <span className="mode-pill">{MODE_LABELS[state.mode]}</span>
          </div>

          {state.mode === 'deck' && (
            <nav className="deck-tabs no-drag">
              {([1, 2, 3, 4] as DeckId[]).map((d) => (
                <button
                  key={d}
                  className={`deck-tab ${state.deck === d && state.preset === 'default' ? 'active' : ''}`}
                  onClick={() => void window.starbridge.setDeck(d)}
                >
                  <kbd>^{d}</kbd>
                  <span>{DECK_LABELS[d]}</span>
                </button>
              ))}
            </nav>
          )}

          <div className="ticker-feed">
            情报跑马灯（P2 接入）：X 关注列表 ▸ GitHub 飙升仓库 ▸ 前沿科技雷达 · 主机 {state.machine}
          </div>

          <div className="win-controls no-drag">
            <button
              className="hud-btn"
              title="重新吸附所有原生窗口 (Ctrl+Shift+R)"
              onClick={() => void window.starbridge.redockAll()}
            >
              重新吸附
            </button>
            <button
              className="hud-btn"
              title="重新运行点火自检"
              onClick={() => void window.starbridge.rerunBoot()}
            >
              自检
            </button>
            <button
              className="hud-btn"
              onClick={() => void window.starbridge.windowAction('minimize')}
            >
              ─
            </button>
            <button
              className="hud-btn"
              onClick={() => void window.starbridge.windowAction('maximize')}
            >
              □
            </button>
            <button
              className="hud-btn danger"
              onClick={() => void window.starbridge.windowAction('close')}
            >
              ✕
            </button>
          </div>
        </header>
      )}

      {/* 格位容器 */}
      {slotEntries.map(([slotId, rect]) => {
        const isNative = NATIVE_SET.has(slotId)
        const dock = isNative ? state.dock[slotId as NativeSlotId] : undefined
        const isFocused = state.focus === slotId
        const ledClass = !isNative
          ? 'info'
          : dock?.status === 'docked'
            ? 'ok'
            : dock?.status === 'overflow'
              ? 'warn'
              : 'fail'

        return (
          <section key={slotId} className="hud-box" style={rectStyle(rect)}>
            <div
              className="slot-header"
              onDoubleClick={() => void window.starbridge.toggleFocus(slotId)}
              title="双击放大聚焦 / Esc 还原"
            >
              <div className="slot-title-group">
                <span className={`led ${ledClass}`} />
                <span className="slot-name">{SLOT_LABELS[slotId]}</span>
                {dock?.title && <span className="slot-sub">· {dock.title}</span>}
              </div>
              <div className="slot-actions">
                {isNative && dock?.status === 'missing' && (
                  <button
                    className="mini-btn"
                    onClick={() => void window.starbridge.launchSlot(slotId as NativeSlotId)}
                  >
                    启动
                  </button>
                )}
                {isNative && dock && dock.status !== 'missing' && (
                  <>
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.focusSlot(slotId as NativeSlotId)}
                    >
                      聚焦
                    </button>
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.detachSlot(slotId as NativeSlotId)}
                      title="解除吸附，自由拖动"
                    >
                      解绑
                    </button>
                  </>
                )}
                <button
                  className="mini-btn"
                  onClick={() => void window.starbridge.toggleFocus(slotId)}
                >
                  {isFocused ? '还原' : '⤢'}
                </button>
              </div>
            </div>

            <div className={`slot-body ${isNative ? 'docked-bg' : ''}`}>
              {isNative ? (
                dock?.status === 'docked' || dock?.status === 'overflow' ? (
                  <>
                    <div style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      原生窗口已吸附到此格位
                    </div>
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
                        className="hud-btn"
                        onClick={() => void window.starbridge.launchSlot(slotId as NativeSlotId)}
                      >
                        启动 {SLOT_LABELS[slotId]}
                      </button>
                      <button className="hud-btn" onClick={() => void window.starbridge.redockAll()}>
                        扫描吸附
                      </button>
                    </div>
                  </>
                )
              ) : (
                <>
                  <div style={{ color: 'var(--accent)', fontWeight: 600 }}>{SLOT_LABELS[slotId]}</div>
                  <div style={{ maxWidth: 260, lineHeight: 1.5 }}>{WEB_P2_HINTS[slotId]}</div>
                </>
              )}
            </div>
          </section>
        )
      })}

      {/* 右侧栏 1：长期项目进度卡 */}
      {layout.regions.sidebarProjects && (
        <aside className="hud-box side-panel" style={rectStyle(layout.regions.sidebarProjects)}>
          <div className="side-head">
            <span>长期项目进度</span>
            <button className="mini-btn" onClick={() => void window.starbridge.refreshGit()}>
              刷新
            </button>
          </div>
          <div className="side-content">
            {state.repos.length === 0 ? (
              <div style={{ color: 'var(--muted)' }}>未配置项目仓库</div>
            ) : (
              state.repos.map((repo) => (
                <div key={repo.path} className="repo-card">
                  <div className="repo-card-top">
                    <span className="repo-name">{repo.name}</span>
                    <span className="repo-badges">
                      {repo.error
                        ? '异常'
                        : `↑${repo.ahead} ↓${repo.behind} ✎${repo.changes}`}
                    </span>
                  </div>
                  <div className="repo-commit" title={repo.lastCommit?.subject ?? repo.error}>
                    {repo.error
                      ? repo.error
                      : repo.lastCommit
                        ? `${repo.lastCommit.hash} ${repo.lastCommit.subject}`
                        : '暂无提交'}
                  </div>
                  <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.openRepoInDesktop(repo.path)}
                    >
                      GitHub Desktop
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* 右侧栏 2：迷你切换小框（预留） */}
      {layout.regions.sidebarMini && (
        <aside className="hud-box side-panel" style={rectStyle(layout.regions.sidebarMini)}>
          <div className="side-head">
            <span>迷你切换框 · 扩展位</span>
            <span style={{ fontSize: 10, color: 'var(--muted)' }}>P2</span>
          </div>
          <div className="side-content" style={{ justifyContent: 'center', color: 'var(--muted)' }}>
            预留给新接入 AI Agent 或与主舞台格位 ⇄ 互换。
          </div>
        </aside>
      )}

      {/* 右侧栏 3：操作说明与工作流脉络 */}
      {layout.regions.sidebarGuide && (
        <aside className="hud-box side-panel" style={rectStyle(layout.regions.sidebarGuide)}>
          <div className="side-head">
            <span>操作指引 & 脉络</span>
            <span style={{ fontSize: 10, color: 'var(--muted)' }}>P1</span>
          </div>
          <div className="side-content">
            <ul className="guide-list">
              <li>
                <span>切换 4 块甲板</span>
                <kbd>Ctrl+1~4</kbd>
              </li>
              <li>
                <span>一键重新吸附</span>
                <kbd>Ctrl+Shift+R</kbd>
              </li>
              <li>
                <span>唤回整个舰桥</span>
                <kbd>Ctrl+Shift+Space</kbd>
              </li>
              <li>
                <span>放大聚焦格位</span>
                <kbd>双击标题栏</kbd>
              </li>
              <li>
                <span>退出聚焦放大</span>
                <kbd>Esc</kbd>
              </li>
            </ul>
            <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4, lineHeight: 1.45 }}>
              退出星桥会自动释放全部原生窗口绑定，不影响各软件独立运行。
            </div>
          </div>
        </aside>
      )}

      {/* 底部状态栏 */}
      {layout.regions.status && (
        <footer className="status-bar" style={rectStyle(layout.regions.status)}>
          <button
            className="status-pill"
            onClick={() => void window.starbridge.reconnectVpn()}
            title="点击重连英国首选节点"
          >
            <span
              className={`led ${
                state.vpn.status === 'ok'
                  ? 'ok'
                  : state.vpn.status === 'connecting'
                    ? 'info'
                    : 'warn'
              }`}
            />
            <span>VPN</span>
            <span className="mono">
              {state.vpn.node
                ? `${state.vpn.node}${state.vpn.delay ? ` ${state.vpn.delay}ms` : ''}`
                : state.vpn.detail ?? '未连接'}
            </span>
          </button>

          <button
            className="status-pill"
            onClick={() => setGitOpen((v) => !v)}
            title="查看各仓库 Git 状态并在 GitHub Desktop 打开"
          >
            <span>Git</span>
            <span className="mono">
              ↑{gitSummary.ahead} ↓{gitSummary.behind} ✎{gitSummary.changes}
            </span>
          </button>

          <button
            className="status-pill"
            onClick={() => void window.starbridge.openMinutes()}
            title="跳到飞书妙记部件"
          >
            <span>🎙 妙记</span>
          </button>

          <div className="preset-group">
            {(['default', 'focus-code', 'meeting'] as PresetId[]).map((p) => (
              <button
                key={p}
                className={`hud-btn ${state.preset === p ? 'active' : ''}`}
                onClick={() => void window.starbridge.setPreset(p)}
              >
                {PRESET_LABELS[p]}
              </button>
            ))}
          </div>

          <div className="tagline" title={state.tagline}>
            {state.tagline}
          </div>
        </footer>
      )}

      {/* Git 仓库详情弹出层 */}
      {gitOpen && (
        <div className="git-popover">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ color: 'var(--accent)' }}>仓库状态总览（只读）</strong>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="mini-btn" onClick={() => void window.starbridge.refreshGit()}>
                刷新
              </button>
              <button className="mini-btn" onClick={() => setGitOpen(false)}>
                关闭
              </button>
            </div>
          </div>
          {state.repos.map((r) => (
            <div key={r.path} className="repo-card">
              <div className="repo-card-top">
                <span className="repo-name">
                  {r.name} {r.branch ? `(${r.branch})` : ''}
                </span>
                <span className="repo-badges">
                  ↑{r.ahead} ↓{r.behind} ✎{r.changes}
                </span>
              </div>
              <div className="repo-commit">{r.lastCommit ? `${r.lastCommit.hash} ${r.lastCommit.subject}` : r.error ?? ''}</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  className="mini-btn"
                  onClick={() => void window.starbridge.openRepoInDesktop(r.path)}
                >
                  在 GitHub Desktop 打开
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 点火自检序列覆盖层 */}
      {!state.booted && (
        <div className="boot-overlay">
          <div className="boot-card">
            <div className="boot-title">✦ 星桥 ONE-BRAIN BRIDGE · 点火自检</div>
            <div className="boot-sub">{state.tagline}</div>
            <div className="boot-list">
              {state.boot.map((item) => {
                const led =
                  item.status === 'ok'
                    ? 'ok'
                    : item.status === 'running'
                      ? 'info'
                      : item.status === 'warn'
                        ? 'warn'
                        : item.status === 'fail'
                          ? 'fail'
                          : 'info'
                return (
                  <div key={item.id} className="boot-row">
                    <div className="boot-row-left">
                      <span className={`led ${led}`} />
                      <span>{item.label}</span>
                    </div>
                    <span className="boot-detail">{item.detail ?? item.status}</span>
                  </div>
                )
              })}
            </div>
            <div className="boot-actions">
              <button className="hud-btn" onClick={() => void window.starbridge.dismissBoot()}>
                跳过等待，直接进入舰桥
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
