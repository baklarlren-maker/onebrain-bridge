import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

interface DemoAct {
  id: number
  title: string
  subtitle: string
  startMs: number
  endMs: number
  modeTag: string
  activeDeck: 1 | 2 | 3 | 4
  stageMode: 'ignition' | 'dock-ai' | 'focus-stream' | 'overview-6' | 'beam-dispatch' | 'decks-finale'
  focusTool?: 'doubao' | 'obsidian' | 'githubDesktop' | 'feishuMinutes'
}

const TOTAL_MS = 18_000

const ACTS: DemoAct[] = [
  {
    id: 1,
    title: '第一幕 · 指挥官中心点火',
    subtitle: '左侧「反重力 · 总控」率先锁定主控锚点，星桥神经根节点点亮并建立本地安全环回桥接。',
    startMs: 0,
    endMs: 3000,
    modeTag: 'BOOT · IGNITION',
    activeDeck: 1,
    stageMode: 'ignition'
  },
  {
    id: 2,
    title: '第二幕 · AI 舰队沿弧线磁吸落位',
    subtitle: '豆包与 Gemini 原生窗口从桌面轨道平滑飞入星桥格位，触发青色双环磁吸锁定与星图连线生长。',
    startMs: 3000,
    endMs: 6000,
    modeTag: 'MAGNETIC DOCKING',
    activeDeck: 1,
    stageMode: 'dock-ai'
  },
  {
    id: 3,
    title: '第三幕 · 宽窗可读焦点流（0ms 顶替翻阅）',
    subtitle: '借鉴 Niri / Komorebi 宽窗范式：豆包 → Obsidian → GitHub Desktop → 会议转写全部独享 1004×778 满血大窗，彻底告别邮票窗。',
    startMs: 6000,
    endMs: 9500,
    modeTag: 'FOCUS STREAM · 1004×778',
    activeDeck: 1,
    stageMode: 'focus-stream',
    focusTool: 'obsidian'
  },
  {
    id: 4,
    title: '第四幕 · 1 键切 6 窗总览 & DWM 实时视口',
    subtitle: '需要多源对照时 1 键展开「双 AI 并排 + 底部三合一工具舱」，超宽窗走 60fps DWM 缩放视口，点击隔离弹起、拖回自动吸归。',
    startMs: 9500,
    endMs: 12500,
    modeTag: '6-PANE · DWM PORTAL',
    activeDeck: 1,
    stageMode: 'overview-6'
  },
  {
    id: 5,
    title: '第五幕 · METR 珊瑚红共享编队 & 光束派单',
    subtitle: '4 大共享编队节点生长绽放，STE 提词器发射能量光束从总控精准派单至豆包与 Gemini，全链路在任务板留痕。',
    startMs: 12500,
    endMs: 15500,
    modeTag: 'METR ENSEMBLE BEAM',
    activeDeck: 1,
    stageMode: 'beam-dispatch'
  },
  {
    id: 6,
    title: '第六幕 · 四块甲板巡游 & 一键归位收官',
    subtitle: '无缝巡游「AI 指挥 → 知识与代码 → 情报雷达 → 会议转写」四块甲板；按 Ctrl+Alt+Home 或点「归位星桥」即刻接管本机全部工具。',
    startMs: 15500,
    endMs: 18000,
    modeTag: 'DECKS 1→4 · READY',
    activeDeck: 3,
    stageMode: 'decks-finale'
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
  { id: 'commander', label: '指挥官', x: 165, y: 28, color: '#34d399', appearAt: 200, r: 14 },
  { id: 'command', label: '反重力总控', x: 165, y: 84, color: '#38bdf8', appearAt: 900, r: 16 },
  { id: 'doubao', label: '豆包工作', x: 76, y: 148, color: '#38bdf8', appearAt: 3200, r: 13 },
  { id: 'gemini', label: 'Gemini', x: 254, y: 148, color: '#38bdf8', appearAt: 4100, r: 13 },
  { id: 'obsidian', label: 'Obsidian', x: 54, y: 222, color: '#60a5fa', appearAt: 6400, r: 12 },
  { id: 'github', label: 'GitHub', x: 165, y: 234, color: '#60a5fa', appearAt: 7600, r: 12 },
  { id: 'minutes', label: '飞书妙记', x: 276, y: 222, color: '#60a5fa', appearAt: 8600, r: 12 },
  { id: 'sh-min', label: '逐字稿提炼', x: 44, y: 296, color: '#f87171', appearAt: 12700, r: 10 },
  { id: 'sh-rad', label: '情报评级', x: 124, y: 306, color: '#f87171', appearAt: 13300, r: 10 },
  { id: 'sh-m8', label: 'M8 审稿', x: 206, y: 306, color: '#f87171', appearAt: 13900, r: 10 },
  { id: 'sh-git', label: 'Git 同步', x: 286, y: 296, color: '#f87171', appearAt: 14500, r: 10 }
]

const GRAPH_EDGES: Array<{ from: string; to: string; appearAt: number; kind: 'core' | 'ai' | 'util' | 'shared' }> = [
  { from: 'commander', to: 'command', appearAt: 700, kind: 'core' },
  { from: 'command', to: 'doubao', appearAt: 3400, kind: 'ai' },
  { from: 'command', to: 'gemini', appearAt: 4300, kind: 'ai' },
  { from: 'doubao', to: 'gemini', appearAt: 5000, kind: 'ai' },
  { from: 'command', to: 'obsidian', appearAt: 6600, kind: 'util' },
  { from: 'command', to: 'github', appearAt: 7800, kind: 'util' },
  { from: 'command', to: 'minutes', appearAt: 8800, kind: 'util' },
  { from: 'minutes', to: 'sh-min', appearAt: 12900, kind: 'shared' },
  { from: 'command', to: 'sh-rad', appearAt: 13500, kind: 'shared' },
  { from: 'gemini', to: 'sh-m8', appearAt: 14100, kind: 'shared' },
  { from: 'github', to: 'sh-git', appearAt: 14700, kind: 'shared' }
]

const FOCUS_CYCLE = [
  { id: 'doubao', label: '豆包工作', sample: '长文深度拆解 · 1004×778 满血大窗无白边' },
  { id: 'obsidian', label: 'Obsidian 知识库', sample: '双链笔记 + 关系图谱 · 40+ 行舒适翻阅（告别邮票窗）' },
  { id: 'githubDesktop', label: 'GitHub Desktop', sample: '972×666 原生 1:1 完整 Diff 审查 · 零缩略图变形' },
  { id: 'feishuMinutes', label: '飞书妙记 · 转写', sample: '实时语音逐字稿 + AI 纪要同屏跟读' }
] as const

interface Props {
  onClose: () => void
}

/**
 * Obsidian 关系图谱生长动画风格的「▶ 星桥生长演示播放器」：
 * 即使本机 0 个外部软件打开，也能完整演示：点火 → 磁吸落位 → 宽窗焦点流 → 6 窗总览 → METR 光束派单 → 四甲板巡游。
 * 纯 SVG + CSS 变换，暂停或关闭后 0 帧 0 GPU 占用，护航 Intel Arc 2G 核显。
 */
export const BridgeDemoPlayer: React.FC<Props> = ({ onClose }) => {
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const flashToast = useBridgeStore((s) => s.flashToast)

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

  // 第三幕内 4 工具顺次轮播（每个工具停约 0.85s）
  const focusCycleIdx = useMemo(() => {
    if (currentAct.stageMode !== 'focus-stream') return 0
    return Math.min(FOCUS_CYCLE.length - 1, Math.floor(actProgress * FOCUS_CYCLE.length))
  }, [currentAct.stageMode, actProgress])

  // 第六幕内 4 甲板依次掠过
  const finaleDeck = useMemo(() => {
    if (currentAct.stageMode !== 'decks-finale') return currentAct.activeDeck
    return (Math.min(3, Math.floor(actProgress * 4)) + 1) as 1 | 2 | 3 | 4
  }, [currentAct, actProgress])

  const nodeMap = useMemo(() => new Map(GRAPH_NODES.map((n) => [n.id, n])), [])

  const jumpToAct = (idx: number): void => {
    const clamped = Math.max(0, Math.min(ACTS.length - 1, idx))
    setElapsedMs(ACTS[clamped].startMs + 20)
    playSfx('click', sound)
  }

  return (
    <div className="modal-backdrop demo-backdrop" onClick={onClose}>
      <div className="modal-card demo-player-card" onClick={(e) => e.stopPropagation()}>
        <div className="demo-header">
          <div className="demo-title-wrap">
            <span className="demo-live-pill">▶ TIMELAPSE</span>
            <strong>星桥 · OneBrain Bridge 全链路生长演示</strong>
            <span className="demo-act-badge">{currentAct.modeTag}</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="hud-btn primary"
              onClick={async () => {
                onClose()
                const res = await window.starbridge.assembleBridge({ launchMissing: false })
                flashToast(`🧲 已退出演示并接管本机 ${res.summonedCount} 个真实工具`)
              }}
            >
              🧲 立即接管真实工具
            </button>
            <button className="hud-btn" onClick={onClose}>
              关闭 (Esc)
            </button>
          </div>
        </div>

        {/* 主双画布：左 = 模拟星桥实时形态演变，右 = Obsidian 风格节点连线生长图谱 */}
        <div className="demo-stage-grid">
          {/* 左侧：星桥模拟工作台 */}
          <div className="demo-bridge-sim">
            <div className="demo-sim-topbar">
              <span className="mono">✦ STARBRIDGE</span>
              <div className="demo-sim-decks">
                {[1, 2, 3, 4].map((d) => (
                  <span key={d} className={`demo-deck-chip ${finaleDeck === d ? 'active' : ''}`}>
                    {d === 1 ? '1 AI指挥' : d === 2 ? '2 知识代码' : d === 3 ? '3 情报雷达' : '4 会议转写'}
                  </span>
                ))}
              </div>
              <span className="demo-sim-assemble">🧲 归位星桥</span>
            </div>

            <div className="demo-sim-body">
              {/* 左侧恒定反重力总控 */}
              <div className={`demo-tile cmd ${elapsedMs >= 450 ? 'in' : ''}`}>
                <div className="demo-tile-hdr">
                  <span className="led ok" />
                  <span>反重力 · 总控</span>
                  <span className="mono">512×826</span>
                </div>
                <div className="demo-tile-lines">
                  <div className="demo-line w80" />
                  <div className="demo-line w60 accent" />
                  <div className="demo-line w90" />
                  <div className="demo-line w50" />
                  {currentAct.stageMode === 'beam-dispatch' && (
                    <div className="demo-beam-badge">⚡ STE 光束派单中 → 豆包 / Gemini</div>
                  )}
                </div>
              </div>

              {/* 右侧主舞台：随幕次实时变形 */}
              <div className="demo-sim-stage">
                {currentAct.stageMode === 'ignition' && (
                  <div className="demo-ignition-radar">
                    <div className="demo-radar-ring" />
                    <div className="demo-radar-core">✦ 正在扫描桌面与星图节点...</div>
                  </div>
                )}

                {(currentAct.stageMode === 'dock-ai' || currentAct.stageMode === 'beam-dispatch') && (
                  <div className="demo-split-ai">
                    <div className={`demo-tile ai-a ${elapsedMs >= 3200 ? 'in' : ''}`}>
                      <div className="demo-tile-hdr">
                        <span className="led ok" />
                        <span>豆包工作</span>
                        <span className="demo-mag-tag">🧲 已磁吸</span>
                      </div>
                      <div className="demo-tile-lines">
                        <div className="demo-line w70 accent" />
                        <div className="demo-line w90" />
                        <div className="demo-line w60" />
                      </div>
                    </div>
                    <div className={`demo-tile ai-b ${elapsedMs >= 4100 ? 'in' : ''}`}>
                      <div className="demo-tile-hdr">
                        <span className="led ok" />
                        <span>Gemini</span>
                        <span className="demo-mag-tag">🧲 已磁吸</span>
                      </div>
                      <div className="demo-tile-lines">
                        <div className="demo-line w80 accent" />
                        <div className="demo-line w50" />
                        <div className="demo-line w90" />
                      </div>
                    </div>
                    {currentAct.stageMode === 'beam-dispatch' && (
                      <div className="demo-shared-bar">
                        <span>● 逐字稿提炼</span>
                        <span>● 情报评级</span>
                        <span>● M8 审稿</span>
                        <span>● Git 同步</span>
                      </div>
                    )}
                  </div>
                )}

                {currentAct.stageMode === 'focus-stream' && (
                  <div className="demo-focus-layout">
                    <div className="demo-tile focus-main in">
                      <div className="demo-tile-hdr">
                        <span className="led ok" />
                        <span>{FOCUS_CYCLE[focusCycleIdx].label}</span>
                        <span className="mono">1004×778 · 1:1 原生满血</span>
                      </div>
                      <div className="demo-focus-hero">
                        <div className="demo-focus-name">{FOCUS_CYCLE[focusCycleIdx].label}</div>
                        <div className="demo-focus-desc">{FOCUS_CYCLE[focusCycleIdx].sample}</div>
                        <div className="demo-tile-lines" style={{ width: '80%' }}>
                          <div className="demo-line w90" />
                          <div className="demo-line w70 accent" />
                          <div className="demo-line w80" />
                          <div className="demo-line w60" />
                        </div>
                      </div>
                    </div>
                    <div className="demo-focus-strip">
                      {FOCUS_CYCLE.map((ft, idx) => (
                        <span key={ft.id} className={`demo-strip-pill ${idx === focusCycleIdx ? 'active' : ''}`}>
                          ● {ft.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {currentAct.stageMode === 'overview-6' && (
                  <div className="demo-overview-layout">
                    <div className="demo-ov-top">
                      <div className="demo-tile in">
                        <div className="demo-tile-hdr">
                          <span className="led ok" />
                          <span>豆包 613×520</span>
                        </div>
                      </div>
                      <div className="demo-tile in">
                        <div className="demo-tile-hdr">
                          <span className="led ok" />
                          <span>Gemini 387×520</span>
                        </div>
                      </div>
                    </div>
                    <div className="demo-ov-bot">
                      <div className="demo-tile in">
                        <div className="demo-tile-hdr">
                          <span className="led ok" />
                          <span>Obsidian</span>
                        </div>
                      </div>
                      <div className="demo-tile in portal-glow">
                        <div className="demo-tile-hdr">
                          <span className="led ok" />
                          <span>GitHub · LIVE</span>
                        </div>
                        <div className="demo-pop-badge">🎯 点击隔离弹起 · 拖回吸归</div>
                      </div>
                      <div className="demo-tile in portal-glow">
                        <div className="demo-tile-hdr">
                          <span className="led ok" />
                          <span>会议转写 · LIVE</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {currentAct.stageMode === 'decks-finale' && (
                  <div className="demo-finale-card">
                    <div className="demo-finale-deck">
                      甲板 {finaleDeck} ·{' '}
                      {finaleDeck === 1
                        ? 'AI 指挥主舱'
                        : finaleDeck === 2
                          ? '知识库 × Obsidian × GitHub'
                          : finaleDeck === 3
                            ? '六路前沿科技情报雷达'
                            : '飞书妙记实时语音转写'}
                    </div>
                    <div className="demo-finale-sub">
                      可自由拖动避让悬浮胶囊 · 零冲突 Ctrl+Alt+End 缩回 · Ctrl+Alt+Home 一键归位
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 右侧：Obsidian 关系图谱风格生长动画 SVG */}
          <div className="demo-graph-panel">
            <div className="demo-graph-title">
              <span>✦ 星桥关系图谱生长（Timelapse）</span>
              <span className="mono">
                {GRAPH_NODES.filter((n) => elapsedMs >= n.appearAt).length}/{GRAPH_NODES.length} 节点
              </span>
            </div>
            <svg
              viewBox="0 0 330 336"
              className="demo-graph-svg"
              data-node-count={GRAPH_NODES.filter((n) => elapsedMs >= n.appearAt).length}
            >
              {GRAPH_EDGES.map((e, i) => {
                if (elapsedMs < e.appearAt) return null
                const a = nodeMap.get(e.from)
                const b = nodeMap.get(e.to)
                if (!a || !b) return null
                const p = Math.min(1, (elapsedMs - e.appearAt) / 480)
                const x2 = a.x + (b.x - a.x) * p
                const y2 = a.y + (b.y - a.y) * p
                const stroke =
                  e.kind === 'shared'
                    ? '#f87171'
                    : e.kind === 'core'
                      ? '#34d399'
                      : e.kind === 'ai'
                        ? '#38bdf8'
                        : '#60a5fa'
                return (
                  <line
                    key={i}
                    x1={a.x}
                    y1={a.y}
                    x2={x2}
                    y2={y2}
                    stroke={stroke}
                    strokeWidth={e.kind === 'core' ? 2.2 : 1.5}
                    strokeOpacity={0.78}
                    strokeDasharray={e.kind === 'shared' ? '4 3' : undefined}
                  />
                )
              })}

              {GRAPH_NODES.map((n) => {
                if (elapsedMs < n.appearAt) return null
                const age = Math.min(1, (elapsedMs - n.appearAt) / 420)
                const scale = 0.2 + 0.8 * (1 - Math.pow(1 - age, 3))
                const pulse = elapsedMs - n.appearAt < 750
                return (
                  <g key={n.id} transform={`translate(${n.x}, ${n.y}) scale(${scale})`}>
                    {pulse && (
                      <circle r={n.r + 8 * age} fill="none" stroke={n.color} strokeOpacity={1 - age} strokeWidth={1.6} />
                    )}
                    <circle r={n.r} fill="#081326" stroke={n.color} strokeWidth={2} />
                    <circle r={n.r * 0.42} fill={n.color} />
                    <text
                      y={n.r + 12}
                      textAnchor="middle"
                      fill="#dbeafe"
                      fontSize="9.5"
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

        {/* 字幕解说条 + 6 幕交互时间轴 + 播放控制 */}
        <div className="demo-caption-bar">
          <div className="demo-caption-title">{currentAct.title}</div>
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
            aria-label="星桥生长演示时间轴"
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
