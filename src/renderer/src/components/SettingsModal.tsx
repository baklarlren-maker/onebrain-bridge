import React, { useState } from 'react'
import type { RadarSettings, ShellState } from '@shared/types'

interface Props {
  state: ShellState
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
 * 舰桥配置中心（前端可视化管理：前沿雷达关键词/源开关、X 列表、子项目排序/接入、文件夹改名状态）
 */
export const SettingsModal: React.FC<Props> = ({ state, onClose, onToast }) => {
  const [radar, setRadar] = useState<RadarSettings>(state.radarSettings)
  const [kwInput, setKwInput] = useState('')
  const [xUrl, setXUrl] = useState(state.webUrls.xList || '')
  const [saving, setSaving] = useState(false)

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
      <div className="modal-card settings-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong style={{ color: 'var(--accent)', fontSize: 14 }}>⚙ 星桥配置中心（情报雷达 · X 列表 · 子项目 · 文件夹）</strong>
          <button className="hud-btn" onClick={onClose}>
            关闭 (Esc)
          </button>
        </div>

        <div className="settings-scroll">
          {/* 1. 前沿科技雷达关键词与降噪阈值 */}
          <section className="settings-section">
            <div className="settings-title">1. 前沿科技雷达关键词（METR 价值分级呈报）</div>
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

          {/* 2. X 关注列表 */}
          <section className="settings-section">
            <div className="settings-title">2. X 关注列表（独立持久会话 + 悬停暂停滚屏）</div>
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

          {/* 3. 子项目顺序与接入 */}
          <section className="settings-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="settings-title" style={{ marginBottom: 0 }}>
                3. 右侧「项目进度」栏顺序与新子项目接入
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

          {/* 4. 文件夹命名与快捷收尾 */}
          <section className="settings-section">
            <div className="settings-title">4. 工作台文件夹最终命名状态</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 11, color: state.folderRenamed ? 'var(--ok)' : 'var(--warn)' }}>
                {state.folderRenamed
                  ? `✓ 已完成最终命名：${state.projectRoot}`
                  : `当前目录：${state.projectRoot}（退出反重力对该目录占用后，双击 scripts\\改名为星桥文件夹.bat 即可一键更名）`}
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
