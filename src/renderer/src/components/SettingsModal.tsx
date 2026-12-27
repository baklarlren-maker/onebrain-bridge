import React, { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import {
  COMPANION_LABELS,
  type CompanionStyle,
  type NativeSlotId,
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
 * 舰桥配置中心（v4.8：双风格光标伴飞 · 情报雷达 · 全套内嵌网页与妙记 URL · 7 大软件与独立代理路径健康度体检 · 多子项目排序接入）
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
  const [feishuWikiUrl, setFeishuWikiUrl] = useState(() => state?.webUrls.feishuWiki || '')
  const [minutesUrl, setMinutesUrl] = useState(() => state?.webUrls.minutesUrl || '')
  const [githubHomeUrl, setGithubHomeUrl] = useState(() => state?.webUrls.githubHome || '')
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

  const handleSaveAll = async (): Promise<void> => {
    setSaving(true)
    try {
      await window.starbridge.saveWebUrls({
        feishuWiki: feishuWikiUrl.trim(),
        githubHome: githubHomeUrl.trim(),
        xList: xUrl.trim(),
        minutesUrl: minutesUrl.trim()
      })
      await window.starbridge.saveRadarSettings(radar)
      onToast('✓ 全套网页 URL 与情报雷达配置已写入本机配置并即时生效')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const appsHealth = state.appsHealth ?? []

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={cardRef} className="modal-card settings-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong style={{ color: 'var(--accent)', fontSize: 14 }}>
            ⚙ 星桥配置中心（全套 URL · 软件路径体检 · 情报雷达 · 多仓库与多 Obsidian 库）
          </strong>
          <button className="hud-btn" onClick={onClose}>
            关闭 (Esc)
          </button>
        </div>

        <div className="settings-scroll">
          {/* 1. 本机 7 大协同工具 & 独立代理路径健康度体检 */}
          <section className="settings-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="settings-title" style={{ marginBottom: 0 }}>
                1. 本机协同软件 & 独立代理健康度体检（共 {appsHealth.length} 项 · 已识别 {state.obsidianVaults.length} 个 Obsidian 库）
              </div>
              <button
                className="mini-btn accent"
                onClick={async () => {
                  const res = await window.starbridge.probeVpn('probe')
                  onToast(res.detail)
                }}
              >
                ⚡ 实测代理延迟
              </button>
            </div>
            <div className="health-grid">
              {appsHealth.map((app) => (
                <div key={app.id} className="health-card">
                  <div className="health-meta">
                    <div className="health-name">
                      <span className={`led ${app.running ? 'ok' : app.exists ? 'info' : 'warn'}`} />
                      <span>{app.label}</span>
                      <span className="beacon-state">{app.detail}</span>
                    </div>
                    <div className="health-exe" title={app.exe || '未配置路径'}>
                      {app.exe || '自动系统代理模式'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="mini-btn"
                      title="可视化选择本机 .exe 路径并自动写入本机私密配置"
                      onClick={async () => {
                        const res = await window.starbridge.pickAppExeDialog(app.id)
                        onToast(res.detail)
                      }}
                    >
                      📂 选路径
                    </button>
                    {app.slot === 'vpn' ? (
                      <button
                        className="mini-btn accent"
                        title="唤起或置前代理客户端窗口"
                        onClick={async () => {
                          const res = await window.starbridge.probeVpn('wake')
                          onToast(res.detail)
                        }}
                      >
                        唤起
                      </button>
                    ) : app.slot ? (
                      <button
                        className="mini-btn"
                        onClick={() => {
                          if (app.running) {
                            const targetSlot = app.slot as NativeSlotId
                            onClose()
                            setTimeout(() => {
                              void window.starbridge.focusSlot(targetSlot)
                            }, 40)
                          } else {
                            void window.starbridge.launchSlot(app.slot as NativeSlotId)
                            onToast(`正在拉起 ${app.label}...`)
                          }
                        }}
                      >
                        {app.running ? '聚焦' : '启动'}
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 1B. 本机 RTX 5070 Ti 离线 AI 工具链健康度体检 */}
          <section className="settings-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="settings-title" style={{ marginBottom: 0 }}>
                1B. 本机 RTX 5070 Ti 离线 AI 加速工具链状态（faster-whisper · Docling · Ollama）
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={async () => {
                    const res = await window.starbridge.probeLocalAi()
                    onToast(
                      `✓ 体检完成：Whisper=${res.whisperReady ? '就绪' : '未装'} · Docling=${res.doclingReady ? '就绪' : '未装'} · Ollama=${res.ollamaOnline ? `在线(${res.ollamaModels.length}模型)` : '待启'}`
                    )
                  }}
                >
                  🔄 重新检测
                </button>
                <button
                  type="button"
                  className="mini-btn accent"
                  onClick={async () => {
                    const res = await window.starbridge.startLocalOllama()
                    onToast(res.detail)
                  }}
                >
                  🚀 启动本地 Ollama
                </button>
              </div>
            </div>
            <div className="health-grid" style={{ marginTop: 6 }}>
              <div className="health-card">
                <div className="health-meta">
                  <div className="health-name">
                    <span className={`led ${state.localAiHealth?.whisperReady ? 'ok' : 'warn'}`} />
                    <span>faster-whisper CUDA 无限语音转写</span>
                    <span className="beacon-state">
                      {state.localAiHealth?.whisperReady ? 'CUDA FP16 就绪' : '未探测到'}
                    </span>
                  </div>
                  <div className="health-exe">{state.localAiHealth?.whisperPath || 'whisper-ctranslate2.exe'}</div>
                </div>
              </div>
              <div className="health-card">
                <div className="health-meta">
                  <div className="health-name">
                    <span className={`led ${state.localAiHealth?.doclingReady ? 'ok' : 'warn'}`} />
                    <span>Docling 2.159 CUDA 论文/PDF 解析</span>
                    <span className="beacon-state">
                      {state.localAiHealth?.doclingReady ? 'CUDA 加速就绪' : '未探测到'}
                    </span>
                  </div>
                  <div className="health-exe">{state.localAiHealth?.doclingPath || 'docling.exe'}</div>
                </div>
              </div>
              <div className="health-card">
                <div className="health-meta">
                  <div className="health-name">
                    <span className={`led ${state.localAiHealth?.ffmpegReady ? 'ok' : 'warn'}`} />
                    <span>FFmpeg 16kHz 音频归一化引擎</span>
                    <span className="beacon-state">
                      {state.localAiHealth?.ffmpegReady ? '已安装就绪' : '未探测到'}
                    </span>
                  </div>
                  <div className="health-exe">{state.localAiHealth?.ffmpegPath || 'ffmpeg.exe'}</div>
                </div>
              </div>
              <div className="health-card">
                <div className="health-meta">
                  <div className="health-name">
                    <span
                      className={`led ${
                        state.localAiHealth?.ollamaOnline
                          ? 'ok'
                          : state.localAiHealth?.ollamaInstalled
                            ? 'info'
                            : 'warn'
                      }`}
                    />
                    <span>Ollama 本地大模型 Commit 增强</span>
                    <span className="beacon-state">
                      {state.localAiHealth?.ollamaOnline
                        ? `11434在线 (${state.localAiHealth.ollamaModels.length}模型)`
                        : state.localAiHealth?.ollamaInstalled
                          ? '已安装 (0ms离线引擎兜底中)'
                          : '0ms离线引擎兜底中'}
                    </span>
                  </div>
                  <div className="health-exe">
                    {state.localAiHealth?.ollamaModels?.length
                      ? `模型：${state.localAiHealth.ollamaModels.slice(0, 3).join(', ')}`
                      : state.localAiHealth?.ollamaPath || 'http://127.0.0.1:11434'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. 全套嵌入式网页与飞书妙记 URL 可视化编辑 */}
          <section className="settings-section">
            <div className="settings-title">
              2. 全套内嵌网页与妙记 URL 配置（独立持久登录会话 · 仅保存在本机私密配置）
            </div>
            <div className="settings-url-grid">
              <span>📘 飞书知识库</span>
              <input
                className="hud-input"
                placeholder="https://你的租户.feishu.cn/wiki"
                value={feishuWikiUrl}
                onChange={(e) => setFeishuWikiUrl(e.target.value)}
              />
              <button
                className="mini-btn"
                disabled={!feishuWikiUrl.trim()}
                onClick={() => void window.starbridge.openPathExternal(feishuWikiUrl.trim())}
              >
                外开 ↗
              </button>

              <span>🎙 飞书妙记</span>
              <input
                className="hud-input"
                placeholder="https://你的租户.feishu.cn/minutes/home"
                value={minutesUrl}
                onChange={(e) => setMinutesUrl(e.target.value)}
              />
              <button
                className="mini-btn"
                disabled={!minutesUrl.trim()}
                onClick={() => void window.starbridge.openPathExternal(minutesUrl.trim())}
              >
                外开 ↗
              </button>

              <span>🐙 GitHub 主页</span>
              <input
                className="hud-input"
                placeholder="https://github.com"
                value={githubHomeUrl}
                onChange={(e) => setGithubHomeUrl(e.target.value)}
              />
              <button
                className="mini-btn"
                disabled={!githubHomeUrl.trim()}
                onClick={() => void window.starbridge.openPathExternal(githubHomeUrl.trim())}
              >
                外开 ↗
              </button>

              <span>𝕏 关注列表</span>
              <input
                className="hud-input"
                placeholder="https://x.com/i/lists/你的列表ID"
                value={xUrl}
                onChange={(e) => setXUrl(e.target.value)}
              />
              <button
                className="mini-btn accent"
                onClick={() => void window.starbridge.openPathExternal('https://x.com/i/lists')}
              >
                新建列表 ↗
              </button>
            </div>
          </section>

          {/* 3. 光标伴飞风格 */}
          <section className="settings-section">
            <div className="settings-title">3. 光标伴飞风格（保留 0ms 原生指针，双风格自由切换）</div>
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
          </section>

          {/* 4. 前沿科技雷达关键词与降噪阈值 */}
          <section className="settings-section">
            <div className="settings-title">4. 前沿科技雷达关键词（4 路受控并发 + 离线缓存护航）</div>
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
                style={{ flex: 1, minWidth: 0 }}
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
                style={{ flexShrink: 0 }}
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

          {/* 5. 多 GitHub 子项目顺序与接入 */}
          <section className="settings-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="settings-title" style={{ marginBottom: 0 }}>
                5. 多 GitHub 仓库顺序与新子项目接入（共 {state.projects.length} 个仓 · 可在各窗口顶栏点 📌 独立绑仓）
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
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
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

          {/* 6. 工作台目录与全局快捷键体检 */}
          <section className="settings-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="settings-title" style={{ marginBottom: 0 }}>
                6. 工作台目录、全局零冲突快捷键体检与系统托盘状态
              </div>
              <button
                type="button"
                className="mini-btn accent"
                onClick={async () => {
                  const res = await window.starbridge.rebindShortcuts()
                  onToast(
                    res.conflicts.length > 0
                      ? `⚠ 已重绑 ${res.registered.length} 个热键，存在占用冲突：${res.conflicts.join(', ')}`
                      : `✓ 全部 ${res.registered.length} 个全局零冲突热键已注册成功`
                  )
                }}
              >
                ↻ 重新绑定热键
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
              {(state.shortcutAudit?.registered ?? []).map((hk) => (
                <span key={hk} className="status-clear-tag">
                  🟢 {hk}
                </span>
              ))}
              {(state.shortcutAudit?.conflicts ?? []).map((hk) => (
                <span key={hk} className="kw-chip" style={{ borderColor: 'var(--danger)', color: '#fecaca' }}>
                  ⚠ 冲突被占：{hk}
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <div style={{ fontSize: 11, color: state.folderRenamed ? 'var(--ok)' : 'var(--warn)' }}>
                {state.folderRenamed
                  ? `✓ 已完成专项目录就位：${state.projectRoot}`
                  : `当前目录：${state.projectRoot}`}
              </div>
            </div>
          </section>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button className="hud-btn" onClick={onClose}>
            取消
          </button>
          <button className="hud-btn primary" disabled={saving} onClick={() => void handleSaveAll()}>
            {saving ? '保存中...' : '保存全部配置并刷新'}
          </button>
        </div>
      </div>
    </div>
  )
}
