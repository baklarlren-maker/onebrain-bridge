import React, { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import {
  COMPANION_LABELS,
  type CompanionStyle,
  type RadarSettings
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'

interface Props {
  onClose: () => void
  onToast: (msg: string) => void
}

const TOPIC_PACKS: Array<{ label: string; keywords: string[] }> = [
  { label: '🤖 AI 智能体与大模型', keywords: ['agent', 'multi-agent', 'llm', 'mcp', 'reasoning', 'claude', 'gemini', '智能体'] },
  { label: '🌌 量子/脑机/硬科幻', keywords: ['quantum', 'brain', 'bci', 'world model', 'physics', '量子', '脑机', '多维'] },
  { label: '🎨 视觉/室内/设计工具', keywords: ['design', '3d', 'cad', 'render', 'ui', 'blender', 'video', '卫浴', '设计'] },
  { label: '⚡ 开源效率/知识工程', keywords: ['electron', 'obsidian', 'local-first', 'workflow', 'coding', 'memory', '知识库'] }
]

/**
 * 舰桥配置中心（情报雷达关键词/源开关 · X 列表 · 双风格光标伴飞 · 子项目排序与接入 · 零冲突热键一览）
 */
export const SettingsModal: React.FC<Props> = ({ onClose, onToast }) => {
  const state = useBridgeStore((s) => s.state)
  const [radar, setRadar] = useState<RadarSettings>(
    () =>
      state?.radarSettings ?? {
        keywords: [],
        escalateThreshold: 55,
        maxEscalated: 6,
        sources: { hackerNews: true, huggingFaceDailyPapers: true, arxiv: true, localInsights: true }
      }
  )
  const [kwInput, setKwInput] = useState('')
  const [xUrl, setXUrl] = useState(() => state?.webUrls.xList || '')
  const [saving, setSaving] = useState(false)
  const cardRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (state?.effectiveFxTier !== 'low' && cardRef.current) {
      gsap.fromTo(
        cardRef.current,
        { y: 16, scale: 0.97, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: 0.18, ease: 'power3.out' }
      )
    }
  }, [state?.effectiveFxTier])

  if (!state) return null

  const addKeyword = (raw: string): void => {
    const clean = raw.trim()
    if (!clean || radar.keywords.includes(clean)) return
    setRadar((cur) => ({ ...cur, keywords: [...cur.keywords, clean] }))
  }

  const removeKeyword = (kw: string): void => {
    setRadar((cur) => ({ ...cur, keywords: cur.keywords.filter((x) => x !== kw) }))
  }

  const applyPack = (kws: string[]): void => {
    setRadar((cur) => ({ ...cur, keywords: [...new Set([...cur.keywords, ...kws])] }))
  }

  const handleSaveRadar = async (): Promise<void> => {
    setSaving(true)
    try {
      await window.starbridge.saveRadarSettings(radar)
      if (xUrl.trim() !== (state.webUrls.xList || '').trim()) {
        await window.starbridge.setXListUrl(xUrl.trim())
      }
      onToast('雷达与 X 列表配置已保存，正在实时重算置顶情报')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={cardRef} className="modal-card settings-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong style={{ color: 'var(--accent)', fontSize: 14 }}>
            ⚙ 星桥配置中心（伴飞风格 · 情报雷达 · X 列表 · 子项目 · 文件夹）
          </strong>
          <button className="hud-btn" onClick={onClose}>
            关闭 (Esc)
          </button>
        </div>

        <div className="settings-scroll">
          {/* 1. 双风格伴飞指针与星际交互 */}
          <section className="settings-section">
            <div className="settings-title">1. 光标伴飞风格（保留 0ms 原生指针，双风格自由切换）</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['auto', 'astronaut', 'mech-bot', 'off'] as CompanionStyle[]).map((style) => (
                <button
                  key={style}
                  className={`hud-btn ${state.companionStyle === style ? 'active' : ''}`}
                  onClick={() => void window.starbridge.setCompanionStyle(style)}
                >
                  {COMPANION_LABELS[style]}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--muted)', lineHeight: 1.45 }}>
              · <b>🧑‍🚀 宇航员（太空步）</b>：关节分体 EVA 舱外航天服 + 金色反光面罩 + 随鼠标移动步态驱动的低重力太空步，搭配深空星轨环状行星背景。<br />
              · <b>🤖 战术机器人</b>：悬浮侦察机体 + 随光标转向的光学追踪眼 + 双离子推进器，适配全息蓝图与火星基地。<br />
              · <b>自动模式</b>：深空舰桥启用太空步宇航员，蓝图/火星自动切为战术机器人。
            </div>
          </section>

          {/* 2. 前沿科技雷达关键词与降噪阈值 */}
          <section className="settings-section">
            <div className="settings-title">2. 前沿科技雷达关键词（METR 价值分级呈报）</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
              {TOPIC_PACKS.map((p) => (
                <button
                  key={p.label}
                  className="mini-btn accent"
                  onClick={() => applyPack(p.keywords)}
                  title={`一键加入：${p.keywords.join(' / ')}`}
                >
                  + {p.label}
                </button>
              ))}
            </div>
            <div className="kw-chip-list">
              {radar.keywords.map((kw) => (
                <span key={kw} className="kw-chip">
                  {kw}
                  <button onClick={() => removeKeyword(kw)} title="移除">
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <input
                className="hud-input"
                placeholder="输入新的前沿科技关键词，回车添加（如 embodied / robotics / 空间计算）..."
                value={kwInput}
                onChange={(e) => setKwInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && kwInput.trim()) {
                    addKeyword(kwInput)
                    setKwInput('')
                  }
                }}
              />
              <button
                className="hud-btn"
                onClick={() => {
                  if (kwInput.trim()) {
                    addKeyword(kwInput)
                    setKwInput('')
                  }
                }}
              >
                添加
              </button>
            </div>

            <div className="settings-row-grid">
              <label>
                呈报置顶阈值（{radar.escalateThreshold} 分）
                <input
                  type="range"
                  min={25}
                  max={90}
                  value={radar.escalateThreshold}
                  onChange={(e) => setRadar({ ...radar, escalateThreshold: Number(e.target.value) })}
                />
              </label>
              <label>
                每路最多置顶（{radar.maxEscalated} 条）
                <input
                  type="range"
                  min={2}
                  max={15}
                  value={radar.maxEscalated}
                  onChange={(e) => setRadar({ ...radar, maxEscalated: Number(e.target.value) })}
                />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11, color: 'var(--text)' }}>
              {(
                [
                  ['hackerNews', 'Hacker News'],
                  ['huggingFaceDailyPapers', 'Hugging Face 每日论文'],
                  ['arxiv', 'arXiv (cs.AI/CL)'],
                  ['localInsights', '本地 04-Insight 灵感卡']
                ] as const
              ).map(([k, label]) => (
                <label key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={radar.sources[k]}
                    onChange={(e) =>
                      setRadar({ ...radar, sources: { ...radar.sources, [k]: e.target.checked } })
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </section>

          {/* 3. X 关注列表 */}
          <section className="settings-section">
            <div className="settings-title">3. X 关注列表（独立持久会话 + 悬停暂停滚屏）</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="hud-input"
                placeholder="https://x.com/i/lists/你的列表ID"
                value={xUrl}
                onChange={(e) => setXUrl(e.target.value)}
              />
              <button
                className="hud-btn"
                onClick={() => void window.starbridge.openPathExternal('https://x.com/i/lists')}
              >
                去 X 新建列表 ↗
              </button>
            </div>
          </section>

          {/* 4. 子项目顺序与接入 */}
          <section className="settings-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="settings-title" style={{ marginBottom: 0 }}>
                4. 右侧「项目进度」栏顺序与新子项目接入
              </div>
              <button
                className="hud-btn primary"
                onClick={async () => {
                  const res = await window.starbridge.addRepoDialog()
                  if (res.added) onToast(`已接入新子项目：${res.name}`)
                }}
              >
                + 接入新子项目文件夹
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
              {state.projects.map((p, idx) => (
                <div key={p.repoPath} className="boot-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>
                      #{idx + 1} {p.name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--muted)' }}>{p.repoPath}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="mini-btn"
                      disabled={idx === 0}
                      onClick={() => void window.starbridge.moveRepo(idx, 'up')}
                    >
                      ↑
                    </button>
                    <button
                      className="mini-btn"
                      disabled={idx === state.projects.length - 1}
                      onClick={() => void window.starbridge.moveRepo(idx, 'down')}
                    >
                      ↓
                    </button>
                    {state.projects.length > 1 && (
                      <button
                        className="mini-btn"
                        onClick={() => void window.starbridge.removeRepo(p.repoPath)}
                      >
                        移除
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. 文件夹命名与托盘说明 */}
          <section className="settings-section">
            <div className="settings-title">5. 工作台目录与系统托盘状态</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 11, color: state.folderRenamed ? 'var(--ok)' : 'var(--warn)' }}>
                {state.folderRenamed
                  ? `✓ 已完成最终命名：${state.projectRoot}`
                  : `当前目录：${state.projectRoot}（关闭反重力占用后，双击 scripts\\改名为星桥文件夹.bat 即可更名）`}
              </div>
              {!state.folderRenamed && (
                <button
                  className="mini-btn accent"
                  onClick={() => void window.starbridge.openPathExternal(`${state.projectRoot}\\scripts`)}
                >
                  打开脚本目录
                </button>
              )}
            </div>
          </section>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button className="hud-btn" onClick={onClose}>
            取消
          </button>
          <button className="hud-btn primary" disabled={saving} onClick={() => void handleSaveRadar()}>
            {saving ? '保存中...' : '保存并立即重算雷达'}
          </button>
        </div>
      </div>
    </div>
  )
}
