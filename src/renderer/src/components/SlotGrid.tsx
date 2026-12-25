import React, { useMemo, useState } from 'react'
import { DECK_SLOTS } from '@shared/layout'
import {
  AI_STAGE_SLOTS,
  FOCUS_TOOL_SLOTS,
  NATIVE_SLOTS,
  SLOT_LABELS,
  UTIL_SLOTS,
  type FocusToolSlotId,
  type IntelItem,
  type NativeSlotId,
  type Rect,
  type RepoStatus,
  type SlotId,
  type UtilSlotId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { TiltCard } from './TiltCard'

const NATIVE_SET = new Set<string>(NATIVE_SLOTS)
const GIT_TICKER_SLOTS = new Set<SlotId>(['command', 'doubao', 'gemini', 'obsidian', 'githubDesktop'])

const SOURCE_LABELS: Record<IntelItem['source'], string> = {
  trending: 'GH Trending',
  'github-rising': 'GH 7日飙升',
  hn: 'HN',
  hf: 'HF 论文',
  arxiv: 'arXiv',
  'local-insight': '写作灵感卡'
}

const UTIL_SHORT_LABELS: Record<UtilSlotId, string> = {
  obsidian: 'Obsidian',
  githubDesktop: 'GitHub Desktop',
  feishuMinutes: '会议转写'
}

const FOCUS_TOOL_LABELS: Record<FocusToolSlotId, string> = {
  doubao: '豆包',
  gemini: 'Gemini',
  obsidian: 'Obsidian',
  githubDesktop: 'GitHub Desktop',
  feishuMinutes: '会议转写'
}

function formatRepoAlert(r: RepoStatus): { text: string; tone: 'danger' | 'warn' | 'info' | 'ok' } {
  const parts: string[] = []
  if (r.behind > 0) parts.push(`↓${r.behind}待PULL`)
  if (r.changes > 0) parts.push(`✎${r.changes}待COMMIT`)
  if (r.ahead > 0) parts.push(`↑${r.ahead}待PUSH`)
  if (parts.length === 0 && r.needsFetch) parts.push('↻待FETCH')
  if (parts.length === 0) return { text: `${r.name} ✓已同步`, tone: 'ok' }
  const tone = r.behind > 0 ? 'danger' : r.changes > 0 ? 'warn' : 'info'
  return { text: `${r.name} ${parts.join(' ')}`, tone }
}

/** 按槽位绑定 + 窗口标题 + Obsidian Vault 路径自动排序该智能体最相关的仓库队列（零硬编码私有项目名） */
function pickSlotRepos(
  slotId: NativeSlotId,
  repos: RepoStatus[],
  bindings: Partial<Record<NativeSlotId, string[]>>,
  windowTitle?: string,
  vaultPaths: string[] = []
): RepoStatus[] {
  if (repos.length === 0) return []
  const bound = new Set((bindings[slotId] ?? []).map((p) => p.toLowerCase()))
  const vaultSet = new Set(vaultPaths.map((p) => p.toLowerCase()))
  const titleLow = (windowTitle ?? '').toLowerCase()

  const scored = repos.map((r) => {
    let score = 0
    if (bound.has(r.path.toLowerCase())) score += 100
    const shortName = r.name.split(/[·(（]/)[0].trim().toLowerCase()
    if (titleLow && shortName.length >= 2 && titleLow.includes(shortName)) score += 80
    if (slotId === 'obsidian' && vaultSet.has(r.path.toLowerCase())) score += 60
    if (r.behind > 0) score += 40
    if (r.changes > 0) score += 30
    if (r.ahead > 0) score += 25
    if (r.needsFetch) score += 5
    return { repo: r, score }
  })
  scored.sort((a, b) => b.score - a.score)
  const urgent = scored.filter((x) => x.repo.changes > 0 || x.repo.ahead > 0 || x.repo.behind > 0 || x.repo.needsFetch)
  return (urgent.length > 0 ? urgent : scored.slice(0, 1)).map((x) => x.repo)
}

export const SlotGrid: React.FC = React.memo(() => {
  const layout = useBridgeStore((s) => s.state?.layout)
  const dockMap = useBridgeStore((s) => s.state?.dock)
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const mode = useBridgeStore((s) => s.state?.mode ?? 'deck')
  const deck = useBridgeStore((s) => s.state?.deck ?? 1)
  const preset = useBridgeStore((s) => s.state?.preset ?? 'default')
  const focus = useBridgeStore((s) => s.state?.focus ?? null)
  const popoutSlot = useBridgeStore((s) => s.state?.popoutSlot ?? null)
  const observatoryMode = useBridgeStore((s) => s.state?.observatoryMode ?? false)
  const stageViewMode = useBridgeStore((s) => s.state?.stageViewMode ?? 'focus')
  const activeFocusTool = useBridgeStore((s) => s.state?.activeFocusTool ?? 'doubao')
  const utilViewMode = useBridgeStore((s) => s.state?.utilViewMode ?? 'tabs')
  const magnet = useBridgeStore((s) => s.state?.magnet)
  const theme = useBridgeStore((s) => s.state?.theme ?? 'deep-space')
  const fxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const webUrls = useBridgeStore((s) => s.state?.webUrls)
  const obsidianVaults = useBridgeStore((s) => s.state?.obsidianVaults ?? [])
  const slotSnapshots = useBridgeStore((s) => s.state?.slotSnapshots ?? {})
  const slotRepoBindings = useBridgeStore((s) => s.state?.slotRepoBindings ?? {})
  const intel = useBridgeStore((s) => s.state?.intel)
  const flashToast = useBridgeStore((s) => s.flashToast)
  const setNoiseOpen = useBridgeStore((s) => s.setNoiseOpen)
  const setGitModalRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)

  const [showFoldedIntel, setShowFoldedIntel] = useState(false)
  const [xInput, setXInput] = useState('')

  const activeObsVault = useMemo(() => {
    const title = (dockMap?.obsidian?.title ?? '').toLowerCase()
    return (
      obsidianVaults.find((v) => title && title.includes(v.name.toLowerCase())) ??
      obsidianVaults[0] ??
      null
    )
  }, [obsidianVaults, dockMap?.obsidian?.title])

  // 深空待命/观景态下隐去槽位遮罩框，让整块银河系⇄地月交互画布 100% 通透呈现
  if (observatoryMode || !layout || !dockMap || !webUrls || !intel) return null

  const slotEntries = Object.entries(layout.slots) as [SlotId, Rect][]
  const enableTilt = fxTier === 'high'

  const renderIntelList = (items: IntelItem[], errorMsg?: string): React.ReactElement => {
    const escalated = items.filter((x) => x.escalated)
    const folded = items.filter((x) => !x.escalated)
    const visible = showFoldedIntel ? items : escalated.length > 0 ? escalated : items.slice(0, 8)

    return (
      <div className="slot-body scroll-panel">
        {errorMsg && <div className="intel-error">{errorMsg}</div>}
        {items.length === 0 ? (
          <div style={{ color: 'var(--muted)', padding: 8 }}>
            暂无实时情报（可点右上角「刷新」重新抓取）。
          </div>
        ) : (
          <>
            <div className="intel-summary-bar">
              <span>
                🔥 呈报置顶 <b>{escalated.length}</b> 条 · 已降噪 <b>{folded.length}</b> 条
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                {folded.length > 0 && (
                  <>
                    <button className="mini-btn" onClick={() => setShowFoldedIntel((v) => !v)}>
                      {showFoldedIntel ? '仅看置顶' : `展开全部 (${items.length})`}
                    </button>
                    <button className="mini-btn" onClick={() => setNoiseOpen(true)}>
                      降噪池
                    </button>
                  </>
                )}
              </div>
            </div>
            {visible.map((item) => (
              <TiltCard
                key={item.id}
                enabled={enableTilt && item.escalated}
                className={`intel-card ${item.escalated ? 'escalated' : ''}`}
              >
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
                <div className="intel-footer">
                  <span className="intel-meta">{item.meta}</span>
                  <button
                    className="mini-btn accent"
                    onClick={async () => {
                      const scopeNames = projects.map((p) => p.name).join(' / ') || '当前工作区项目'
                      const prompt = `请分析这条最新情报对「${scopeNames}」的启发并给出 1 条可落地建议：\n标题：${item.title}\n来源：${item.meta ?? item.source}\n链接：${item.url}\n摘要：${item.summary ?? ''}`
                      const res = await window.starbridge.dispatchText({
                        to: 'command',
                        text: prompt,
                        from: '情报雷达',
                        ensembleId: 'shared-ranking',
                        kind: 'intel'
                      })
                      flashToast(res.detail ?? '已送往反重力总控')
                    }}
                  >
                    派给总控解读
                  </button>
                </div>
              </TiltCard>
            ))}
          </>
        )}
      </div>
    )
  }

  return (
    <>
      {/* 附件 6 根治：实窗弹起时顶部专属 32px 醒目「↩ 缩回星桥」横幅带（严格位于弹起窗上方，永不被遮挡） */}
      {popoutSlot && (
        <div className="popout-return-banner">
          <span>
            🎯 <b>{SLOT_LABELS[popoutSlot]}</b> 正在 1:1 实窗交互中（可自由操作，或切入宽窗模式免弹起）
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {FOCUS_TOOL_SLOTS.includes(popoutSlot as FocusToolSlotId) && (
              <button
                className="mini-btn"
                onClick={() => void window.starbridge.setFocusTool(popoutSlot as FocusToolSlotId)}
              >
                ⤢ 切宽窗全貌
              </button>
            )}
            <button
              className="hud-btn primary"
              onClick={() => void window.starbridge.popoutPortal(null)}
            >
              ↩ 缩回星桥 (Esc / Ctrl+Alt+End)
            </button>
          </div>
        </div>
      )}

      {slotEntries.map(([slotId, rect]) => {
        const isNative = NATIVE_SET.has(slotId)
        const dock = isNative ? dockMap[slotId as NativeSlotId] : undefined
        const isFocused = focus === slotId
        const isPortal = dock?.status === 'portal'
        const isPopout = dock?.status === 'popout'
        const isMagnetHot = magnet?.targetSlot === slotId && magnet.kind !== null
        const isSwapHot = isMagnetHot && magnet?.kind === 'swap'
        const isEmbeddedWeb = slotId === 'feishuWiki' || slotId === 'githubHome' || slotId === 'xList'
        const webUrl = isEmbeddedWeb ? webUrls[slotId] : ''
        const hasValidWeb = Boolean(
          webUrl && /^https?:\/\//i.test(webUrl) && !webUrl.includes('<your-tenant>')
        )

        const isDeck1 = mode === 'deck' && preset === 'default' && focus === null && deck === 1
        const isDeck1FocusMain = isDeck1 && stageViewMode === 'focus' && FOCUS_TOOL_SLOTS.includes(slotId as FocusToolSlotId)
        const isDeck1Ai = isDeck1 && stageViewMode !== 'focus' && AI_STAGE_SLOTS.includes(slotId as NativeSlotId)
        const isDeck1Util = isDeck1 && stageViewMode !== 'focus' && UTIL_SLOTS.includes(slotId as UtilSlotId)
        const isDeck2Switch =
          mode === 'deck' &&
          preset === 'default' &&
          focus === null &&
          deck === 2 &&
          slotId !== 'command' &&
          DECK_SLOTS[2].includes(slotId)

        const showGitTicker = GIT_TICKER_SLOTS.has(slotId) && rect.w >= 360 && repos.length > 0
        const slotRepos = showGitTicker
          ? pickSlotRepos(
              slotId as NativeSlotId,
              repos,
              slotRepoBindings,
              dock?.title,
              obsidianVaults.map((v) => v.path)
            )
          : []
        const snapshotUrl = isNative ? slotSnapshots[slotId as NativeSlotId] : undefined

        const ledClass = !isNative
          ? hasValidWeb || slotId === 'trending' || slotId === 'radar'
            ? 'ok'
            : 'info'
          : dock?.status === 'docked' || dock?.status === 'portal' || dock?.status === 'popout'
            ? 'ok'
            : dock?.status === 'overflow' || dock?.status === 'free' || dock?.status === 'maximized'
              ? 'warn'
              : 'fail'

        const boxClasses = [
          'hud-box',
          dock?.status === 'docked' ? 'slot-docked' : '',
          isPortal ? 'slot-portal' : '',
          isFocused || isPopout ? 'slot-focused' : '',
          isMagnetHot ? 'magnet-hot' : '',
          isSwapHot ? 'magnet-swap' : isMagnetHot ? 'magnet-return' : ''
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <section
            key={slotId}
            className={boxClasses}
            style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
          >
            {theme === 'holo-blueprint' && (
              <span className="cad-dim-badge" aria-hidden="true">
                {Math.round(rect.w)}×{Math.round(rect.h)} DIP · ({Math.round(rect.x)},{Math.round(rect.y)})
              </span>
            )}

            <div
              className="slot-header"
              onDoubleClick={() => {
                if (isPortal) void window.starbridge.popoutPortal(slotId as NativeSlotId)
                else void window.starbridge.toggleFocus(slotId)
              }}
              title={
                isPortal
                  ? '全貌实时视口：单击画面或点「交互」弹出隔离 1:1 实窗，或点「宽窗」直接满血阅读'
                  : '双击放大聚焦 / Ctrl+Alt+End 随时缩回星桥'
              }
            >
              <div className="slot-title-group">
                <span className={`led ${ledClass}`} />
                {isDeck1Ai && stageViewMode === 'tabs' ? (
                  <div className="stage-switcher">
                    {AI_STAGE_SLOTS.map((sid) => (
                      <button
                        key={sid}
                        className={`stage-pill-tab ${sid === slotId ? 'active' : ''}`}
                        onClick={() => void window.starbridge.setStageSlot(1, sid)}
                      >
                        {SLOT_LABELS[sid]}
                      </button>
                    ))}
                  </div>
                ) : isDeck1Util && utilViewMode === 'tabs' ? (
                  <div className="stage-switcher">
                    {UTIL_SLOTS.map((uid) => (
                      <button
                        key={uid}
                        className={`stage-pill-tab ${uid === slotId ? 'active' : ''}`}
                        onClick={() => void window.starbridge.setUtilSlot(uid)}
                      >
                        {UTIL_SHORT_LABELS[uid]}
                      </button>
                    ))}
                  </div>
                ) : isDeck2Switch && stageViewMode === 'tabs' ? (
                  <div className="stage-switcher">
                    {DECK_SLOTS[2].map((sid) => (
                      <button
                        key={sid}
                        className={`stage-pill-tab ${sid === slotId ? 'active' : ''}`}
                        onClick={() => void window.starbridge.setStageSlot(2, sid)}
                      >
                        {SLOT_LABELS[sid]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <span className="slot-name">
                      {isDeck1Util
                        ? rect.w < 290 && slotId === 'githubDesktop'
                          ? 'GitHub'
                          : UTIL_SHORT_LABELS[slotId as UtilSlotId]
                        : SLOT_LABELS[slotId]}
                    </span>
                    {isPortal && (
                      <span className="portal-live-tag">
                        {slotId === 'obsidian' ? '全貌' : rect.w < 290 ? 'LIVE' : 'LIVE 缩放'}
                      </span>
                    )}
                    {!isPortal && !showGitTicker && !(isDeck1Util && utilViewMode === 'split') && dock?.title && (
                      <span className="slot-sub">· {dock.title}</span>
                    )}
                  </>
                )}
              </div>

              {/* 附件 3 / 4 / 5 升级：各智能体框顶栏内嵌专属 Git 同步滚动提醒（点击弹窗确认 Fetch/Pull/Commit/Push & GitHub Desktop） */}
              {showGitTicker && slotRepos.length > 0 && (
                <div
                  className="slot-git-ticker"
                  onDoubleClick={(e) => e.stopPropagation()}
                  title="悬停暂停；点击任一仓库弹出 Git 确认面板（联通 GitHub Desktop / Fetch / Pull / Commit / Push）"
                >
                  <div className={`slot-git-track ${slotRepos.length <= 1 ? 'single' : ''}`}>
                    {(slotRepos.length > 1 ? [...slotRepos, ...slotRepos] : slotRepos).map((repo, idx) => {
                      const info = formatRepoAlert(repo)
                      return (
                        <button
                          key={`${repo.path}-${idx}`}
                          className={`slot-git-pill tone-${info.tone}`}
                          tabIndex={-1}
                          onClick={(e) => {
                            e.stopPropagation()
                            setGitModalRepoPath(repo.path)
                          }}
                        >
                          <span>🔀 {info.text}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="slot-actions">
                {isDeck1FocusMain && (
                  <>
                    <button
                      className="mini-btn"
                      title="切至 6 窗高密度总览（豆包+Gemini并排 + 底部三合一工具舱）"
                      onClick={() => {
                        void window.starbridge.setUtilViewMode('split')
                        void window.starbridge.setStageViewMode('split')
                      }}
                    >
                      6窗总览
                    </button>
                    <button
                      className="mini-btn"
                      title="切至上下分格（上方 AI + 下方工具舱 + 右侧固定栏）"
                      onClick={() => void window.starbridge.setStageViewMode('tabs')}
                    >
                      上下分格
                    </button>
                  </>
                )}
                {isDeck1Ai && (
                  <>
                    <button
                      className="mini-btn"
                      title="切回宽窗可读焦点流（全部工具 1004×778 满血大窗阅读，告别邮票窗）"
                      onClick={() => void window.starbridge.setStageViewMode('focus')}
                    >
                      宽窗
                    </button>
                    <button
                      className={`mini-btn ${stageViewMode === 'split' ? 'accent' : ''}`}
                      title={
                        stageViewMode === 'tabs'
                          ? '豆包 + Gemini 零溢出自适应并排（小屏自动收折右侧边轨）'
                          : '切回上下分格大窗并展开右侧栏'
                      }
                      onClick={() =>
                        void window.starbridge.setStageViewMode(stageViewMode === 'tabs' ? 'split' : 'tabs')
                      }
                    >
                      {stageViewMode === 'tabs' ? '并排' : '大格'}
                    </button>
                  </>
                )}
                {isDeck1Util && (
                  <button
                    className={`mini-btn ${utilViewMode === 'split' ? 'accent' : ''}`}
                    title={
                      utilViewMode === 'tabs'
                        ? '同屏三并排显示 Obsidian + GitHub Desktop + 会议转写'
                        : '切回单窗共用切换模式'
                    }
                    onClick={() =>
                      void window.starbridge.setUtilViewMode(utilViewMode === 'tabs' ? 'split' : 'tabs')
                    }
                  >
                    {utilViewMode === 'tabs' ? '三并排' : '单窗'}
                  </button>
                )}
                {isDeck2Switch && (
                  <button
                    className="mini-btn"
                    onClick={() =>
                      void window.starbridge.setStageViewMode(stageViewMode === 'tabs' ? 'split' : 'tabs')
                    }
                  >
                    {stageViewMode === 'tabs' ? '并排' : '大格'}
                  </button>
                )}
                {slotId === 'obsidian' && obsidianVaults.length > 0 && (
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
                    <option value="">切库 ▾</option>
                    {obsidianVaults.map((v) => (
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
                {isNative && isPortal && (
                  <button
                    className="mini-btn accent"
                    title="弹出 1:1 真实原生窗口隔离交互（顶部固定「↩ 缩回星桥」横幅，永不被遮挡）"
                    onClick={() => void window.starbridge.popoutPortal(slotId as NativeSlotId)}
                  >
                    交互
                  </button>
                )}
                {isNative && isPopout && (
                  <button
                    className="mini-btn accent"
                    onClick={() => void window.starbridge.popoutPortal(null)}
                  >
                    缩回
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
                {isNative && dock && (dock.status === 'docked' || dock.status === 'overflow') && (
                  <>
                    <button
                      className="mini-btn"
                      onClick={() => void window.starbridge.focusSlot(slotId as NativeSlotId)}
                    >
                      聚焦
                    </button>
                    {!(isDeck1Util && utilViewMode === 'split') && (
                      <button
                        className="mini-btn"
                        title="自由脱壳（移出星桥独立使用，拖近任意格位自动磁吸或互换）"
                        onClick={() => void window.starbridge.detachSlot(slotId as NativeSlotId)}
                      >
                        脱壳
                      </button>
                    )}
                  </>
                )}
                <button
                  className="mini-btn"
                  title={isFocused ? '还原网格 (Ctrl+Alt+End)' : '放大聚焦格位'}
                  onClick={() => {
                    if (isPortal) void window.starbridge.popoutPortal(slotId as NativeSlotId)
                    else void window.starbridge.toggleFocus(slotId)
                  }}
                >
                  {isFocused ? '还原' : '⤢'}
                </button>
              </div>
            </div>

            {slotId === 'trending' ? (
              renderIntelList(intel.trending, intel.errors.trending || intel.errors.githubRising)
            ) : slotId === 'radar' ? (
              renderIntelList(
                intel.radar,
                [intel.errors.hn, intel.errors.hf, intel.errors.arxiv].filter(Boolean).join('；') ||
                  undefined
              )
            ) : slotId === 'xList' && !hasValidWeb ? (
              <div className="slot-body">
                <div style={{ color: 'var(--accent)', fontWeight: 600 }}>X 关注列表（待绑定）</div>
                <div style={{ fontSize: 11, maxWidth: 260, lineHeight: 1.5 }}>
                  在 X 上新建列表（如「星桥情报」），将链接贴入下方即可直接嵌入并支持悬停暂停滚屏（登录一次持久有效）。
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
            ) : isPortal ? (
              /* 附件 6 & 7 根治：高清快照保底(永不空白) + DWM 实时叠加 + Obsidian 最近笔记/GitHub 实时状态活卡 */
              <div
                className="slot-body portal-stage"
                onClick={() => void window.starbridge.popoutPortal(slotId as NativeSlotId)}
                title="单击展开 1:1 隔离实窗交互；或点底部「宽窗全貌」切换满血阅读"
              >
                {snapshotUrl && (
                  <img
                    src={snapshotUrl}
                    alt={`${SLOT_LABELS[slotId]} 预览快照`}
                    className="portal-snapshot-img"
                  />
                )}

                {slotId === 'obsidian' && activeObsVault && (
                  <div
                    className="portal-rich-overlay"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="portal-rich-head">
                      <span>📚 {activeObsVault.name} · 最近关键笔记</span>
                      <button
                        className="mini-btn accent"
                        onClick={() => void window.starbridge.setFocusTool('obsidian')}
                      >
                        ⤢ 宽窗全貌
                      </button>
                    </div>
                    <div className="portal-notes-list">
                      {(activeObsVault.recentNotes ?? []).slice(0, 5).map((note) => (
                        <button
                          key={note.fullPath}
                          className="portal-note-row"
                          title={note.relPath}
                          onClick={() => {
                            void window.starbridge.openPathExternal(note.fullPath)
                          }}
                        >
                          <span>📄 {note.name}</span>
                        </button>
                      ))}
                      {(!activeObsVault.recentNotes || activeObsVault.recentNotes.length === 0) && (
                        <div className="portal-note-empty">点击「宽窗全貌」或「交互」查看完整笔记与关系图谱</div>
                      )}
                    </div>
                  </div>
                )}

                {slotId === 'githubDesktop' && !snapshotUrl && repos.length > 0 && (
                  <div className="portal-rich-overlay" onClick={(e) => e.stopPropagation()}>
                    <div className="portal-rich-head">
                      <span>🔀 仓库变更实况（零空白保底）</span>
                      <button
                        className="mini-btn accent"
                        onClick={() => void window.starbridge.setFocusTool('githubDesktop')}
                      >
                        ⤢ 1003px 宽窗看 Diff
                      </button>
                    </div>
                    <div className="portal-notes-list">
                      {repos.slice(0, 4).map((r) => {
                        const info = formatRepoAlert(r)
                        return (
                          <button
                            key={r.path}
                            className="portal-note-row"
                            onClick={() => setGitModalRepoPath(r.path)}
                          >
                            <span>{info.text}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="portal-footer-strip">
                  <span>🎯 点击展开 1:1 实窗</span>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    {FOCUS_TOOL_SLOTS.includes(slotId as FocusToolSlotId) && (
                      <button
                        className="mini-btn accent"
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.starbridge.setFocusTool(slotId as FocusToolSlotId)
                        }}
                      >
                        宽窗满血
                      </button>
                    )}
                    {dock?.minSize && <span className="mono">≥{dock.minSize.w}×{dock.minSize.h}</span>}
                  </div>
                </div>
              </div>
            ) : (
              <div className="slot-body docked-bg">
                {isMagnetHot ? (
                  <div className={`magnet-lock-stage ${isSwapHot ? 'swap' : 'return'}`}>
                    <div className="magnet-ring outer" />
                    <div className="magnet-ring inner" />
                    <div className={`magnet-banner ${isSwapHot ? 'swap' : ''}`}>
                      {isSwapHot && magnet?.draggedSlot
                        ? `⇄ 松手与「${SLOT_LABELS[magnet.draggedSlot]}」互换格位`
                        : '🧲 松手自动磁吸归位'}
                    </div>
                  </div>
                ) : isPopout ? (
                  <>
                    <div style={{ color: 'var(--accent)', fontWeight: 600 }}>实窗交互展开中</div>
                    <div style={{ fontSize: 11, maxWidth: 280 }}>{dock?.detail}</div>
                    <button
                      className="hud-btn primary"
                      onClick={() => void window.starbridge.popoutPortal(null)}
                    >
                      ↩ 缩回自适应视口 (Ctrl+Alt+End)
                    </button>
                  </>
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

      {/* 方案 α：底部 44px 极简「星桥工具快切带」（1 点 0ms 顶替满血大窗，告别邮票窗） */}
      {layout.regions.focusDockStrip && (
        <nav
          className="focus-dock-strip"
          aria-label="宽窗焦点工具快切带"
          style={{
            left: layout.regions.focusDockStrip.x,
            top: layout.regions.focusDockStrip.y,
            width: layout.regions.focusDockStrip.w,
            height: layout.regions.focusDockStrip.h
          }}
        >
          <div className="focus-dock-tools">
            {FOCUS_TOOL_SLOTS.map((tid, idx) => {
              const info = dockMap[tid]
              const isAct = activeFocusTool === tid
              const led =
                info?.status === 'docked' || info?.status === 'hidden' || info?.status === 'portal'
                  ? 'ok'
                  : info?.status === 'free' || info?.status === 'maximized' || info?.status === 'overflow'
                    ? 'warn'
                    : 'fail'
              return (
                <button
                  key={tid}
                  className={`focus-tool-pill ${isAct ? 'active' : ''}`}
                  title={`点击 0ms 切至满血大窗（全局 Alt+Shift+${idx + 1}）`}
                  onClick={() => void window.starbridge.setFocusTool(tid)}
                >
                  <span className={`led ${led}`} />
                  <span>{FOCUS_TOOL_LABELS[tid]}</span>
                  <kbd>{idx + 1}</kbd>
                </button>
              )
            })}
          </div>
          <div className="focus-dock-modes">
            <button
              className="mini-btn accent"
              title="当前：宽窗可读焦点流（全部工具 1:1 满血原生大窗）"
              onClick={() => void window.starbridge.setStageViewMode('focus')}
            >
              宽窗焦点
            </button>
            <button
              className="mini-btn"
              title="1 键切至高密度 6 窗总览（豆包+Gemini 并排 + 底部三合一工具舱）"
              onClick={() => {
                void window.starbridge.setUtilViewMode('split')
                void window.starbridge.setStageViewMode('split')
              }}
            >
              6窗总览
            </button>
            <button
              className="mini-btn"
              title="1 键切至上下双区（上方 AI + 下方工具舱 + 右侧固定栏）"
              onClick={() => void window.starbridge.setStageViewMode('tabs')}
            >
              上下分格
            </button>
          </div>
        </nav>
      )}
    </>
  )
})
