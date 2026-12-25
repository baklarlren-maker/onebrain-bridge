import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DECK_SLOTS } from '@shared/layout'
import {
  DECK_LABELS,
  NATIVE_SLOTS,
  PRESET_LABELS,
  SLOT_LABELS,
  THEME_LABELS,
  type DeckId,
  type FxEvent,
  type FxTier,
  type IntelItem,
  type NativeSlotId,
  type PresetId,
  type Rect,
  type ShellState,
  type SlotId,
  type ThemeId
} from '@shared/types'
import { AstronautCursor } from './components/AstronautCursor'
import { SettingsModal } from './components/SettingsModal'
import { StarfieldBg } from './components/StarfieldBg'
import { TopologyGraph } from './components/TopologyGraph'
import { playSfx } from './sound'

const NATIVE_SET = new Set<string>(NATIVE_SLOTS)

const MODE_LABELS = {
  deck: '舰桥 + 甲板',
  panorama: '全景平铺',
  dual: '双屏舰桥'
} as const

const SOURCE_LABELS: Record<IntelItem['source'], string> = {
  trending: 'GH Trending',
  'github-rising': 'GH 7日飙升',
  hn: 'HN',
  hf: 'HF 论文',
  arxiv: 'arXiv',
  'local-insight': '写作灵感卡'
}

function rectStyle(r: Rect): React.CSSProperties {
  return { left: r.x, top: r.y, width: r.w, height: r.h }
}

export default function App(): React.ReactElement {
  const [state, setState] = useState<ShellState | null>(null)
  const [gitOpen, setGitOpen] = useState(false)
  const [topoExpanded, setTopoExpanded] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [projTab, setProjTab] = useState<'projects' | 'board'>('projects')
  const [guideTab, setGuideTab] = useState<'topo' | 'guide'>('topo')
  const [showFoldedIntel, setShowFoldedIntel] = useState(false)
  const [xInput, setXInput] = useState('')
  const [dispatchTo, setDispatchTo] = useState<NativeSlotId>('doubao')
  const [dispatchText, setDispatchText] = useState('')
  const [coolingId, setCoolingId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const prevBootedRef = useRef(false)

  const flashToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800)
  }, [])

  useEffect(() => {
    void window.starbridge.getState().then((s) => {
      if (s) setState(s)
    })
    const offState = window.starbridge.onState((next) => {
      setState(next)
      if (!prevBootedRef.current && next.booted) {
        prevBootedRef.current = true
        playSfx('boot', next.sound)
      }
    })
    const offFx = window.starbridge.onFx((fx: FxEvent) => {
      setState((cur) => {
        if (cur) playSfx(fx.type, cur.sound)
        return cur
      })
    })
    return () => {
      offState()
      offFx()
    }
  }, [])

  useEffect(() => {
    if (state?.theme) {
      document.documentElement.setAttribute('data-theme', state.theme)
    }
  }, [state?.theme])

  // 弹出层打开时临时暂停 WebContentsView，避免遮挡弹层
  useEffect(() => {
    void window.starbridge.setOverlayPaused(gitOpen || topoExpanded || settingsOpen)
  }, [gitOpen, topoExpanded, settingsOpen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false)
        else if (topoExpanded) setTopoExpanded(false)
        else if (gitOpen) setGitOpen(false)
        else if (state?.focus) void window.starbridge.toggleFocus(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state?.focus, topoExpanded, gitOpen, settingsOpen])

  const onLowFps = useCallback((low: boolean) => {
    void window.starbridge.reportLowFps(low)
  }, [])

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

  const tickerItems = useMemo(() => {
    if (!state) return []
    const hot = [
      ...state.intel.trending.filter((x) => x.escalated),
      ...state.intel.radar.filter((x) => x.escalated)
    ]
    return (hot.length > 0 ? hot : [...state.intel.trending.slice(0, 4), ...state.intel.radar.slice(0, 4)]).slice(0, 12)
  }, [state])

  if (!state) {
    return (
      <div className="hud-root" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
          正在初始化星桥舰桥...
        </div>
      </div>
    )
  }

  const { layout } = state
  const slotEntries = Object.entries(layout.slots) as [SlotId, Rect][]

  const handleQuickDispatch = async (): Promise<void> => {
    const txt = dispatchText.trim()
    if (!txt) return
    playSfx('click', state.sound)
    const res = await window.starbridge.dispatchText({ to: dispatchTo, text: txt, from: '星桥舰桥' })
    setDispatchText('')
    flashToast(res.detail ?? (res.ok ? '已粘贴' : '派单失败'))
  }

  const renderIntelList = (items: IntelItem[], errorMsg?: string): React.ReactElement => {
    const escalated = items.filter((x) => x.escalated)
    const folded = items.filter((x) => !x.escalated)
    const visible = showFoldedIntel ? items : escalated.length > 0 ? escalated : items.slice(0, 8)

    return (
      <div className="slot-body scroll-panel">
        {errorMsg && <div style={{ color: 'var(--warn)', fontSize: 11 }}>{errorMsg}</div>}
        {items.length === 0 ? (
          <div style={{ color: 'var(--muted)', padding: 8 }}>
            暂无实时情报（可点右上角「刷新」重新抓取）。
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: 'var(--muted)' }}>
              <span>🔥 呈报置顶 {escalated.length} 条 · 已降噪 {folded.length} 条</span>
              {folded.length > 0 && (
                <button className="mini-btn" onClick={() => setShowFoldedIntel((v) => !v)}>
                  {showFoldedIntel ? '仅看置顶' : `展开全部 (${items.length})`}
                </button>
              )}
            </div>
            {visible.map((item) => (
              <div key={item.id} className={`intel-card ${item.escalated ? 'escalated' : ''}`}>
                <div className="intel-top">
                  <button
                    className="intel-title"
                    onClick={() => void window.starbridge.openPathExternal(item.url)}
                    title={item.url}
                  >
                    {item.escalated ? '🔥 ' : ''}
                    {item.title}
                  </button>
                  <span className="ticker-badge">
                    {SOURCE_LABELS[item.source]} · {item.score}
                  </span>
                </div>
                {item.summary && <div className="intel-summary">{item.summary}</div>}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="intel-meta">{item.meta}</span>
                  <button
                    className="mini-btn accent"
                    onClick={async () => {
                      const prompt = `请分析这条最新情报对「写小说 / 清清 IP / 星桥工作台」的启发并给出可执行建议：\n标题：${item.title}\n来源：${item.meta ?? item.source}\n链接：${item.url}\n摘要：${item.summary ?? ''}`
                      const res = await window.starbridge.dispatchText({
                        to: 'command',
                        text: prompt,
                        from: '情报雷达',
                        kind: 'intel'
                      })
                      flashToast(res.detail ?? '已送往反重力总控')
                    }}
                  >
                    派给总控解读
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    )
  }

  return (
    <div className={`hud-root ${state.effectiveFxTier !== 'low' ? 'scanlines' : ''}`}>
      <StarfieldBg theme={state.theme} tier={state.effectiveFxTier} onLowFps={onLowFps} />
      <AstronautCursor theme={state.theme} tier={state.effectiveFxTier} />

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

          <div className="ticker-marquee-wrap no-drag">
            {tickerItems.length > 0 ? (
              <div className="ticker-marquee-track">
                {[...tickerItems, ...tickerItems].map((it, idx) => (
                  <button
                    key={`${it.id}-${idx}`}
                    className="ticker-item"
                    onClick={() => void window.starbridge.openPathExternal(it.url)}
                    title={`${it.title} — ${it.meta ?? ''}`}
                  >
                    <span className="ticker-badge">{SOURCE_LABELS[it.source]}</span>
                    <span>{it.title}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--muted)', fontSize: 11 }}>
                正在采集实时情报（GitHub 飙升 / HN / HF 论文 / arXiv / 本地灵感卡）...
              </div>
            )}
          </div>

          <div className="win-controls no-drag">
            <button
              className="hud-btn"
              title="舰桥配置中心（雷达关键词 / X 列表 / 子项目排序与接入）"
              onClick={() => setSettingsOpen(true)}
            >
              ⚙ 配置
            </button>
            <button
              className="hud-btn"
              title="刷新三路情报"
              onClick={() => void window.starbridge.refreshIntel()}
            >
              📡
            </button>
            <button
              className="hud-btn"
              title="重新吸附所有原生窗口 (Ctrl+Shift+R)"
              onClick={() => void window.starbridge.redockAll()}
            >
              重吸
            </button>
            <button
              className="hud-btn"
              title="重新运行点火自检"
              onClick={() => void window.starbridge.rerunBoot()}
            >
              自检
            </button>
            <button className="hud-btn" onClick={() => void window.starbridge.windowAction('minimize')}>
              ─
            </button>
            <button className="hud-btn" onClick={() => void window.starbridge.windowAction('maximize')}>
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

      {/* 主舞台 & 总控格位 */}
      {slotEntries.map(([slotId, rect]) => {
        const isNative = NATIVE_SET.has(slotId)
        const dock = isNative ? state.dock[slotId as NativeSlotId] : undefined
        const isFocused = state.focus === slotId
        const isMagnetHot = state.magnetTarget === slotId
        const isEmbeddedWeb = slotId === 'feishuWiki' || slotId === 'githubHome' || slotId === 'xList'
        const webUrl = isEmbeddedWeb ? state.webUrls[slotId] : ''
        const hasValidWeb = Boolean(webUrl && /^https?:\/\//i.test(webUrl) && !webUrl.includes('<your-tenant>'))

        // 小屏甲板 ①/② 单窗大格模式：在主舞台格位标题栏直接放应用切换标签，一键切豆包/Gemini/反重力2
        const showDeckSwitcher =
          state.mode === 'deck' &&
          state.preset === 'default' &&
          state.focus === null &&
          slotId !== 'command' &&
          (state.deck === 1 || state.deck === 2) &&
          DECK_SLOTS[state.deck].includes(slotId)

        const ledClass = !isNative
          ? hasValidWeb || slotId === 'trending' || slotId === 'radar'
            ? 'ok'
            : 'info'
          : dock?.status === 'docked'
            ? 'ok'
            : dock?.status === 'overflow' || dock?.status === 'free' || dock?.status === 'maximized'
              ? 'warn'
              : 'fail'

        return (
          <section
            key={slotId}
            className={`hud-box ${isMagnetHot ? 'magnet-hot' : ''}`}
            style={rectStyle(rect)}
          >
            <div
              className="slot-header"
              onDoubleClick={() => void window.starbridge.toggleFocus(slotId)}
              title="双击放大聚焦 / Ctrl+Shift+Z 随时缩回星桥"
            >
              <div className="slot-title-group">
                <span className={`led ${ledClass}`} />
                {showDeckSwitcher && state.stageViewMode === 'tabs' ? (
                  <div className="stage-switcher">
                    {DECK_SLOTS[state.deck].map((sid) => (
                      <button
                        key={sid}
                        className={`stage-pill-tab ${sid === slotId ? 'active' : ''}`}
                        onClick={() => void window.starbridge.setStageSlot(state.deck, sid)}
                      >
                        {SLOT_LABELS[sid]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <span className="slot-name">{SLOT_LABELS[slotId]}</span>
                    {dock?.title && <span className="slot-sub">· {dock.title}</span>}
                  </>
                )}
              </div>
              <div className="slot-actions">
                {showDeckSwitcher && (
                  <button
                    className="mini-btn"
                    title={state.stageViewMode === 'tabs' ? '切换为并排平铺' : '切换为小屏单窗大格（推荐）'}
                    onClick={() =>
                      void window.starbridge.setStageViewMode(
                        state.stageViewMode === 'tabs' ? 'split' : 'tabs'
                      )
                    }
                  >
                    {state.stageViewMode === 'tabs' ? '并排' : '大格'}
                  </button>
                )}
                {slotId !== 'command' && (
                  <button
                    className="mini-btn"
                    title="放到右侧迷你切换框（传送门互换）"
                    onClick={() => void window.starbridge.swapMiniSlot(slotId)}
                  >
                    ⇄
                  </button>
                )}
                {slotId === 'obsidian' && state.obsidianVaults.length > 0 && (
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
                    <option value="">切换库 ▾</option>
                    {state.obsidianVaults.map((v) => (
                      <option key={v.path} value={v.name}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                )}
                {isEmbeddedWeb && hasValidWeb && (
                  <>
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.reloadWebSlot(slotId)}
                    >
                      刷新
                    </button>
                    <button
                      className="mini-btn"
                      title="在系统默认浏览器打开"
                      onClick={() => void window.starbridge.openPathExternal(webUrl)}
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
                {isNative && dock?.status === 'missing' && (
                  <button
                    className="mini-btn accent"
                    onClick={() => void window.starbridge.launchSlot(slotId as NativeSlotId)}
                  >
                    启动
                  </button>
                )}
                {isNative && (dock?.status === 'free' || dock?.status === 'maximized') && (
                  <button
                    className="mini-btn accent"
                    title="平滑磁吸回此格位"
                    onClick={() => void window.starbridge.snapSlotBack(slotId as NativeSlotId)}
                  >
                    🧲 吸回
                  </button>
                )}
                {isNative && dock && dock.status !== 'missing' && dock.status !== 'free' && dock.status !== 'maximized' && (
                  <>
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.focusSlot(slotId as NativeSlotId)}
                    >
                      聚焦
                    </button>
                    <button
                      className="mini-btn"
                      title="自由脱壳（移出星桥独立使用，拖回格位附近会自动磁吸）"
                      onClick={() => void window.starbridge.detachSlot(slotId as NativeSlotId)}
                    >
                      脱壳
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

            {slotId === 'trending' ? (
              renderIntelList(state.intel.trending, state.intel.errors.trending || state.intel.errors.githubRising)
            ) : slotId === 'radar' ? (
              renderIntelList(
                state.intel.radar,
                [state.intel.errors.hn, state.intel.errors.hf, state.intel.errors.arxiv].filter(Boolean).join('；') ||
                  undefined
              )
            ) : slotId === 'xList' && !hasValidWeb ? (
              <div className="slot-body">
                <div style={{ color: 'var(--accent)', fontWeight: 600 }}>X 关注列表（待绑定）</div>
                <div style={{ fontSize: 11, maxWidth: 260, lineHeight: 1.5 }}>
                  在 X 上新建一个列表（如「星桥情报」），把链接贴到下方即可直接嵌入并自动平滑滚屏（登录一次持久有效）。
                </div>
                <div style={{ display: 'flex', gap: 6, width: '90%', maxWidth: 320 }}>
                  <input
                    className="hud-input"
                    placeholder="https://x.com/i/lists/..."
                    value={xInput}
                    onChange={(e) => setXInput(e.target.value)}
                  />
                  <button
                    className="hud-btn primary"
                    onClick={() => {
                      if (xInput.trim()) void window.starbridge.setXListUrl(xInput.trim())
                    }}
                  >
                    挂载
                  </button>
                </div>
              </div>
            ) : isEmbeddedWeb ? (
              <div className="slot-body docked-bg">
                <div style={{ color: 'var(--accent)' }}>网页视图已挂载（持久会话）</div>
                <div style={{ fontSize: 10 }}>{webUrl}</div>
              </div>
            ) : (
              <div className="slot-body docked-bg">
                {isMagnetHot ? (
                  <div className="magnet-banner">🧲 松手自动磁吸回位</div>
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

      {/* 右侧栏 1：项目进度卡 & METR 共享任务留言板 */}
      {layout.regions.sidebarProjects && (
        <aside className="hud-box side-panel" style={rectStyle(layout.regions.sidebarProjects)}>
          <div className="side-head">
            <div className="side-tabs">
              <button
                className={`side-tab ${projTab === 'projects' ? 'active' : ''}`}
                onClick={() => setProjTab('projects')}
              >
                项目进度
              </button>
              <button
                className={`side-tab ${projTab === 'board' ? 'active' : ''}`}
                onClick={() => setProjTab('board')}
              >
                任务板 ({state.board.length})
              </button>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="mini-btn accent"
                title="接入新的子项目文件夹"
                onClick={async () => {
                  const res = await window.starbridge.addRepoDialog()
                  if (res.added) flashToast(`已接入新子项目：${res.name}`)
                }}
              >
                + 项目
              </button>
              <button className="mini-btn" onClick={() => void window.starbridge.refreshProjects()}>
                刷新
              </button>
            </div>
          </div>

          {projTab === 'projects' ? (
            <div className="side-content">
              {state.projects.map((p, idx) => (
                <div key={p.id} className="repo-card">
                  <div className="repo-card-top">
                    <span className="repo-name">{p.name}</span>
                    <span className="repo-badges">
                      {p.error ? '异常' : `↑${p.ahead} ↓${p.behind} ✎${p.changes}`}
                    </span>
                  </div>
                  {p.stageSummary && (
                    <div className="stage-pill" title={p.stageSummary}>
                      ✦ {p.stageSummary}
                      {typeof p.inboxCount === 'number' ? ` · 收件箱 ${p.inboxCount}` : ''}
                    </div>
                  )}
                  <div className="repo-commit" title={p.commits[0]?.subject ?? p.error}>
                    {p.commits[0]
                      ? `${p.commits[0].hash} ${p.commits[0].subject} (${p.commits[0].date})`
                      : p.error ?? '暂无提交'}
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
                    <button
                      className="mini-btn accent"
                      disabled={coolingId === p.id}
                      title="发射光束并将进度推进指令粘贴到左侧反重力总控输入框（你按回车发送，1.8s 防连点）"
                      onClick={async () => {
                        if (coolingId === p.id) return
                        setCoolingId(p.id)
                        setTimeout(() => setCoolingId((c) => (c === p.id ? null : c)), 1800)
                        const res = await window.starbridge.dispatchText({
                          to: 'command',
                          text: p.continuePrompt,
                          from: p.name,
                          kind: 'continue'
                        })
                        flashToast(res.detail ?? '已填进总控')
                      }}
                    >
                      {coolingId === p.id ? '✓ 已填入总控' : '🚀 立即继续'}
                    </button>
                    {p.vaultName && (
                      <button
                        className="mini-btn"
                        onClick={() => void window.starbridge.openObsidianVault(p.vaultName!)}
                      >
                        Obsidian
                      </button>
                    )}
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.openPathExternal(p.repoPath)}
                    >
                      目录
                    </button>
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.openRepoInDesktop(p.repoPath)}
                    >
                      GH
                    </button>
                    {idx > 0 && (
                      <button
                        className="mini-btn"
                        title="上移一栏"
                        onClick={() => void window.starbridge.moveRepo(idx, 'up')}
                      >
                        ↑
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="side-content">
              <div style={{ display: 'flex', gap: 4 }}>
                <select
                  className="hud-select"
                  value={dispatchTo}
                  onChange={(e) => setDispatchTo(e.target.value as NativeSlotId)}
                >
                  <option value="doubao">豆包</option>
                  <option value="gemini">Gemini</option>
                  <option value="command">反重力总控</option>
                  <option value="antigravity2">反重力2</option>
                </select>
                <input
                  className="hud-input"
                  placeholder="输入派单指令（仅粘贴不回车）..."
                  value={dispatchText}
                  onChange={(e) => setDispatchText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleQuickDispatch()
                  }}
                />
                <button className="mini-btn accent" onClick={() => void handleQuickDispatch()}>
                  派单
                </button>
              </div>
              {state.board.length === 0 ? (
                <div style={{ color: 'var(--muted)', fontSize: 11, paddingTop: 6 }}>
                  共享任务板暂无记录。发起派单或点击【立即继续】会自动留痕。
                </div>
              ) : (
                state.board.map((b) => (
                  <div key={b.id} className="board-item">
                    <div className="board-meta">
                      <span>
                        {b.from} → {b.to}
                      </span>
                      <span>{b.status}</span>
                    </div>
                    <div className="board-text">{b.text}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      )}

      {/* 右侧栏 2：迷你切换框 & 快速派单 */}
      {layout.regions.sidebarMini && (
        <aside className="hud-box side-panel" style={rectStyle(layout.regions.sidebarMini)}>
          <div className="side-head">
            <span>迷你切换框 · 扩展位</span>
            {state.miniSlot && (
              <button
                className="mini-btn"
                onClick={() => void window.starbridge.swapMiniSlot(null)}
              >
                清空
              </button>
            )}
          </div>
          <div className="side-content" style={{ justifyContent: 'space-between' }}>
            {state.miniSlot ? (
              <div className="repo-card">
                <div className="repo-card-top">
                  <span className="repo-name">⇄ {SLOT_LABELS[state.miniSlot]}</span>
                  <button
                    className="mini-btn accent"
                    onClick={() => void window.starbridge.toggleFocus(state.miniSlot)}
                  >
                    放大
                  </button>
                </div>
                <div className="repo-commit">点击格位标题栏 ⇄ 可随时互换到这里</div>
              </div>
            ) : (
              <div style={{ color: 'var(--muted)', fontSize: 10.5, lineHeight: 1.45 }}>
                点任意格位右上角 <b>⇄</b> 将其传送至此；后续新接入的 AI Agent（如 Coda / Claude）也直接挂在此位。
              </div>
            )}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <button className="mini-btn" onClick={() => void window.starbridge.swapMiniSlot('doubao')}>
                ⇄ 豆包
              </button>
              <button className="mini-btn" onClick={() => void window.starbridge.swapMiniSlot('gemini')}>
                ⇄ Gemini
              </button>
              <button className="mini-btn" onClick={() => void window.starbridge.swapMiniSlot('obsidian')}>
                ⇄ Obsidian
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* 右侧栏 3：METR 风格星桥拓扑图 + 操作指引 */}
      {layout.regions.sidebarGuide && (
        <aside className="hud-box side-panel" style={rectStyle(layout.regions.sidebarGuide)}>
          <div className="side-head">
            <div className="side-tabs">
              <button
                className={`side-tab ${guideTab === 'topo' ? 'active' : ''}`}
                onClick={() => setGuideTab('topo')}
              >
                星桥星图
              </button>
              <button
                className={`side-tab ${guideTab === 'guide' ? 'active' : ''}`}
                onClick={() => setGuideTab('guide')}
              >
                操作指引
              </button>
            </div>
            {guideTab === 'topo' && (
              <button className="mini-btn" onClick={() => setTopoExpanded(true)}>
                展开
              </button>
            )}
          </div>
          <div className="side-content" style={{ overflow: guideTab === 'topo' ? 'hidden' : 'auto' }}>
            {guideTab === 'topo' ? (
              <TopologyGraph
                state={state}
                onJumpDeck={(d) => void window.starbridge.setDeck(d)}
              />
            ) : (
              <>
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
                    <span>切同甲板内各应用</span>
                    <kbd>Alt+1~4</kbd>
                  </li>
                  <li>
                    <span>退出全屏/缩回星桥</span>
                    <kbd>Ctrl+Shift+Z</kbd>
                  </li>
                  <li>
                    <span>放大聚焦格位</span>
                    <kbd>双击标题栏</kbd>
                  </li>
                  <li>
                    <span>磁力回吸 / 自由拖出</span>
                    <kbd>近吸远脱</kbd>
                  </li>
                </ul>
                <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4, lineHeight: 1.45 }}>
                  Bridge 端口：{state.bridgePort ? `127.0.0.1:${state.bridgePort}` : '未启动'} · 退出星桥自动释放全部原生窗口绑定。
                </div>
              </>
            )}
          </div>
        </aside>
      )}

      {/* 底部状态栏 */}
      {layout.regions.status && (
        <footer className="status-bar" style={rectStyle(layout.regions.status)}>
          <button
            className="status-pill"
            onClick={() => void window.starbridge.reconnectVpn()}
            title="点击重连 Clash Verge 英国节点"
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

          <button className="status-pill" onClick={() => setGitOpen((v) => !v)}>
            <span>Git</span>
            <span className="mono">
              ↑{gitSummary.ahead} ↓{gitSummary.behind} ✎{gitSummary.changes}
            </span>
          </button>

          <button className="status-pill" onClick={() => void window.starbridge.openMinutes()}>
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

          {/* 三主题切换 */}
          <div className="preset-group">
            {(['deep-space', 'holo-blueprint', 'mars-outpost'] as ThemeId[]).map((t) => (
              <button
                key={t}
                className={`hud-btn ${state.theme === t ? 'active' : ''}`}
                onClick={() => {
                  playSfx('click', state.sound)
                  void window.starbridge.setTheme(t)
                }}
              >
                {THEME_LABELS[t]}
              </button>
            ))}
          </div>

          {/* 动效性能分级 & 静音 */}
          <select
            className="hud-select"
            title={`当前生效动效档位：${state.effectiveFxTier}${state.onBattery ? '（电池模式）' : ''}`}
            value={state.fxTier}
            onChange={(e) => void window.starbridge.setFxTier(e.target.value as 'auto' | FxTier)}
          >
            <option value="auto">动效:自动({state.effectiveFxTier})</option>
            <option value="high">动效:高</option>
            <option value="mid">动效:中</option>
            <option value="low">动效:低</option>
          </select>

          <button
            className="hud-btn"
            title="一键静音 / 开启科幻音效"
            onClick={() => void window.starbridge.setSound(!state.sound)}
          >
            {state.sound ? '🔊' : '🔇'}
          </button>

          <div className="tagline" title={state.tagline}>
            {toast ?? state.tagline}
          </div>
        </footer>
      )}

      {/* Git 详情弹层 */}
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
              <div className="repo-commit">
                {r.lastCommit ? `${r.lastCommit.hash} ${r.lastCommit.subject}` : r.error ?? ''}
              </div>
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

      {/* 舰桥配置中心模态框 */}
      {settingsOpen && (
        <SettingsModal state={state} onClose={() => setSettingsOpen(false)} onToast={flashToast} />
      )}

      {/* 星桥全屏星图模态框 */}
      {topoExpanded && (
        <div className="modal-backdrop" onClick={() => setTopoExpanded(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ color: 'var(--accent)', fontSize: 14 }}>
                ✦ 星桥全链路通信拓扑图（METR 编队边捆绑视图）
              </strong>
              <button className="hud-btn" onClick={() => setTopoExpanded(false)}>
                关闭 (Esc)
              </button>
            </div>
            <TopologyGraph
              state={state}
              expanded
              onJumpDeck={(d) => {
                setTopoExpanded(false)
                void window.starbridge.setDeck(d)
              }}
            />
          </div>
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
