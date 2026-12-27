import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { ObservatoryWorld, ThemeId } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

interface DemoAct {
  id: number
  title: string
  subtitle: string
  startMs: number
  endMs: number
  modeTag: string
  accent: string
  stageKind:
    | 'theme-unify'
    | 'accordion-3row'
    | 'slot-tickers'
    | 'dual-ai'
    | 'multi-vault-repo'
    | 'world-cosmos'
    | 'world-mech'
    | 'world-mars'
  ctaLabel: string
  action: 'sync-dark' | 'panorama' | 'dual-ai-tab' | 'topo' | ObservatoryWorld
}

const TOTAL_MS = 28_000

const ACTS: DemoAct[] = [
  {
    id: 1,
    title: '第一幕 · 全域色调三栈统一（告别白框黑框割裂）',
    subtitle:
      '深空舰桥 / 机甲纪元 / 火星殖民三套主题联动 Win11 原生窗口发光边框染色、网页防刺眼深色皮肤、0延迟穿透融色滤光罩与外部软件一键深色同步。',
    startMs: 0,
    endMs: 3500,
    modeTag: 'ACT 1 · CHAMELEON TINT',
    accent: '#38bdf8',
    stageKind: 'theme-unify',
    ctaLabel: '🌗 立即执行深色统一',
    action: 'sync-dark'
  },
  {
    id: 2,
    title: '第二幕 · 4K 三排全手风琴主次点击放大联动',
    subtitle:
      '第一排(4框)、第二排(3框)、第三排(3框)全部支持「点谁放大谁」：被点格位瞬间扩展至 930~1080px 主阅读视野，同排其余框自动收为无黑屏高清动态活卡。',
    startMs: 3500,
    endMs: 7000,
    modeTag: 'ACT 2 · 3-ROW ACCORDION',
    accent: '#34d399',
    stageKind: 'accordion-3row',
    ctaLabel: '⊞ 切至全景体验三排联动',
    action: 'panorama'
  },
  {
    id: 3,
    title: '第三幕 · 11 框各自独立的上下文专属滚动提醒',
    subtitle:
      '彻底消灭全屏滚同一句话：总控滚分诊待办、豆包/Gemini滚专属工单、Obsidian滚 8 库新笔记、Desktop滚变更文件名、飙升榜与雷达各滚硬核突破。',
    startMs: 7000,
    endMs: 10500,
    modeTag: 'ACT 3 · 11 CONTEXT TICKERS',
    accent: '#60a5fa',
    stageKind: 'slot-tickers',
    ctaLabel: '⊞ 查看 11 框实时提醒',
    action: 'panorama'
  },
  {
    id: 4,
    title: '第四幕 · 豆包 + Gemini 双发赛马 & M8 苛刻审稿',
    subtitle:
      'STE 提词器一键双发同步对比，未启动软件自动拉起并配备 600ms 防吞词剪贴板保留；任务板工单点「M8」即交由 Gemini 按 P0/P1 独立挑刺。',
    startMs: 10500,
    endMs: 14000,
    modeTag: 'ACT 4 · DUAL-AI & M8 AUDIT',
    accent: '#f87171',
    stageKind: 'dual-ai',
    ctaLabel: '⚡ 打开右侧 STE 双发台',
    action: 'dual-ai-tab'
  },
  {
    id: 5,
    title: '第五幕 · 5 大主力 GitHub 仓库 × 8 大 Obsidian 知识库精准联通',
    subtitle:
      '情报入库弹出 8 库确认选单，派发解读严格隔离单个关联仓库，窗口支持「📌 绑库」，提交前自动执行公开仓 ZERO_LEAKS 零敏感信息扫描。',
    startMs: 14000,
    endMs: 17500,
    modeTag: 'ACT 5 · 5 REPOS × 8 VAULTS',
    accent: '#a78bfa',
    stageKind: 'multi-vault-repo',
    ctaLabel: '✦ 展开五层全量星桥星图',
    action: 'topo'
  },
  {
    id: 6,
    title: '第六幕 · 独立交互世界①：🌌 12 尺度深空星海 & 黑洞虫洞',
    subtitle:
      '从 408km 近地极光空间站无级缩放至 930 亿光年宇宙纤维网，含 3500 颗 Gaia 真实恒星，支持 WASD 手驾曲速星舰 SF-01 与 B 键穿越卡冈图雅黑洞虫洞。',
    startMs: 17500,
    endMs: 21000,
    modeTag: 'ACT 6 · 12-SCALE COSMOS',
    accent: '#38bdf8',
    stageKind: 'world-cosmos',
    ctaLabel: '🌌 立即进入深空星海',
    action: 'cosmos'
  },
  {
    id: 7,
    title: '第七幕 · 独立交互世界②：🤖 机甲纪元 · 机械乐园',
    subtitle:
      '拉丝枪铁钛灰 + 荧光量子绿×电光钨金巨构母港：操控零号机甲 MECH-01 发射量子校准激光采集晶核，点选 6 座 2D IK 智能机械臂工位触发全场超频齐射。',
    startMs: 21000,
    endMs: 24500,
    modeTag: 'ACT 7 · CYBER-MECH PARADISE',
    accent: '#00f5a0',
    stageKind: 'world-mech',
    ctaLabel: '🤖 立即进入机甲纪元',
    action: 'cyber-mech'
  },
  {
    id: 8,
    title: '第八幕 · 独立交互世界③：🚀 马斯克火星殖民 · 星舰基地',
    subtitle:
      '融合地火霍曼转移百舰编队轨道层 + 阿卡迪亚平原城建沙盘层：Space 实操 Starship 反推着陆与筷子塔夹取回收，WASD 驾驶 Cybertruck 采水冰推进百万移民！',
    startMs: 24500,
    endMs: 28000,
    modeTag: 'ACT 8 · SPACEX MARS COLONY',
    accent: '#fb923c',
    stageKind: 'world-mars',
    ctaLabel: '🚀 立即进入火星殖民',
    action: 'mars-colony'
  }
]

interface GraphNodeDef {
  id: string
  label: string
  x: number
  y: number
  color: string
  appearAt: number
  r: number
}

const GRAPH_NODES: GraphNodeDef[] = [
  { id: 'commander', label: '指挥官', x: 165, y: 24, color: '#34d399', appearAt: 150, r: 12 },
  { id: 'command', label: '反重力总控', x: 165, y: 72, color: '#38bdf8', appearAt: 600, r: 14 },
  { id: 'doubao', label: '豆包', x: 86, y: 124, color: '#38bdf8', appearAt: 2200, r: 11 },
  { id: 'gemini', label: 'Gemini(M8)', x: 244, y: 124, color: '#eab308', appearAt: 2800, r: 11 },
  { id: 'board', label: 'METR任务板', x: 165, y: 174, color: '#f87171', appearAt: 5200, r: 12 },
  { id: 'obs8', label: 'Obsidian(8库)', x: 58, y: 228, color: '#00f5a0', appearAt: 8200, r: 11 },
  { id: 'feishu', label: '知识库&妙记', x: 165, y: 228, color: '#60a5fa', appearAt: 9600, r: 10 },
  { id: 'radar6', label: '六路科技雷达', x: 272, y: 228, color: '#fb923c', appearAt: 11200, r: 10 },
  { id: 'repos5', label: '5大GitHub主力仓', x: 104, y: 288, color: '#a78bfa', appearAt: 14200, r: 12 },
  { id: 'worlds3', label: '星海/机甲/火星三世界', x: 232, y: 288, color: '#00f5a0', appearAt: 17800, r: 12 }
]

const GRAPH_EDGES: Array<{ from: string; to: string; appearAt: number; color: string }> = [
  { from: 'commander', to: 'command', appearAt: 500, color: '#34d399' },
  { from: 'command', to: 'doubao', appearAt: 2400, color: '#38bdf8' },
  { from: 'command', to: 'gemini', appearAt: 3000, color: '#eab308' },
  { from: 'doubao', to: 'board', appearAt: 5500, color: '#f87171' },
  { from: 'gemini', to: 'board', appearAt: 5800, color: '#f87171' },
  { from: 'board', to: 'obs8', appearAt: 8500, color: '#00f5a0' },
  { from: 'board', to: 'feishu', appearAt: 9900, color: '#60a5fa' },
  { from: 'board', to: 'radar6', appearAt: 11500, color: '#fb923c' },
  { from: 'obs8', to: 'repos5', appearAt: 14500, color: '#a78bfa' },
  { from: 'command', to: 'worlds3', appearAt: 18100, color: '#00f5a0' }
]

interface Props {
  onClose: () => void
}

/**
 * v4.9 八幕全功能 + 三大独立可交互世界实景演示播放器（纯 SVG + CSS 轻量驱动，关闭后 0% GPU 占用）：
 * 完整覆盖：全域融色 -> 三排手风琴 -> 11框独立提醒 -> 双发M8 -> 5仓×8库 -> 深空星海 -> 机甲纪元 -> 马斯克火星殖民。
 */
export const BridgeDemoPlayer: React.FC<Props> = ({ onClose }) => {
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const reposCount = useBridgeStore((s) => s.state?.repos.length ?? 5)
  const vaultsCount = useBridgeStore((s) => s.state?.obsidianVaults.length ?? 8)
  const flashToast = useBridgeStore((s) => s.flashToast)
  const setProjTab = useBridgeStore((s) => s.setProjTab)
  const setTopoExpanded = useBridgeStore((s) => s.setTopoExpanded)

  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1)
  const [elapsedMs, setElapsedMs] = useState(0)

  const lastTsRef = useRef<number>(0)
  const rafRef = useRef<number>(0)

  useEffect(() => {
    if (!playing) return
    lastTsRef.current = performance.now()
    const tick = (now: number): void => {
      const dt = Math.min(80, now - lastTsRef.current)
      lastTsRef.current = now
      setElapsedMs((cur) => {
        const next = cur + dt * speed
        if (next >= TOTAL_MS) {
          setPlaying(false)
          return TOTAL_MS
        }
        return next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [playing, speed])

  const currentAct = useMemo(
    () => ACTS.find((a) => elapsedMs >= a.startMs && elapsedMs < a.endMs) ?? ACTS[ACTS.length - 1],
    [elapsedMs]
  )

  const actProgress = useMemo(() => {
    const span = Math.max(1, currentAct.endMs - currentAct.startMs)
    return Math.min(1, Math.max(0, (elapsedMs - currentAct.startMs) / span))
  }, [currentAct, elapsedMs])

  const nodeMap = useMemo(() => new Map(GRAPH_NODES.map((n) => [n.id, n])), [])

  const jumpToAct = (idx: number): void => {
    const clamped = Math.max(0, Math.min(ACTS.length - 1, idx))
    setElapsedMs(ACTS[clamped].startMs + 20)
    playSfx('click', sound)
  }

  const executeActCta = async (act: DemoAct): Promise<void> => {
    playSfx('warp', sound)
    if (act.action === 'sync-dark') {
      const res = await window.starbridge.syncExternalDarkTheme()
      flashToast(res.detail)
      return
    }
    onClose()
    if (act.action === 'panorama') {
      await window.starbridge.setObservatoryMode(false)
      await window.starbridge.setModeOverride('panorama')
      flashToast('⊞ 已切入 4K 三排手风琴全景舰桥：点击任意小卡即可放大为主框')
    } else if (act.action === 'dual-ai-tab') {
      await window.starbridge.setObservatoryMode(false)
      setProjTab('board')
      flashToast('⚡ 已展开右侧任务板与 STE 双发提词器')
    } else if (act.action === 'topo') {
      setTopoExpanded(true)
    } else {
      const themeMap: Record<ObservatoryWorld, ThemeId> = {
        cosmos: 'deep-space',
        'cyber-mech': 'cyber-mech',
        'mars-colony': 'mars-outpost'
      }
      await window.starbridge.setTheme(themeMap[act.action])
      await window.starbridge.setObservatoryWorld(act.action)
      await window.starbridge.setObservatoryMode(true)
    }
  }

  // 第二幕动态轮播：三排依次切换主框演示手风琴缩放
  const row1FocusIdx = Math.floor(actProgress * 4) % 4
  const row2FocusIdx = Math.floor((actProgress * 3 + 1) % 3)
  const row3FocusIdx = Math.floor((actProgress * 3 + 2) % 3)
  const themeCycleIdx = Math.floor(actProgress * 3) % 3

  return (
    <div className="modal-backdrop demo-backdrop" onClick={onClose}>
      <div className="modal-card demo-player-card v49-demo-card" onClick={(e) => e.stopPropagation()}>
        <div className="demo-header">
          <div className="demo-title-wrap">
            <span className="demo-live-pill">▶ v4.9 FULL SHOWCASE</span>
            <strong>星桥 · OneBrain Bridge 全域融色、三排手风琴与三大交互世界演示</strong>
            <span className="demo-act-badge" style={{ borderColor: currentAct.accent, color: currentAct.accent }}>
              {currentAct.modeTag}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="hud-btn primary"
              onClick={() => void executeActCta(currentAct)}
            >
              {currentAct.ctaLabel}
            </button>
            <button
              className="hud-btn"
              onClick={async () => {
                onClose()
                const res = await window.starbridge.assembleBridge({ launchMissing: false })
                flashToast(`🧲 已接管本机 ${res.summonedCount} 个真实协同工具`)
              }}
            >
              🧲 归位真实工具
            </button>
            <button className="hud-btn" onClick={onClose}>
              关闭 (Esc)
            </button>
          </div>
        </div>

        <div className="demo-stage-grid">
          {/* 左舞台：8 幕高保真动态交互沙盘 */}
          <div className="demo-bridge-sim" style={{ borderColor: `${currentAct.accent}66` }}>
            <div className="demo-sim-topbar">
              <span className="mono" style={{ color: currentAct.accent }}>
                ✦ STARBRIDGE v4.9 · 2560×1392 4K PANORAMA
              </span>
              <div className="demo-sim-decks">
                {['🌌 深空星海', '🤖 机甲纪元', '🚀 火星殖民'].map((label, idx) => {
                  const active =
                    (currentAct.stageKind === 'world-cosmos' && idx === 0) ||
                    (currentAct.stageKind === 'world-mech' && idx === 1) ||
                    (currentAct.stageKind === 'world-mars' && idx === 2) ||
                    (currentAct.stageKind === 'theme-unify' && themeCycleIdx === idx)
                  return (
                    <span key={label} className={`demo-deck-chip ${active ? 'active' : ''}`}>
                      {label}
                    </span>
                  )
                })}
              </div>
              <span className="demo-sim-assemble">🛡 全域融色:开启</span>
            </div>

            <div className="demo-sim-body">
              {/* 左侧恒定反重力总控舱 */}
              <div className="demo-tile cmd in" style={{ borderColor: `${currentAct.accent}88` }}>
                <div className="demo-tile-hdr">
                  <span className="led ok" />
                  <span>反重力 · 总控</span>
                  <span className="mono">599×1300</span>
                </div>
                <div className="demo-mini-marquee">🎯 L1/L2/L3 待办分诊 · Bridge 在线</div>
                <div className="demo-tile-lines">
                  <div className="demo-line w80" />
                  <div className="demo-line w60 accent" />
                  <div className="demo-line w90" />
                  {currentAct.stageKind === 'theme-unify' && (
                    <div className="demo-beam-badge">
                      🎨 {themeCycleIdx === 0 ? '深空冰青护盾' : themeCycleIdx === 1 ? '机甲量子绿装甲' : '火星赤铁尾焰橙'}已统合白底窗
                    </div>
                  )}
                  {currentAct.stageKind === 'dual-ai' && (
                    <div className="demo-beam-badge">⚡ STE 双发赛马 → 豆包 + Gemini</div>
                  )}
                </div>
              </div>

              {/* 右侧主舞台：按 8 幕精确渲染真实交互结构 */}
              <div className="demo-sim-stage">
                {(currentAct.stageKind === 'theme-unify' ||
                  currentAct.stageKind === 'accordion-3row' ||
                  currentAct.stageKind === 'slot-tickers') && (
                  <div className="demo-3row-accordion">
                    {/* 第一排 4 框手风琴 */}
                    <div className="demo-acc-row">
                      {[
                        { name: '豆包', ticker: '💬 中文长文拆解 · STE左翼' },
                        { name: 'Gemini', ticker: '💎 M8苛刻挑刺 · P0/P1审稿' },
                        { name: '飞书知识库', ticker: '📘 持久会话 · 智能深色融色' },
                        { name: `主要仓库(${reposCount})`, ticker: `🐙 ${reposCount} 大本地主力仓库最新提交脉冲` }
                      ].map((it, idx) => {
                        const isMain = currentAct.stageKind === 'accordion-3row' ? row1FocusIdx === idx : idx === 0
                        return (
                          <div
                            key={it.name}
                            className={`demo-acc-cell ${isMain ? 'main' : 'side'}`}
                            style={isMain ? { borderColor: currentAct.accent } : undefined}
                          >
                            <div className="demo-acc-hdr">
                              <b>{it.name}</b>
                              <span>{isMain ? '主读 931px' : '活卡'}</span>
                            </div>
                            <div className="demo-acc-ticker">{it.ticker}</div>
                          </div>
                        )
                      })}
                    </div>

                    {/* 第二排 3 框手风琴 */}
                    <div className="demo-acc-row">
                      {[
                        { name: '会议转写', ticker: '🎙 实时录音逐字稿 → 行动项' },
                        { name: `Obsidian(${vaultsCount}库)`, ticker: '📚 8库最新笔记与00-Inbox流' },
                        { name: 'GitHub Desktop', ticker: '✎ 脏工作区变更文件名清单' }
                      ].map((it, idx) => {
                        const isMain = currentAct.stageKind === 'accordion-3row' ? row2FocusIdx === idx : idx === 1
                        return (
                          <div
                            key={it.name}
                            className={`demo-acc-cell ${isMain ? 'main' : 'side'}`}
                            style={isMain ? { borderColor: currentAct.accent } : undefined}
                          >
                            <div className="demo-acc-hdr">
                              <b>{it.name}</b>
                              <span>{isMain ? '主读 1079px' : '活卡'}</span>
                            </div>
                            <div className="demo-acc-ticker">{it.ticker}</div>
                          </div>
                        )
                      })}
                    </div>

                    {/* 第三排 3 框手风琴 */}
                    <div className="demo-acc-row">
                      {[
                        { name: 'X 列表', ticker: '𝕏 自动巡航滚屏 · 焦点关键词' },
                        { name: 'GH 飙升榜', ticker: '⭐ 今日Star暴涨开源黑马榜' },
                        { name: '前沿科技雷达', ticker: '🔥 arXiv / HF论文 / HN 高分突破' }
                      ].map((it, idx) => {
                        const isMain = currentAct.stageKind === 'accordion-3row' ? row3FocusIdx === idx : idx === 2
                        return (
                          <div
                            key={it.name}
                            className={`demo-acc-cell ${isMain ? 'main' : 'side'}`}
                            style={isMain ? { borderColor: currentAct.accent } : undefined}
                          >
                            <div className="demo-acc-hdr">
                              <b>{it.name}</b>
                              <span>{isMain ? '三列宽栏 992px' : '快讯卡'}</span>
                            </div>
                            <div className="demo-acc-ticker">{it.ticker}</div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {currentAct.stageKind === 'dual-ai' && (
                  <div className="demo-split-ai">
                    <div className="demo-tile ai-a in">
                      <div className="demo-tile-hdr">
                        <span className="led ok" />
                        <span>豆包 · 深度创作与润色</span>
                        <span className="demo-mag-tag">⚡ 已无痕粘贴</span>
                      </div>
                      <div className="demo-tile-lines">
                        <div className="demo-line w80 accent" />
                        <div className="demo-line w90" />
                        <div className="demo-line w60" />
                      </div>
                    </div>
                    <div className="demo-tile ai-b in">
                      <div className="demo-tile-hdr">
                        <span className="led ok" />
                        <span>Gemini · M8 苛刻审稿官</span>
                        <span className="demo-mag-tag">🔬 P0/P1 挑刺中</span>
                      </div>
                      <div className="demo-tile-lines">
                        <div className="demo-line w90 accent" />
                        <div className="demo-line w70" />
                        <div className="demo-line w80" />
                      </div>
                    </div>
                  </div>
                )}

                {currentAct.stageKind === 'multi-vault-repo' && (
                  <div className="demo-world-showcase" style={{ borderColor: '#a78bfa88' }}>
                    <div className="demo-world-hero">🐙 {reposCount} 大主力 GitHub 仓 × 📚 {vaultsCount} 大 Obsidian 知识库</div>
                    <div className="demo-pill-cloud">
                      {(projects.length > 0
                        ? projects.map((p) => p.name)
                        : ['主力工程仓 #1', '知识图谱主仓 #2', '开源发布仓 #3', '核心资产仓 #4', '创作专栏仓 #5']
                      ).map((name) => (
                        <span key={name} className="demo-cloud-tag">
                          📁 {name}
                        </span>
                      ))}
                      <span className="demo-cloud-tag emerald">📌 窗口独立绑仓防串味</span>
                      <span className="demo-cloud-tag gold">🛡 ZERO_LEAKS 零泄露门禁</span>
                    </div>
                  </div>
                )}

                {currentAct.stageKind === 'world-cosmos' && (
                  <div className="demo-world-showcase cosmos">
                    <div className="demo-world-hero">🌌 12 尺度可观测宇宙 · 卡冈图雅黑洞虫洞穿越</div>
                    <div className="demo-world-sub">
                      408km 极光空间站 ⇄ 地月系 ⇄ 太阳系 ⇄ 3500 颗 Gaia 恒星 ⇄ 黑洞事件视界(B键穿越) ⇄ 930 亿光年暗物质纤维网
                    </div>
                    <div className="demo-pill-cloud">
                      <span className="demo-cloud-tag">🛸 WASD 驾驶曲速星舰 SF-01</span>
                      <span className="demo-cloud-tag">🔫 Space 脉冲激光采奇点</span>
                      <span className="demo-cloud-tag gold">🕳️ B 键三阶段五维虫洞跃迁</span>
                    </div>
                  </div>
                )}

                {currentAct.stageKind === 'world-mech' && (
                  <div className="demo-world-showcase mech">
                    <div className="demo-world-hero" style={{ color: '#00f5a0' }}>
                      🤖 机甲纪元 · 机械乐园（戴森齿轮星环 + 6 座 2D IK 智能机械臂）
                    </div>
                    <div className="demo-world-sub">
                      操控「零号机甲母核 MECH-01」采集算力晶核为三层钛金齿轮环充能，点选 6 座逆运动学机械臂直通真实软件或触发全场超频齐射！
                    </div>
                    <div className="demo-pill-cloud">
                      <span className="demo-cloud-tag emerald">🦿 6 座 2D IK 伺服焊接臂</span>
                      <span className="demo-cloud-tag emerald">🔫 Space 量子校准双轨炮</span>
                      <span className="demo-cloud-tag gold">⚡ O 键全场机械臂超频齐射</span>
                    </div>
                  </div>
                )}

                {currentAct.stageKind === 'world-mars' && (
                  <div className="demo-world-showcase mars">
                    <div className="demo-world-hero" style={{ color: '#fb923c' }}>
                      🚀 马斯克火星殖民 · 星舰基地（地火霍曼轨道 ⇄ 阿卡迪亚地表双层沙盘）
                    </div>
                    <div className="demo-world-sub">
                      轨道层调度百舰 Starship 编队与火星 Starlink 星链网；地表层按 Space 实操猛禽反推降落与 Mechazilla 筷子塔夹取回收，WASD 开 Cybertruck 采水冰扩建 6 大设施！
                    </div>
                    <div className="demo-pill-cloud">
                      <span className="demo-cloud-tag gold">🥢 Mechazilla 筷子塔夹取回收</span>
                      <span className="demo-cloud-tag">🛻 WASD 驾驶 Cybertruck 采冰</span>
                      <span className="demo-cloud-tag emerald">🌱 百万人口地球化实时推进</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 右侧：五层零截断关系图谱实时生长 SVG */}
          <div className="demo-graph-panel">
            <div className="demo-graph-title">
              <span>✦ 星桥 v4.9 全链路拓扑生长</span>
              <span className="mono">
                {GRAPH_NODES.filter((n) => elapsedMs >= n.appearAt).length}/{GRAPH_NODES.length} 核心簇
              </span>
            </div>
            <svg viewBox="0 0 330 326" className="demo-graph-svg">
              {GRAPH_EDGES.map((e, i) => {
                if (elapsedMs < e.appearAt) return null
                const a = nodeMap.get(e.from)
                const b = nodeMap.get(e.to)
                if (!a || !b) return null
                const p = Math.min(1, (elapsedMs - e.appearAt) / 480)
                return (
                  <line
                    key={i}
                    x1={a.x}
                    y1={a.y}
                    x2={a.x + (b.x - a.x) * p}
                    y2={a.y + (b.y - a.y) * p}
                    stroke={e.color}
                    strokeWidth={1.8}
                    strokeOpacity={0.82}
                  />
                )
              })}
              {GRAPH_NODES.map((n) => {
                if (elapsedMs < n.appearAt) return null
                const age = Math.min(1, (elapsedMs - n.appearAt) / 420)
                const scale = 0.25 + 0.75 * (1 - Math.pow(1 - age, 3))
                return (
                  <g key={n.id} transform={`translate(${n.x}, ${n.y}) scale(${scale})`}>
                    <circle r={n.r} fill="#081326" stroke={n.color} strokeWidth={2} />
                    <circle r={n.r * 0.42} fill={n.color} />
                    <text
                      y={n.r + 12}
                      textAnchor="middle"
                      fill="#e2f1ff"
                      fontSize="9.2"
                      fontWeight={600}
                    >
                      {n.label}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
        </div>

        <div className="demo-caption-bar">
          <div className="demo-caption-title" style={{ color: currentAct.accent }}>
            {currentAct.title}
          </div>
          <div className="demo-caption-sub">{currentAct.subtitle}</div>
        </div>

        <div className="demo-controls-bar">
          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
            <button
              className="hud-btn primary"
              onClick={() => {
                playSfx('click', sound)
                if (elapsedMs >= TOTAL_MS - 50) setElapsedMs(0)
                setPlaying((p) => !p)
              }}
            >
              {playing ? '⏸ 暂停' : elapsedMs >= TOTAL_MS - 50 ? '↻ 重播' : '▶ 播放'}
            </button>
            <button className="hud-btn" onClick={() => jumpToAct(currentAct.id - 2)} title="上一幕">
              ⏮
            </button>
            <button className="hud-btn" onClick={() => jumpToAct(currentAct.id)} title="下一幕">
              ⏭
            </button>
            <button
              className="hud-btn"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
              title="切换播放倍速"
            >
              {speed}x
            </button>
          </div>

          <input
            type="range"
            className="demo-scrubber"
            min={0}
            max={TOTAL_MS}
            value={Math.round(elapsedMs)}
            onChange={(e) => setElapsedMs(Number(e.target.value))}
            aria-label="星桥 v4.9 八幕演示时间轴"
          />

          <div className="demo-act-dots">
            {ACTS.map((a, i) => (
              <button
                key={a.id}
                className={`mini-btn ${currentAct.id === a.id ? 'accent' : ''}`}
                onClick={() => jumpToAct(i)}
                title={a.title}
              >
                {a.id}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
