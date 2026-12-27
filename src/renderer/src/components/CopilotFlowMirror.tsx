import React, { useEffect, useRef, useState } from 'react'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

/**
 * 附件 8 核心：原「会议转写」彻底重构为「🔗 总控实时联动副驾大屏（CopilotFlowMirror）」
 * - 左侧固定「反重力 · 总控」实窗，右侧整块大屏实时衔接总控当前工作流（颜色 100% 随深空舰桥 / 机甲纪元 / 火星殖民三主题同步）；
 * - 子模式 1【🌊 全工作流实时流动镜】（写小说 / 改代码 / 整理知识库）：同屏实时呈现 ① 总控指令脉搏、② Obsidian 刚刚落盘/修改的章节大视图预览、③ 飞书知识库联动文档舱、④ GitHub 仓库最新现状与一键中文确认同步；
 * - 子模式 2【🌐 视听/外文实时中英同声翻译 & 实时总结舱】（看视频 / 读英文文档）：由本机 RTX 5070 Ti faster-whisper CUDA 分段流式拾音或剪贴板监听，实时呈现「原文 ⇄ 中文同声译文」+「动态要点总结」。
 */
export const CopilotFlowMirror: React.FC = () => {
  const mirror = useBridgeStore((s) => s.state?.copilotMirror)
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const vaults = useBridgeStore((s) => s.state?.obsidianVaults ?? [])
  const board = useBridgeStore((s) => s.state?.board ?? [])
  const localAi = useBridgeStore((s) => s.state?.localAiHealth)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const setGitModalRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const setActiveTaskEntryId = useBridgeStore((s) => s.setActiveTaskEntryId)
  const openIngestAdvisor = useBridgeStore((s) => s.openIngestAdvisor)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [tab, setTab] = useState<'workflow-mirror' | 'live-bilingual'>('workflow-mirror')
  const [liveListening, setLiveListening] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [sourceInput, setSourceInput] = useState('')
  const streamRef = useRef<MediaStream | null>(null)
  const loopTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)

  const stopLiveListening = (): void => {
    setLiveListening(false)
    if (loopTimerRef.current) {
      clearInterval(loopTimerRef.current)
      loopTimerRef.current = null
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      for (const t of streamRef.current.getTracks()) t.stop()
      streamRef.current = null
    }
  }

  useEffect(() => {
    return () => stopLiveListening()
  }, [])

  const startLiveSimultaneousListening = async (): Promise<void> => {
    if (liveListening) {
      stopLiveListening()
      flashToast('⏹ 已停止实时同声拾音对译')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      setLiveListening(true)
      flashToast('🔴 已开启 RTX 5070 Ti 实时同声拾音（每 6 秒自动分段输出中英双语对照字幕与要点总结）')

      const recordOneSlice = (): void => {
        if (!streamRef.current) return
        const chunks: Blob[] = []
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm'
        const rec = new MediaRecorder(streamRef.current, { mimeType: mime })
        recorderRef.current = rec
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data)
        }
        rec.onstop = async () => {
          const blob = new Blob(chunks, { type: mime })
          if (blob.size < 1200) return
          setTranslating(true)
          try {
            const ab = await blob.arrayBuffer()
            await window.starbridge.translateCopilotAudioChunk(new Uint8Array(ab), '.webm')
          } finally {
            setTranslating(false)
          }
        }
        rec.start()
        setTimeout(() => {
          if (rec.state === 'recording') {
            try {
              rec.stop()
            } catch {
              // ignore
            }
          }
        }, 6200)
      }

      recordOneSlice()
      loopTimerRef.current = setInterval(recordOneSlice, 6500)
    } catch {
      flashToast('⚠ 未检测到音频输入设备，你可直接粘贴外文段落或点击「📋 读取剪贴板即译」实时双语对译')
    }
  }

  const handleTranslateText = async (rawText: string): Promise<void> => {
    const clean = rawText.trim()
    if (!clean || translating) return
    setTranslating(true)
    try {
      await window.starbridge.translateCopilotText(clean)
      setSourceInput('')
    } finally {
      setTranslating(false)
    }
  }

  const handleSaveBilingualToObsidian = (): void => {
    const segs = mirror?.bilingualSegments ?? []
    if (segs.length === 0) return
    const md = [
      '## ⚡ 实时提炼核心要点总结',
      ...(mirror?.liveSummaryBulletsZh ?? []).map((b) => `- ${b}`),
      '',
      '## 🌐 中英双语同声对照实录',
      ...[...segs]
        .reverse()
        .map((s) => `### [${s.ts}]\n- **原文**：${s.sourceText}\n- **同声译文**：${s.zhTranslation}`)
    ].join('\n\n')
    openIngestAdvisor({
      title: `总控视听文档同声翻译纪要_${new Date().toISOString().slice(11, 16).replace(':', '')}`,
      url: 'local://starbridge-copilot-bilingual',
      source: '星桥总控联动同声翻译舱',
      markdownBody: md,
      summary: (mirror?.liveSummaryBulletsZh ?? []).join('；')
    })
  }

  return (
    <div className="copilot-mirror-root" data-testid="copilot-flow-mirror">
      {/* 顶部模式导航与总控实时联动状态脉冲条 */}
      <div className="copilot-mirror-topbar">
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`hud-btn ${tab === 'workflow-mirror' ? 'active' : ''}`}
            onClick={() => {
              playSfx('click', sound)
              setTab('workflow-mirror')
            }}
          >
            🌊 全工作流实时流动镜（Obsidian + 飞书 + GitHub 同屏）
          </button>
          <button
            type="button"
            className={`hud-btn ${tab === 'live-bilingual' ? 'active' : ''}`}
            onClick={() => {
              playSfx('click', sound)
              setTab('live-bilingual')
            }}
          >
            🌐 看视频 / 读文档 · 中英同声实时翻译与总结
          </button>
        </div>

        <div className="copilot-pulse-pill" title={mirror?.agentPulseZh}>
          <span className="led ok" />
          <span>{mirror?.agentPulseZh ?? '左侧反重力总控实时联动中'}</span>
        </div>
      </div>

      {tab === 'workflow-mirror' ? (
        <div className="copilot-quad-grid">
          {/* 左大屏（占 58% 宽）：Obsidian / 创作章节实时落盘大视图 + 最近文件流动胶片带 */}
          <section className="copilot-main-doc-pane">
            <div className="khub-pane-hdr">
              <div>
                <strong>📚 Obsidian & 总控实时产出大视图：{mirror?.featuredMarkdownTitle}</strong>
                <div className="beacon-state">{mirror?.featuredMarkdownSource}</div>
              </div>
              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                {mirror?.featuredObsidianUri && (
                  <button
                    type="button"
                    className="mini-btn accent"
                    onClick={() => void window.starbridge.openPathExternal(mirror.featuredObsidianUri!)}
                  >
                    📚 Obsidian 打开 ↗
                  </button>
                )}
                <button
                  type="button"
                  className="mini-btn accent"
                  title="一键复制当前章节排版全文，并打开右侧对应飞书知识库直接粘贴填入"
                  onClick={() => {
                    if (mirror?.featuredMarkdownBody) {
                      void navigator.clipboard?.writeText(mirror.featuredMarkdownBody)
                      flashToast('📋 已复制最新全文至剪贴板！可在飞书知识库页面直接 Ctrl+V 填入')
                    }
                  }}
                >
                  📋 复制转填飞书
                </button>
              </div>
            </div>

            {/* 最近实时变动的文件流动带（点击任意文件即刻切换大屏预览，无需切出当前模式！） */}
            <div className="copilot-flow-strip">
              {(mirror?.recentFileFlows ?? []).slice(0, 10).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`mini-btn ${mirror?.featuredMarkdownTitle === f.relPath.split('/').pop() ? 'accent' : ''}`}
                  title={`${f.ownerName} / ${f.relPath} (${f.wordCount}字)`}
                  onClick={() => void window.starbridge.selectCopilotMirrorFile(f.fullPath)}
                >
                  {f.scope === 'obsidian' ? '📚' : '📝'} {f.ownerName.slice(0, 6)} ·{' '}
                  {f.relPath.split('/').pop()?.slice(0, 16)}
                </button>
              ))}
            </div>

            <pre className="copilot-markdown-viewer">{mirror?.featuredMarkdownBody}</pre>
          </section>

          {/* 右侧三联动态协同列（占 42% 宽）：① 总控输入输出工单流 + ② 飞书知识库联动舱 + ③ GitHub 仓库中文同步现状 */}
          <div className="copilot-side-stack">
            {/* 右上：总控 Agent 实时任务输入/输出与待确认事项 */}
            <section className="copilot-sub-card">
              <div className="khub-pane-hdr">
                <strong>⚓ 总控 Agent 实时输入 / 输出协同流</strong>
                <span className="beacon-state">共 {board.length} 条记录</span>
              </div>
              <div className="copilot-mini-scroll">
                {board.slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    className="copilot-board-row"
                    onClick={() => setActiveTaskEntryId(b.id)}
                  >
                    <span className="ticker-badge">{b.status === 'done' ? '已结案' : '进行中'}</span>
                    <span className="copilot-board-txt">
                      <b>
                        {b.from} → {b.to}：
                      </b>
                      {b.title ?? b.text.slice(0, 48)}
                    </span>
                  </div>
                ))}
                {board.length === 0 && (
                  <div className="beacon-state">
                    在左侧总控执行写作、研发或分诊指令时，每一步输入输出与待你确认节点将在此实时滚动。
                  </div>
                )}
              </div>
            </section>

            {/* 右中：飞书知识库文档衔接与同步舱 */}
            <section className="copilot-sub-card">
              <div className="khub-pane-hdr">
                <strong>📘 飞书知识库对应文档衔接舱</strong>
                {mirror?.feishuWikiUrl && (
                  <button
                    type="button"
                    className="mini-btn accent"
                    onClick={() => {
                      if (mirror.featuredMarkdownBody) {
                        void navigator.clipboard?.writeText(mirror.featuredMarkdownBody)
                      }
                      void window.starbridge.openPathExternal(mirror.feishuWikiUrl)
                      flashToast('📘 已复制最新稿件并为你打开飞书知识库对应空间（直接粘贴即可成文）')
                    }}
                  >
                    📤 带稿打开飞书知识库 ↗
                  </button>
                )}
              </div>
              <div className="feishu-quick-desc">
                当前绑定空间：<code>{mirror?.feishuWikiUrl || '可在 ⚙ 配置填入飞书知识库地址'}</code>
                <br />
                工作流闭环：左侧总控定稿 → 左栏自动捕获 Obsidian Markdown → 点右上「带稿打开飞书知识库」一键粘贴沉淀！
              </div>
            </section>

            {/* 右下：GitHub 5 大仓库实时现状与中文一键确认同步流 */}
            <section className="copilot-sub-card" style={{ flex: 1.25 }}>
              <div className="khub-pane-hdr">
                <strong>🐙 GitHub 仓库实时现状（点中文建议一键同步）</strong>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => void window.starbridge.refreshGit()}
                >
                  ↻ 刷新状态
                </button>
              </div>
              <div className="copilot-mini-scroll">
                {repos.map((r) => {
                  const clean = r.changes === 0 && r.ahead === 0 && r.behind === 0
                  const summaryZh = clean
                    ? '🟢 本机与云端已 100% 同步'
                    : [
                        r.changes > 0 ? `本机新改 ${r.changes} 处` : '',
                        r.ahead > 0 ? `待传云端 ${r.ahead} 版` : '',
                        r.behind > 0 ? `云端新更 ${r.behind} 版` : ''
                      ]
                        .filter(Boolean)
                        .join(' · ')
                  return (
                    <div key={r.path} className="copilot-repo-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 11.5 }}>{r.name}</div>
                        <div style={{ fontSize: 10.5, color: clean ? 'var(--ok)' : 'var(--warn)' }}>
                          {summaryZh}
                          {r.lastCommit ? ` ｜ 最近：${r.lastCommit.subject.slice(0, 26)}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`mini-btn ${clean ? '' : 'accent'}`}
                        onClick={() => setGitModalRepoPath(r.path)}
                      >
                        {clean ? '查看现状' : '🧭 中文建议同步'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* 子模式 2：看视频 / 看英文文档 —— 实时中英双语同声翻译 + 动态要点总结舱 */
        <div className="copilot-bilingual-grid">
          <section className="copilot-bilingual-stream-pane">
            <div className="khub-pane-hdr">
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`hud-btn ${liveListening ? 'danger' : 'primary'}`}
                  onClick={() => void startLiveSimultaneousListening()}
                >
                  {liveListening
                    ? '⏹ 停止实时同声传译 (正在听译...)'
                    : '🔴 开启视频/语音实时同声双语翻译'}
                </button>
                <button
                  type="button"
                  className="mini-btn accent"
                  disabled={translating}
                  onClick={async () => {
                    try {
                      const clip = await navigator.clipboard.readText()
                      if (clip.trim()) {
                        await handleTranslateText(clip)
                        flashToast('🌐 已实时翻译剪贴板中的外文段落并提炼要点')
                      } else {
                        flashToast('剪贴板暂无文本')
                      }
                    } catch {
                      flashToast('请在下方输入框粘贴外文段落按回车即译')
                    }
                  }}
                >
                  📋 读取剪贴板外文即译
                </button>
                <span className="beacon-state">
                  {localAi?.whisperReady ? '🟢 5070Ti Whisper CUDA 已就绪' : '⚪ 待检语音引擎'}
                </span>
              </div>

              {(mirror?.bilingualSegments.length ?? 0) > 0 && (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => void window.starbridge.clearCopilotBilingual()}
                >
                  清空记录
                </button>
              )}
            </div>

            <div className="copilot-bilingual-input-row">
              <input
                className="hud-input"
                style={{ flex: 1 }}
                placeholder="看外文文档/论文/视频字幕时，粘贴任意英文或中文句子按回车，立即生成中英同声对照与右侧实时总结..."
                value={sourceInput}
                onChange={(e) => setSourceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && sourceInput.trim()) {
                    void handleTranslateText(sourceInput)
                  }
                }}
              />
              <button
                type="button"
                className="hud-btn primary"
                disabled={translating || !sourceInput.trim()}
                onClick={() => void handleTranslateText(sourceInput)}
              >
                {translating ? '同传中…' : '🌐 即时同传'}
              </button>
            </div>

            <div className="copilot-bilingual-feed">
              {(mirror?.bilingualSegments ?? []).length === 0 ? (
                <div className="khub-qa-empty">
                  🎧 当你在左侧或浏览器观看英文技术视频、听讲座、阅读英文文档时：
                  <br />• 点上方「🔴 开启视频/语音实时同声双语翻译」即可每 6 秒自动流式输出中英双语字幕；
                  <br />• 或复制任意外文段落点「📋 读取剪贴板外文即译」，右侧将同步汇总核心要点！
                </div>
              ) : (
                (mirror?.bilingualSegments ?? []).map((seg) => (
                  <div key={seg.id} className="bilingual-seg-card">
                    <div className="bilingual-seg-meta">
                      <span>⏱ {seg.ts}</span>
                      <span>{seg.engine}</span>
                    </div>
                    <div className="bilingual-seg-src">{seg.sourceText}</div>
                    <div className="bilingual-seg-zh">🇨🇳 {seg.zhTranslation}</div>
                  </div>
                ))
              )}
            </div>
          </section>

          <aside className="copilot-bilingual-summary-pane">
            <div className="khub-pane-hdr">
              <strong>⚡ 实时动态核心观点总结</strong>
            </div>
            <ul className="copilot-summary-list">
              {(mirror?.liveSummaryBulletsZh ?? []).map((b, idx) => (
                <li key={idx}>{b}</li>
              ))}
            </ul>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 'auto' }}>
              <button
                type="button"
                className="hud-btn primary"
                disabled={(mirror?.bilingualSegments.length ?? 0) === 0}
                onClick={async () => {
                  const summaryText = (mirror?.liveSummaryBulletsZh ?? []).join('\n- ')
                  const res = await window.starbridge.dispatchText({
                    to: 'command',
                    text: `【总控联动 · 实时视听/文档双语总结交接】以下是我刚刚观看/阅读资料的实时提炼要点，请结合当前工作区继续推进：\n- ${summaryText}`,
                    from: '总控同声翻译副驾',
                    kind: 'minutes'
                  })
                  flashToast(res.detail ?? '已将实时总结无缝送入左侧反重力总控')
                }}
              >
                ⚓ 一键将实时总结送入左侧总控
              </button>
              <button
                type="button"
                className="hud-btn"
                disabled={(mirror?.bilingualSegments.length ?? 0) === 0}
                onClick={() => void handleSaveBilingualToObsidian()}
              >
                📥 将双语实录与总结归档入 Obsidian
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
