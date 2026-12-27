import React, { useMemo, useState } from 'react'
import {
  BOARD_NEXT_STATUS,
  BOARD_STATUS_LABELS,
  ROW1_SLOTS,
  ROW3_SLOTS,
  SLOT_LABELS,
  UTIL_SLOTS,
  type BoardEntry,
  type NativeSlotId,
  type Row1SlotId,
  type Row3SlotId,
  type SlotId,
  type UtilSlotId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'
import { SteComposer } from './SteComposer'
import { TiltCard } from './TiltCard'
import { TopologyGraph } from './TopologyGraph'

function resolveTargetSlot(to: string): NativeSlotId {
  const low = to.toLowerCase()
  if (low.includes('豆包') || low.includes('doubao')) return 'doubao'
  if (low.includes('gemini')) return 'gemini'
  if (low.includes('obsidian')) return 'obsidian'
  if (low.includes('github')) return 'githubDesktop'
  if (low.includes('飞书') || low.includes('妙记')) return 'feishuMinutes'
  return 'command'
}

export const RightSidebar: React.FC = React.memo(() => {
  const layout = useBridgeStore((s) => s.state?.layout)
  const mode = useBridgeStore((s) => s.state?.mode ?? 'panorama')
  const focus = useBridgeStore((s) => s.state?.focus ?? null)
  const popoutSlot = useBridgeStore((s) => s.state?.popoutSlot ?? null)
  const dockMap = useBridgeStore((s) => s.state?.dock ?? {})
  const webUrls = useBridgeStore((s) => s.state?.webUrls)
  const row1ViewMode = useBridgeStore((s) => s.state?.row1ViewMode ?? 'accordion')
  const activeRow1Slot = useBridgeStore((s) => s.state?.activeRow1Slot ?? 'doubao')
  const utilViewMode = useBridgeStore((s) => s.state?.utilViewMode ?? 'tabs')
  const activeUtilSlot = useBridgeStore((s) => s.state?.activeUtilSlot ?? 'obsidian')
  const row3ViewMode = useBridgeStore((s) => s.state?.row3ViewMode ?? 'accordion')
  const activeRow3Slot = useBridgeStore((s) => s.state?.activeRow3Slot ?? 'radar')
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const ensembles = useBridgeStore((s) => s.state?.ensembles ?? [])
  const miniSlot = useBridgeStore((s) => s.state?.miniSlot ?? null)
  const hasSwappedSlots = useBridgeStore((s) => Boolean(s.state?.hasSwappedSlots))
  const bridgePort = useBridgeStore((s) => s.state?.bridgePort)
  const fxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const sound = useBridgeStore((s) => s.state?.sound ?? true)

  const projTab = useBridgeStore((s) => s.projTab)
  const setProjTab = useBridgeStore((s) => s.setProjTab)
  const guideTab = useBridgeStore((s) => s.guideTab)
  const setGuideTab = useBridgeStore((s) => s.setGuideTab)
  const setTopoExpanded = useBridgeStore((s) => s.setTopoExpanded)
  const setDemoOpen = useBridgeStore((s) => s.setDemoOpen)
  const setActiveTaskEntryId = useBridgeStore((s) => s.setActiveTaskEntryId)
  const setGitModalRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const selectedNode = useBridgeStore((s) => s.selectedEnsembleNode)
  const setSelectedNode = useBridgeStore((s) => s.setSelectedEnsembleNode)
  const sidebarDrawerOpen = useBridgeStore((s) => s.sidebarDrawerOpen)
  const setSidebarDrawerOpen = useBridgeStore((s) => s.setSidebarDrawerOpen)
  const coolingMap = useBridgeStore((s) => s.coolingMap)
  const triggerCooling = useBridgeStore((s) => s.triggerCooling)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [boardFilter, setBoardFilter] = useState<'open' | 'done'>('open')
  const [guideMode, setGuideMode] = useState<'bridge' | 'cosmic'>('bridge')
  const [miniActionMode, setMiniActionMode] = useState<'accordion' | 'stage' | 'swap'>('accordion')

  const sharedEnsembles = useMemo(
    () => ensembles.filter((e) => e.role === 'shared'),
    [ensembles]
  )

  const openCount = useMemo(() => board.filter((b) => b.status !== 'done').length, [board])
  const doneCount = board.length - openCount

  const filteredBoard = useMemo(() => {
    const byState = board.filter((b) => (boardFilter === 'open' ? b.status !== 'done' : b.status === 'done'))
    if (!selectedNode) return byState
    const key = selectedNode.toLowerCase()
    return byState.filter((b) => {
      const hay = `${b.ensembleId ?? ''} ${b.from} ${b.to} ${b.kind} ${b.text}`.toLowerCase()
      if (key === 'board') return true
      if (key === 'commander') return hay.includes('指挥官') || hay.includes('ste') || hay.includes('星桥')
      if (key === 'ag2') return hay.includes('antigravity2') || hay.includes('窗口 2')
      if (key === 'minutes') return hay.includes('妙记') || hay.includes('minutes') || b.kind === 'minutes'
      if (key === 'radar') return hay.includes('情报') || hay.includes('radar') || b.kind === 'intel'
      if (key === 'wiki') return hay.includes('知识库') || hay.includes('wiki')
      if (key === 'github') return hay.includes('git') || hay.includes('github')
      if (key === 'command') return hay.includes('总控') || hay.includes('command')
      return hay.includes(key)
    })
  }, [board, boardFilter, selectedNode])

  if (!layout) return null
  const enableTilt = fxTier === 'high'

  const handleRerunEntry = async (entry: BoardEntry): Promise<void> => {
    const res = await window.starbridge.dispatchText({
      to: resolveTargetSlot(entry.to),
      text: entry.text,
      from: entry.from,
      ensembleId: entry.ensembleId,
      kind: entry.kind
    })
    flashToast(res.detail ?? '已重新派发至目标窗口')
  }

  const handleM8Audit = async (entry: BoardEntry): Promise<void> => {
    const prompt = `【M8 独立苛刻审稿（禁止夸奖）】请作为独立审稿人检查下方任务与产出，按【P0 必改 / P1 建议改 / 可替换改法】挑刺：\n任务来源：${entry.from} → ${entry.to}\n内容：${entry.text}`
    const res = await window.starbridge.dispatchText({
      to: 'gemini',
      text: prompt,
      from: 'M8 质检编队',
      ensembleId: 'shared-grader',
      kind: 'review'
    })
    flashToast(res.detail ?? '已派发 M8 独立审稿至 Gemini')
  }

  // 右侧栏收折为 14px 磁吸边轨模式
  if (layout.regions.sidebarRail) {
    const rail = layout.regions.sidebarRail
    return (
      <>
        <button
          className={`edge-rail-strip ${sidebarDrawerOpen ? 'open' : ''}`}
          style={{ left: rail.x, top: rail.y, width: rail.w, height: rail.h }}
          onClick={() => setSidebarDrawerOpen(!sidebarDrawerOpen)}
          title="点击滑出右侧项目进度 / 任务板 / 星桥星图抽屉（不打断并排格局）"
        >
          <span className="edge-rail-arrow">{sidebarDrawerOpen ? '▸' : '◂'}</span>
          <span className="edge-rail-label">侧栏</span>
          {openCount > 0 && <span className="edge-rail-badge">{openCount}</span>}
        </button>

        {sidebarDrawerOpen && (
          <div className="sidebar-drawer-overlay" onClick={() => setSidebarDrawerOpen(false)}>
            <div className="sidebar-drawer-panel" onClick={(e) => e.stopPropagation()}>
              <div className="side-head">
                <span>✦ 星桥指挥侧栏（浮层抽屉）</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    className="mini-btn accent"
                    title="固定展开侧栏"
                    onClick={() => {
                      setSidebarDrawerOpen(false)
                      void window.starbridge.setSidebarCollapsed(false)
                    }}
                  >
                    📌 固定展开
                  </button>
                  <button className="mini-btn" onClick={() => setSidebarDrawerOpen(false)}>
                    ×
                  </button>
                </div>
              </div>
              <div className="drawer-scroll-body">
                <div className="drawer-section-title">项目进度 ({projects.length})</div>
                {projects.map((p) => (
                  <div key={p.id} className="repo-card">
                    <div className="repo-card-top">
                      <span className="repo-name">{p.name}</span>
                      <button
                        className="repo-badges repo-badge-btn"
                        title="点击打开 Git 确认面板（Fetch / Pull / Commit / Push / GitHub Desktop）"
                        onClick={() => {
                          setSidebarDrawerOpen(false)
                          setGitModalRepoPath(p.repoPath)
                        }}
                      >
                        {p.error ? '异常' : `↑${p.ahead} ↓${p.behind} ✎${p.changes}`}
                      </button>
                    </div>
                    <div className="repo-actions">
                      <button
                        className="mini-btn accent"
                        onClick={async () => {
                          setSidebarDrawerOpen(false)
                          const res = await window.starbridge.dispatchText({
                            to: 'command',
                            text: p.continuePrompt,
                            from: p.name,
                            ensembleId: p.id,
                            kind: 'continue'
                          })
                          flashToast(res.detail ?? '已填进总控')
                        }}
                      >
                        🚀 立即继续
                      </button>
                      <button
                        className="mini-btn"
                        onClick={() => void window.starbridge.openPathExternal(p.repoPath)}
                      >
                        目录
                      </button>
                      <button
                        className="mini-btn"
                        onClick={() => {
                          setSidebarDrawerOpen(false)
                          setGitModalRepoPath(p.repoPath)
                        }}
                      >
                        Git确认
                      </button>
                    </div>
                  </div>
                ))}

                <div className="drawer-section-title" style={{ marginTop: 6 }}>
                  <span>共享编队 & 主 Agent 自动分诊</span>
                  <button
                    className="mini-btn accent"
                    onClick={async () => {
                      setSidebarDrawerOpen(false)
                      const res = await window.starbridge.dispatchAutoTriage()
                      flashToast(res.detail ?? '已发给主 Agent 自动接管')
                    }}
                  >
                    🤖 接管待办({openCount})
                  </button>
                </div>
                {sharedEnsembles.length > 0 && (
                  <div className="shared-ensemble-grid">
                    {sharedEnsembles.map((ens) => (
                      <button
                        key={ens.id}
                        className="shared-pill"
                        onClick={async () => {
                          setSidebarDrawerOpen(false)
                          const res = await window.starbridge.triggerEnsemble(ens.id)
                          flashToast(res.detail ?? `已触发 ${ens.name}`)
                        }}
                      >
                        ● {ens.shortLabel}
                      </button>
                    ))}
                  </div>
                )}
                <SteComposer />

                <div className="drawer-section-title" style={{ marginTop: 6 }}>
                  星桥指挥星图
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="mini-btn accent"
                      onClick={() => {
                        setSidebarDrawerOpen(false)
                        setDemoOpen(true)
                      }}
                    >
                      ▶ 生长演示
                    </button>
                    <button
                      className="mini-btn"
                      onClick={() => {
                        setSidebarDrawerOpen(false)
                        setTopoExpanded(true)
                      }}
                    >
                      全屏展开
                    </button>
                  </div>
                </div>
                <div style={{ height: 220 }}>
                  <TopologyGraph onJumpDeck={(d) => void window.starbridge.setDeck(d)} />
                </div>
              </div>
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      {/* 右侧栏 1：项目进度卡 & METR 共享任务板（主 Agent 自治闭环） */}
      {layout.regions.sidebarProjects && (
        <aside
          className="hud-box side-panel"
          style={{
            left: layout.regions.sidebarProjects.x,
            top: layout.regions.sidebarProjects.y,
            width: layout.regions.sidebarProjects.w,
            height: layout.regions.sidebarProjects.h
          }}
        >
          <div className="side-head">
            <div className="side-tabs">
              <button
                className={`side-tab ${projTab === 'projects' ? 'active' : ''}`}
                onClick={() => setProjTab('projects')}
              >
                项目
              </button>
              <button
                className={`side-tab ${projTab === 'board' ? 'active' : ''}`}
                onClick={() => setProjTab('board')}
              >
                任务板({openCount})
              </button>
            </div>
            <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
              <button
                className="mini-btn accent"
                title="接入新的子项目文件夹"
                onClick={async () => {
                  const res = await window.starbridge.addRepoDialog()
                  if (res.added) flashToast(`已接入新子项目：${res.name}`)
                }}
              >
                +
              </button>
              <button
                className="mini-btn"
                title="刷新项目与 Git 状态"
                onClick={() => void window.starbridge.refreshProjects()}
              >
                ↻
              </button>
              <button
                className="mini-btn"
                title="收折右侧栏为 14px 磁吸边轨"
                onClick={() => void window.starbridge.setSidebarCollapsed(true)}
              >
                ▸
              </button>
            </div>
          </div>

          {projTab === 'projects' ? (
            <div className="side-content">
              {projects.map((p, idx) => (
                <TiltCard key={p.id} enabled={enableTilt} className="repo-card">
                  <div className="repo-card-top">
                    <span className="repo-name">{p.name}</span>
                    <button
                      className="repo-badges repo-badge-btn"
                      title="点击打开中文智能同步建议舱（大白话看懂改动 + 推荐方案 + 一键执行）"
                      onClick={() => setGitModalRepoPath(p.repoPath)}
                    >
                      {p.error
                        ? '异常'
                        : p.changes === 0 && p.ahead === 0 && p.behind === 0
                          ? '✓已同步'
                          : [
                              p.behind > 0 ? `${p.behind}待拉` : '',
                              p.changes > 0 ? `${p.changes}待存` : '',
                              p.ahead > 0 ? `${p.ahead}待传` : ''
                            ]
                              .filter(Boolean)
                              .join('·')}
                    </button>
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
                  <div className="repo-actions">
                    <button
                      className="mini-btn accent"
                      disabled={Boolean(coolingMap[p.id])}
                      title="发射光束并将进度推进指令粘贴到左侧反重力总控输入框（1.8s 防连点）"
                      onClick={async () => {
                        if (coolingMap[p.id]) return
                        triggerCooling(p.id, 1800)
                        playSfx('click', sound)
                        const res = await window.starbridge.dispatchText({
                          to: 'command',
                          text: p.continuePrompt,
                          from: p.name,
                          ensembleId: p.id,
                          kind: 'continue'
                        })
                        flashToast(res.detail ?? '已填进总控')
                      }}
                    >
                      {coolingMap[p.id] ? '✓ 已填入总控' : '🚀 立即继续'}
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
                      title="打开中文智能同步建议舱（翻译改动 + 推荐方案 + 确认后代执行）"
                      onClick={() => setGitModalRepoPath(p.repoPath)}
                    >
                      🧭同步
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
                </TiltCard>
              ))}
            </div>
          ) : (
            <div className="side-content">
              {/* 附件 8 升级：主 Agent 一键智能接管分诊 + 待办/已结案筛选 + 清空已结案 */}
              <div className="board-control-strip">
                <button
                  className="mini-btn accent board-triage-cta"
                  title="把全部未结案任务与 Git 实况打包交给左侧反重力主 Agent 按 L1/L2/L3 护栏自动处理并回写状态"
                  onClick={async () => {
                    playSfx('click', sound)
                    const res = await window.starbridge.dispatchAutoTriage()
                    flashToast(res.detail ?? '已交给主 Agent 智能分诊')
                  }}
                >
                  🤖 主 Agent 智能接管 ({openCount})
                </button>
              </div>

              <div className="board-filter-row">
                <div style={{ display: 'flex', gap: 3 }}>
                  <button
                    className={`mini-btn ${boardFilter === 'open' ? 'accent' : ''}`}
                    onClick={() => setBoardFilter('open')}
                  >
                    待办({openCount})
                  </button>
                  <button
                    className={`mini-btn ${boardFilter === 'done' ? 'accent' : ''}`}
                    onClick={() => setBoardFilter('done')}
                  >
                    已结案({doneCount})
                  </button>
                </div>
                {doneCount > 0 && (
                  <button
                    className="mini-btn"
                    title="一键清理所有已结案任务"
                    onClick={async () => {
                      const n = await window.starbridge.clearDoneBoard()
                      flashToast(`🧹 已清理 ${n} 条已结案任务`)
                    }}
                  >
                    清已结案
                  </button>
                )}
              </div>

              {/* 2×2 紧致 METR 珊瑚红共享编队 */}
              {sharedEnsembles.length > 0 && (
                <div className="shared-ensemble-grid" title="METR 共享编队（全项目通用工具链）">
                  {sharedEnsembles.map((ens) => (
                    <button
                      key={ens.id}
                      className="shared-pill"
                      title={ens.description}
                      onClick={async () => {
                        playSfx('click', sound)
                        const res = await window.starbridge.triggerEnsemble(ens.id)
                        flashToast(res.detail ?? `已触发 ${ens.name}`)
                      }}
                    >
                      ● {ens.shortLabel}
                    </button>
                  ))}
                </div>
              )}

              <SteComposer />

              {selectedNode && (
                <div className="topo-filter-bar">
                  <span>
                    星图筛选：<b>{selectedNode}</b>（{filteredBoard.length} 条）
                  </span>
                  <button className="mini-btn" onClick={() => setSelectedNode(null)}>
                    × 清除
                  </button>
                </div>
              )}

              {filteredBoard.length === 0 ? (
                <div style={{ color: 'var(--muted)', fontSize: 11, paddingTop: 6 }}>
                  {selectedNode
                    ? '该编队暂无对应记录，点上方「× 清除」看全部。'
                    : boardFilter === 'open'
                      ? '✓ 当前无未结案待办。发起派单或点项目【立即继续】会自动入列。'
                      : '暂无已结案归档任务。'}
                </div>
              ) : (
                filteredBoard.map((b) => {
                  const nextStatus = BOARD_NEXT_STATUS[b.status]
                  return (
                    <div key={b.id} className={`board-item status-${b.status}`}>
                      <div className="board-meta">
                        <span className="board-route" title={`${b.from} → ${b.to}`}>
                          {b.from} → {b.to}
                        </span>
                        <span className={`board-status-badge s-${b.status}`}>
                          {BOARD_STATUS_LABELS[b.status]}
                        </span>
                      </div>
                      <button
                        className="board-title-btn"
                        title="点击展开详情与完整操作确认面板"
                        onClick={() => setActiveTaskEntryId(b.id)}
                      >
                        {b.title ?? b.text.slice(0, 32)}
                      </button>
                      <div className="board-text clamp-2" onClick={() => setActiveTaskEntryId(b.id)}>
                        {b.text}
                      </div>
                      {b.resolution && <div className="board-resolution">✓ {b.resolution}</div>}
                      {b.artifacts && b.artifacts.length > 0 && (
                        <div className="board-artifacts">
                          {b.artifacts.map((art) => (
                            <button
                              key={art}
                              className="mini-btn"
                              onClick={() => void window.starbridge.openPathExternal(art)}
                              title={art}
                            >
                              📎 {art.split(/[\\/]/).pop()}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="board-actions">
                        <button
                          className="mini-btn accent"
                          title="重新派发至目标窗口执行"
                          onClick={() => void handleRerunEntry(b)}
                        >
                          ▶ 执行
                        </button>
                        {b.status !== 'done' && (
                          <button
                            className="mini-btn"
                            title={`一键标为已结案（或右键推进至：${BOARD_STATUS_LABELS[nextStatus]}）`}
                            onClick={() => void window.starbridge.updateBoardStatus(b.id, 'done')}
                            onContextMenu={(e) => {
                              e.preventDefault()
                              void window.starbridge.advanceBoardStatus(b.id)
                            }}
                          >
                            ✓ 结案
                          </button>
                        )}
                        <button
                          className="mini-btn shared-btn"
                          title="调用 M8 独立苛刻审稿交由 Gemini 挑刺"
                          onClick={() => void handleM8Audit(b)}
                        >
                          M8
                        </button>
                        <button
                          className="mini-btn"
                          title="删除此条任务记录"
                          onClick={async () => {
                            await window.starbridge.deleteBoardEntry(b.id)
                            flashToast(`🗑 已删除工单 #${b.id}`)
                          }}
                        >
                          🗑
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}
        </aside>
      )}

      {/* 右侧栏 2：迷你切换框 · 三排 11 板块手风琴放大 / 全舞台独享 / 磁吸互换总控矩阵 */}
      {layout.regions.sidebarMini && (
        <aside
          data-panel="mini-matrix"
          className="hud-box side-panel"
          style={{
            left: layout.regions.sidebarMini.x,
            top: layout.regions.sidebarMini.y,
            width: layout.regions.sidebarMini.w,
            height: layout.regions.sidebarMini.h
          }}
        >
          <div className="side-head">
            <span>迷你切换框 · 11板块总控</span>
            <div style={{ display: 'flex', gap: 3 }}>
              {(
                [
                  ['accordion', '本排'],
                  ['stage', '⤢全屏'],
                  ['swap', '⇄互换']
                ] as const
              ).map(([mKey, mLbl]) => (
                <button
                  key={mKey}
                  className={`mini-btn ${miniActionMode === mKey ? 'accent' : ''}`}
                  title={
                    mKey === 'accordion'
                      ? '本排手风琴模式：点下方任意板块即在该排放大为主框'
                      : mKey === 'stage'
                        ? '全舞台独享模式：点下方任意板块即占满整个主舞台（再点还原）'
                        : '传送互换模式：选定板块进入磁吸扩展位'
                  }
                  onClick={() => setMiniActionMode(mKey)}
                >
                  {mLbl}
                </button>
              ))}
            </div>
          </div>

          <div className="side-content mini-matrix-content">
            {(
              [
                {
                  rowTitle: '一排 · AI与知识',
                  isSplit: row1ViewMode === 'split',
                  onToggleSplit: () =>
                    void window.starbridge.setRow1ViewMode(row1ViewMode === 'accordion' ? 'split' : 'accordion'),
                  items: [
                    { slot: 'doubao' as SlotId, short: '豆包' },
                    { slot: 'gemini' as SlotId, short: 'Gemini' },
                    { slot: 'feishuWiki' as SlotId, short: '知识库' },
                    { slot: 'githubHome' as SlotId, short: '我的GH仓' }
                  ]
                },
                {
                  rowTitle: '二排 · 核心工具',
                  isSplit: utilViewMode === 'split',
                  onToggleSplit: () =>
                    void window.starbridge.setUtilViewMode(utilViewMode === 'tabs' ? 'split' : 'tabs'),
                  items: [
                    { slot: 'feishuMinutes' as SlotId, short: '总控/转写' },
                    { slot: 'obsidian' as SlotId, short: 'Obsidian' },
                    { slot: 'githubDesktop' as SlotId, short: 'Desktop' }
                  ]
                },
                {
                  rowTitle: '三排 · 破界与情报',
                  isSplit: row3ViewMode === 'split',
                  onToggleSplit: () =>
                    void window.starbridge.setRow3ViewMode(row3ViewMode === 'accordion' ? 'split' : 'accordion'),
                  items: [
                    { slot: 'xList' as SlotId, short: '破界奇闻' },
                    { slot: 'trending' as SlotId, short: 'GH飙升卡' },
                    { slot: 'radar' as SlotId, short: '前沿速览' }
                  ]
                }
              ] as const
            ).map((grp) => (
              <div key={grp.rowTitle} className="mini-matrix-row-group">
                <div className="mini-matrix-row-hdr">
                  <span>{grp.rowTitle}</span>
                  {mode === 'panorama' && (
                    <button className="mini-link-btn" onClick={grp.onToggleSplit}>
                      {grp.isSplit ? '切主次' : '切平铺'}
                    </button>
                  )}
                </div>
                <div className="mini-matrix-pills">
                  {grp.items.map(({ slot, short }) => {
                    const isNativeSlot =
                      slot === 'doubao' ||
                      slot === 'gemini' ||
                      slot === 'obsidian' ||
                      slot === 'githubDesktop' ||
                      slot === 'feishuMinutes'
                    const online = isNativeSlot
                      ? Boolean(dockMap[slot] && dockMap[slot]?.status !== 'missing')
                      : true
                    const isRowActive =
                      focus === slot ||
                      (miniActionMode === 'swap' && miniSlot === slot) ||
                      (mode === 'panorama' &&
                        focus === null &&
                        ((ROW1_SLOTS.includes(slot as Row1SlotId) &&
                          row1ViewMode === 'accordion' &&
                          activeRow1Slot === slot) ||
                          (UTIL_SLOTS.includes(slot as UtilSlotId) &&
                            utilViewMode === 'tabs' &&
                            activeUtilSlot === slot) ||
                          (ROW3_SLOTS.includes(slot as Row3SlotId) &&
                            row3ViewMode === 'accordion' &&
                            activeRow3Slot === slot)))

                    return (
                      <button
                        key={slot}
                        className={`mini-matrix-btn ${isRowActive ? 'active' : ''}`}
                        title={`${SLOT_LABELS[slot]}（当前模式：${
                          miniActionMode === 'accordion'
                            ? '点击在本排放大为主框'
                            : miniActionMode === 'stage'
                              ? '点击全舞台独享放大'
                              : '点击选入传送互换位'
                        }）`}
                        onClick={() => {
                          playSfx('click', sound)
                          if (miniActionMode === 'stage') {
                            void window.starbridge.toggleFocus(focus === slot ? null : slot)
                            return
                          }
                          if (miniActionMode === 'swap') {
                            void window.starbridge.swapMiniSlot(slot)
                            return
                          }
                          if (focus !== null) void window.starbridge.toggleFocus(null)
                          if (ROW1_SLOTS.includes(slot as Row1SlotId)) {
                            void window.starbridge.setRow1Slot(slot as Row1SlotId)
                          } else if (UTIL_SLOTS.includes(slot as UtilSlotId)) {
                            void window.starbridge.setUtilSlot(slot as UtilSlotId)
                          } else if (ROW3_SLOTS.includes(slot as Row3SlotId)) {
                            void window.starbridge.setRow3Slot(slot as Row3SlotId)
                          }
                        }}
                      >
                        <span className={`led ${online ? 'ok' : 'info'}`} />
                        <span>{short}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            <div className="mini-matrix-footer">
              <button
                className={`mini-matrix-btn cmd-pill ${focus === 'command' ? 'active' : ''}`}
                title="全舞台放大或还原左侧「反重力 · 总控」"
                onClick={() => {
                  playSfx('click', sound)
                  void window.starbridge.toggleFocus(focus === 'command' ? null : 'command')
                }}
              >
                <span className={`led ${dockMap.command && dockMap.command.status !== 'missing' ? 'ok' : 'info'}`} />
                <span>⚓ 反重力·总控 {focus === 'command' ? '(还原)' : '(⤢全屏)'}</span>
              </button>
              {popoutSlot !== null && (
                <button
                  className="mini-btn accent"
                  title="将当前弹起的实窗立即缩回星桥"
                  onClick={() => void window.starbridge.popoutPortal(null)}
                >
                  ↩ 缩回弹起
                </button>
              )}
              {focus !== null && (
                <button
                  className="mini-btn accent"
                  onClick={() => void window.starbridge.toggleFocus(null)}
                >
                  ↩ 还原11格
                </button>
              )}
              {miniSlot ? (
                <button
                  className="mini-btn accent"
                  title={`已选互换起点：${SLOT_LABELS[miniSlot]}（再点另一个板块完成互换，或点此取消）`}
                  onClick={() => void window.starbridge.swapMiniSlot(null)}
                >
                  ⇄ {SLOT_LABELS[miniSlot].slice(0, 4)} ×
                </button>
              ) : (
                (miniActionMode === 'swap' || hasSwappedSlots) && (
                  <button
                    className="mini-btn"
                    title="一键复位所有互换过的板块回默认坐标"
                    onClick={() => {
                      void window.starbridge.swapMiniSlot(null)
                      flashToast('↺ 已复位所有板块至默认排布')
                    }}
                  >
                    ↺ 复位
                  </button>
                )
              )}
            </div>
          </div>
        </aside>
      )}

      {/* 右侧栏 3：交互式 METR 力导向星图 + v4.4 零冲突快捷键指引 */}
      {layout.regions.sidebarGuide && (
        <aside
          data-panel="guide"
          className="hud-box side-panel"
          style={{
            left: layout.regions.sidebarGuide.x,
            top: layout.regions.sidebarGuide.y,
            width: layout.regions.sidebarGuide.w,
            height: layout.regions.sidebarGuide.h
          }}
        >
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
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  className="mini-btn accent"
                  title="播放星桥生长演示动画"
                  onClick={() => setDemoOpen(true)}
                >
                  ▶ 演示
                </button>
                <button className="mini-btn" onClick={() => setTopoExpanded(true)}>
                  展开
                </button>
              </div>
            )}
          </div>
          <div className="side-content" style={{ overflow: guideTab === 'topo' ? 'hidden' : 'auto' }}>
            {guideTab === 'topo' ? (
              <TopologyGraph onJumpDeck={(d) => void window.starbridge.setDeck(d)} />
            ) : (
              <>
                <div className="guide-subtabs">
                  <button
                    className={`mini-btn ${guideMode === 'bridge' ? 'accent' : ''}`}
                    onClick={() => setGuideMode('bridge')}
                  >
                    舰桥 & 多库联通
                  </button>
                  <button
                    className={`mini-btn ${guideMode === 'cosmic' ? 'accent' : ''}`}
                    onClick={() => setGuideMode('cosmic')}
                  >
                    星舰 & 12级深空
                  </button>
                </div>
                {guideMode === 'bridge' ? (
                  <ul className="guide-list">
                    <li>
                      <span>一键全启并归位完整星桥</span>
                      <kbd>Ctrl+Alt+Home</kbd>
                    </li>
                    <li>
                      <span>深空星海观景 ↔ 工作区</span>
                      <kbd>Ctrl+Alt+Shift+G</kbd>
                    </li>
                    <li>
                      <span>切换 4 甲板 / 退出全屏</span>
                      <kbd>Ctrl+Alt+1~4 / End</kbd>
                    </li>
                    <li>
                      <span>宽窗焦点快切 5 大工具</span>
                      <kbd>Alt+Shift+1~5</kbd>
                    </li>
                    <li>
                      <span>底栏 VPN 左键测速 / 右键唤起</span>
                      <kbd>左键 / 右键</kbd>
                    </li>
                    <li>
                      <span>窗口 📌 绑仓 / 情报多库选单</span>
                      <kbd>点击框顶 📌 / 📥</kbd>
                    </li>
                    <li>
                      <span>一键隐藏 / 唤回舰桥</span>
                      <kbd>Ctrl+Alt+Space</kbd>
                    </li>
                  </ul>
                ) : (
                  <ul className="guide-list">
                    <li>
                      <span>手动矢量驾驶曲速星舰 SF-01</span>
                      <kbd>W A S D / 方向键</kbd>
                    </li>
                    <li>
                      <span>双联脉冲激光采集奇点晶簇</span>
                      <kbd>Space</kbd>
                    </li>
                    <li>
                      <span>阿库别瑞曲速护盾加力过载</span>
                      <kbd>Shift</kbd>
                    </li>
                    <li>
                      <span>冲入卡冈图雅黑洞穿越虫洞</span>
                      <kbd>B</kbd>
                    </li>
                    <li>
                      <span>开启 / 退出鼠标光标实时领航</span>
                      <kbd>F</kbd>
                    </li>
                    <li>
                      <span>瞬移 12 级宇宙星域（全景态）</span>
                      <kbd>1~9 / 0 / - / =</kbd>
                    </li>
                    <li>
                      <span>先关百科卡 → 再退回工作台</span>
                      <kbd>Esc</kbd>
                    </li>
                  </ul>
                )}
                <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4, lineHeight: 1.45 }}>
                  Bridge：{bridgePort ? `127.0.0.1:${bridgePort}` : '未启动'} · 右键系统托盘可彻底退出。
                </div>
              </>
            )}
          </div>
        </aside>
      )}
    </>
  )
})
