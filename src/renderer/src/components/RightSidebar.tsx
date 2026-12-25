import React, { useMemo, useState } from 'react'
import {
  BOARD_NEXT_STATUS,
  BOARD_STATUS_LABELS,
  SLOT_LABELS,
  type BoardEntry,
  type NativeSlotId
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
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const ensembles = useBridgeStore((s) => s.state?.ensembles ?? [])
  const miniSlot = useBridgeStore((s) => s.state?.miniSlot ?? null)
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
                      title="点击弹出 Git 确认面板（联通 GitHub Desktop / Fetch / Pull / Commit / Push）"
                      onClick={() => setGitModalRepoPath(p.repoPath)}
                    >
                      {p.error ? '异常' : `↑${p.ahead} ↓${p.behind} ✎${p.changes}`}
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
                      title="打开仓库同步确认面板（联通 GitHub Desktop）"
                      onClick={() => setGitModalRepoPath(p.repoPath)}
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

      {/* 右侧栏 2：迷你切换框 & 快速传送门 */}
      {layout.regions.sidebarMini && (
        <aside
          className="hud-box side-panel"
          style={{
            left: layout.regions.sidebarMini.x,
            top: layout.regions.sidebarMini.y,
            width: layout.regions.sidebarMini.w,
            height: layout.regions.sidebarMini.h
          }}
        >
          <div className="side-head">
            <span>迷你切换框 · 传送扩展位</span>
            {miniSlot && (
              <button className="mini-btn" onClick={() => void window.starbridge.swapMiniSlot(null)}>
                清空
              </button>
            )}
          </div>
          <div className="side-content" style={{ justifyContent: 'space-between' }}>
            {miniSlot ? (
              <div className="repo-card">
                <div className="repo-card-top">
                  <span className="repo-name">⇄ {SLOT_LABELS[miniSlot]}</span>
                  <button
                    className="mini-btn accent"
                    onClick={() => void window.starbridge.toggleFocus(miniSlot)}
                  >
                    放大
                  </button>
                </div>
                <div className="repo-commit">也可直接拖拽窗口到另一格位 ≤110px 触发金色磁吸互换</div>
              </div>
            ) : (
              <div style={{ color: 'var(--muted)', fontSize: 10.5, lineHeight: 1.45 }}>
                点格位右上角 <b>⇄</b> 或直接将原生窗口拖近另一格位（≤110px 金色双环预览）即可松手互换。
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

      {/* 右侧栏 3：交互式 METR 力导向星图 + v4.4 零冲突快捷键指引 */}
      {layout.regions.sidebarGuide && (
        <aside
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
                    <span>切换 4 块甲板（零冲突）</span>
                    <kbd>Ctrl+Alt+1~4</kbd>
                  </li>
                  <li>
                    <span>宽窗焦点快切 5 大工具</span>
                    <kbd>Alt+Shift+1~5</kbd>
                  </li>
                  <li>
                    <span>退出全屏 / 缩回星桥</span>
                    <kbd>Ctrl+Alt+End</kbd>
                  </li>
                  <li>
                    <span>一键隐藏 / 唤回舰桥</span>
                    <kbd>Ctrl+Alt+Space</kbd>
                  </li>
                  <li>
                    <span>强制重新吸附全部窗口</span>
                    <kbd>Ctrl+Alt+Shift+R</kbd>
                  </li>
                </ul>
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
