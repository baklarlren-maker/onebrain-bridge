import React, { useMemo } from 'react'
import {
  BOARD_NEXT_STATUS,
  BOARD_STATUS_LABELS,
  SLOT_LABELS,
  type BoardEntry
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'
import { SteComposer } from './SteComposer'
import { TiltCard } from './TiltCard'
import { TopologyGraph } from './TopologyGraph'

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
  const selectedNode = useBridgeStore((s) => s.selectedEnsembleNode)
  const setSelectedNode = useBridgeStore((s) => s.setSelectedEnsembleNode)
  const sidebarDrawerOpen = useBridgeStore((s) => s.sidebarDrawerOpen)
  const setSidebarDrawerOpen = useBridgeStore((s) => s.setSidebarDrawerOpen)
  const coolingMap = useBridgeStore((s) => s.coolingMap)
  const triggerCooling = useBridgeStore((s) => s.triggerCooling)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const sharedEnsembles = useMemo(
    () => ensembles.filter((e) => e.role === 'shared'),
    [ensembles]
  )

  const filteredBoard = useMemo(() => {
    if (!selectedNode) return board
    const key = selectedNode.toLowerCase()
    return board.filter((b) => {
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
  }, [board, selectedNode])

  if (!layout) return null
  const enableTilt = fxTier === 'high'

  const handleReturnReview = async (entry: BoardEntry): Promise<void> => {
    const prompt = `【任务板回流复盘】请复盘任务 #${entry.id}（${entry.from} → ${entry.to}）：\n${entry.text}\n请对照验收标准给出当前缺口与下一步精确动作。`
    const res = await window.starbridge.dispatchText({
      to: 'command',
      text: prompt,
      from: '任务板回流',
      ensembleId: entry.ensembleId ?? 'command',
      kind: 'review'
    })
    flashToast(res.detail ?? '已送回总控复盘')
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

  // 右侧栏收折为 14px 磁吸边轨模式（豆包 + Gemini 小屏零溢出并排时自动启用）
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
          {board.length > 0 && <span className="edge-rail-badge">{board.length}</span>}
        </button>

        {sidebarDrawerOpen && (
          <div className="sidebar-drawer-overlay" onClick={() => setSidebarDrawerOpen(false)}>
            <div className="sidebar-drawer-panel" onClick={(e) => e.stopPropagation()}>
              <div className="side-head">
                <span>✦ 星桥指挥侧栏（浮层抽屉）</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    className="mini-btn accent"
                    title="固定展开侧栏（小屏下上方将切回单窗大格）"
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
                      <span className="repo-badges">
                        {p.error ? '异常' : `↑${p.ahead} ↓${p.behind} ✎${p.changes}`}
                      </span>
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
                        onClick={() => void window.starbridge.openRepoInDesktop(p.repoPath)}
                      >
                        GH
                      </button>
                    </div>
                  </div>
                ))}

                <div className="drawer-section-title" style={{ marginTop: 6 }}>
                  共享编队 & STE 派单器
                </div>
                {sharedEnsembles.length > 0 && (
                  <div className="shared-ensemble-strip">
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
      {/* 右侧栏 1：项目进度卡 & METR 共享编队任务板 */}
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
                任务板({board.length})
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
                title="收折右侧栏为 14px 磁吸边轨（为并排主战区腾出宽度）"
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
                </TiltCard>
              ))}
            </div>
          ) : (
            <div className="side-content">
              {/* METR 珊瑚红 Shared 共享编队一键触发栏 */}
              {sharedEnsembles.length > 0 && (
                <div className="shared-ensemble-strip" title="METR 共享编队（全项目通用工具链）">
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
                    ? '该编队暂无任务留痕，点击上方「× 清除」查看全部记录。'
                    : '共享任务板暂无记录。发起 STE 派单或点击【立即继续】会自动留痕。'}
                </div>
              ) : (
                filteredBoard.map((b) => {
                  const nextStatus = BOARD_NEXT_STATUS[b.status]
                  return (
                    <div key={b.id} className={`board-item status-${b.status}`}>
                      <div className="board-meta">
                        <span>
                          {b.from} → {b.to}
                        </span>
                        <span className={`board-status-badge s-${b.status}`}>
                          {BOARD_STATUS_LABELS[b.status]}
                        </span>
                      </div>
                      <div className="board-text">{b.text}</div>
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
                        {b.status !== 'done' && (
                          <button
                            className="mini-btn"
                            title={`推进状态至：${BOARD_STATUS_LABELS[nextStatus]}`}
                            onClick={() => void window.starbridge.advanceBoardStatus(b.id)}
                          >
                            → {BOARD_STATUS_LABELS[nextStatus]}
                          </button>
                        )}
                        <button
                          className="mini-btn"
                          title="将此任务送回反重力总控复盘"
                          onClick={() => void handleReturnReview(b)}
                        >
                          总控复盘
                        </button>
                        <button
                          className="mini-btn shared-btn"
                          title="调用 M8 独立苛刻审稿交由 Gemini 挑刺"
                          onClick={() => void handleM8Audit(b)}
                        >
                          M8 挑刺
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

      {/* 右侧栏 3：交互式 METR 力导向星图 + v4 零冲突快捷键指引 */}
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
                    <span>一键召回并归位完整星桥</span>
                    <kbd>Ctrl+Alt+Home</kbd>
                  </li>
                  <li>
                    <span>切换 4 块甲板（零冲突）</span>
                    <kbd>Ctrl+Alt+1~4</kbd>
                  </li>
                  <li>
                    <span>舰桥聚焦时单键切甲板</span>
                    <kbd>1 / 2 / 3 / 4</kbd>
                  </li>
                  <li>
                    <span>宽窗焦点快切 5 大工具</span>
                    <kbd>Alt+Shift+1~5</kbd>
                  </li>
                  <li>
                    <span>退出全屏 / 缩回星桥（零QQ冲突）</span>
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
                  <li>
                    <span>同格归位 / 跨格互换</span>
                    <kbd>青环吸回 · 金环互换</kbd>
                  </li>
                  <li>
                    <span>点右上角 ✕ 行为</span>
                    <kbd>收进托盘不杀进程</kbd>
                  </li>
                </ul>
                <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4, lineHeight: 1.45 }}>
                  Bridge：{bridgePort ? `127.0.0.1:${bridgePort}` : '未启动'} · 右键系统托盘图标可彻底退出并释放全部窗口。
                </div>
              </>
            )}
          </div>
        </aside>
      )}
    </>
  )
})
