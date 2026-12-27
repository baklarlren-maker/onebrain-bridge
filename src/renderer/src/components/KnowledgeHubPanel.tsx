import React, { useEffect, useMemo, useState } from 'react'
import type {
  CognitiveArticle,
  GuidedIngestExecResult,
  PlainIngestDiagnosis,
  RichKnowledgeCard,
  Row3SlotId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

interface Props {
  slotId: Row3SlotId
  width: number
  height: number
  isCompactSide?: boolean
}

interface QaMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  engine?: string
}

const QUICK_QUESTIONS = [
  '它核心解决了什么痛点？适合什么场景？',
  '怎么把它的思路或能力用到我的当前项目里？',
  '它有哪些局限、上手门槛或可替代方案？'
]

/**
 * 附件 4 ~ 附件 7 核心：第三排三大认知与情报工作台
 * - xList -> 「🧠 破界认知与未知奇闻馆」（带长期学习记忆 + 7天深度破界定时任务 + 3天未知奇闻定时任务 + 3大开放思考题作答内化）
 * - trending -> 「🔥 GH 飙升榜 · 中文识字知识卡」（中文定位/能干什么/总星标/涨星数/最近更新/关键板块/真实可核实链接）
 * - radar -> 「📡 每日前沿雷达 · 汇总资讯速览卡」（每日总纪要 + 中文核心突破识字卡 + 真实可核实链接）
 * - 放大后（height >= 460）自动展开「左列表 + 中深度全文/来源 + 右原地 AI 互动问答舱 & 中文智能入库决策舱」三栏沉浸布局，零空白浪费！
 */
export const KnowledgeHubPanel: React.FC<Props> = ({
  slotId,
  width,
  height,
  isCompactSide = false
}) => {
  const cognitiveHub = useBridgeStore((s) => s.state?.cognitiveHub)
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const vaults = useBridgeStore((s) => s.state?.obsidianVaults ?? [])
  const focus = useBridgeStore((s) => s.state?.focus)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const openIngestAdvisor = useBridgeStore((s) => s.openIngestAdvisor)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [cogTab, setCogTab] = useState<'weekly-deep' | 'three-day-curiosity'>('weekly-deep')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string>('')
  const [generating, setGenerating] = useState(false)

  // 思考题作答状态
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({})
  const [submittingQ, setSubmittingQ] = useState<string | null>(null)

  // 右栏原地 AI 问答状态
  const [linkedRepo, setLinkedRepo] = useState<string>('')
  const [qaInput, setQaInput] = useState('')
  const [qaBusy, setQaBusy] = useState(false)
  const [qaHistoryMap, setQaHistoryMap] = useState<Record<string, QaMessage[]>>({})

  // 右栏中文入库智能判断状态
  const [ingestDiag, setIngestDiag] = useState<PlainIngestDiagnosis | null>(null)
  const [selectedIngestOpt, setSelectedIngestOpt] = useState<string>('save-recommended-structured')
  const [overrideVaultPath, setOverrideVaultPath] = useState<string>('')
  const [autoGitSync, setAutoGitSync] = useState<boolean>(true)
  const [ingesting, setIngesting] = useState(false)
  const [ingestReceipt, setIngestReceipt] = useState<GuidedIngestExecResult | null>(null)

  const isExpandedStage = height >= 460 && width >= 820

  const articles: CognitiveArticle[] = useMemo(() => {
    if (!cognitiveHub) return []
    return cogTab === 'weekly-deep' ? cognitiveHub.weeklyArticles : cognitiveHub.curiosityArticles
  }, [cognitiveHub, cogTab])

  const cards: RichKnowledgeCard[] = useMemo(() => {
    if (!cognitiveHub) return []
    const raw = slotId === 'trending' ? cognitiveHub.richTrendingCards : cognitiveHub.richRadarCards
    const q = query.trim().toLowerCase()
    if (!q) return raw
    return raw.filter((c) =>
      `${c.zhTitle} ${c.rawTitle} ${c.whatItDoesZh} ${c.language ?? ''} ${c.keyModulesZh.join(' ')}`
        .toLowerCase()
        .includes(q)
    )
  }, [cognitiveHub, slotId, query])

  const activeArticle: CognitiveArticle | null = useMemo(() => {
    if (slotId !== 'xList') return null
    return articles.find((a) => a.id === selectedId) ?? articles[0] ?? null
  }, [slotId, articles, selectedId])

  const activeCard: RichKnowledgeCard | null = useMemo(() => {
    if (slotId === 'xList') return null
    return cards.find((c) => c.id === selectedId) ?? cards[0] ?? null
  }, [slotId, cards, selectedId])

  // 组装当前选中项的统一标题、链接与全文 Markdown（供右侧原地 AI 问答与智能入库共用）
  const activePayload = useMemo(() => {
    if (slotId === 'xList' && activeArticle) {
      const md = [
        `> **领域**：${activeArticle.domainTag} ｜ **自适应难度**：Lv.${activeArticle.difficultyLevel}/5`,
        `> **一句话对外分享理由**：${activeArticle.shareOneLiner}`,
        '',
        '## 精炼总结概要',
        ...activeArticle.executiveSummary.map((b) => `- ${b}`),
        '',
        ...activeArticle.sections.flatMap((s) => [`## ${s.heading}`, '', s.bodyMarkdown, '']),
        ...(activeArticle.openQuestions.length > 0
          ? [
              '## 三个开放检验思考题',
              ...activeArticle.openQuestions.map(
                (q, idx) =>
                  `${idx + 1}. **${q.question}**\n   - 引导提示：${q.hint}${q.userAnswer ? `\n   - 我的思考：${q.userAnswer}` : ''}${q.aiFeedback ? `\n   - AI 点评：${q.aiFeedback}` : ''}`
              ),
              ''
            ]
          : []),
        '## 真实可核实参考来源',
        ...activeArticle.references.map((r) => `- [${r.title}](${r.url}) (${r.publisher})`)
      ].join('\n')
      return {
        key: activeArticle.id,
        title: activeArticle.title,
        url: activeArticle.references[0]?.url || 'https://en.wikipedia.org',
        source: activeArticle.kind === 'weekly-deep' ? '每周破界深度长文' : '每三天未知奇闻',
        summary: activeArticle.executiveSummary.join(' '),
        markdownBody: md
      }
    }
    if (activeCard) {
      const md = [
        `- **项目/论文原名**：${activeCard.rawTitle}`,
        `- **来源与热度**：${activeCard.sourceLabel}${activeCard.starsTotal ? ` · ★${activeCard.starsTotal.toLocaleString()}` : ''}${activeCard.starsDeltaZh ? ` · ${activeCard.starsDeltaZh}` : ''} · ${activeCard.updatedAtZh}`,
        `- **关键技术板块**：${activeCard.keyModulesZh.join(' / ')}`,
        '',
        '## 中文核心功能与价值解读',
        activeCard.whatItDoesZh,
        '',
        '## 关键要点速览',
        ...activeCard.summaryBulletsZh.map((b) => `- ${b}`),
        '',
        '## 真实可核实参考来源与链接',
        ...activeCard.references.map((r) => `- [${r.title}](${r.url}) (${r.publisher})`)
      ].join('\n')
      return {
        key: activeCard.id,
        title: activeCard.zhTitle,
        url: activeCard.url,
        source: activeCard.sourceLabel,
        summary: activeCard.whatItDoesZh,
        markdownBody: md
      }
    }
    return null
  }, [slotId, activeArticle, activeCard])

  // 在放大工作台态下，切换卡片自动刷新右侧「中文智能入库判断」
  useEffect(() => {
    if (!isExpandedStage || !activePayload) return
    let cancelled = false
    setIngestReceipt(null)
    void window.starbridge
      .diagnoseIngestPlain({
        title: activePayload.title,
        url: activePayload.url,
        summary: activePayload.summary,
        categoryHint: activePayload.source
      })
      .then((diag) => {
        if (cancelled) return
        setIngestDiag(diag)
        const rec = diag.options.find((o) => o.recommended) ?? diag.options[0]
        setSelectedIngestOpt(rec?.id ?? 'save-recommended-structured')
        setOverrideVaultPath(diag.recommendedVaultPath)
        setAutoGitSync(diag.canAutoGitSync)
      })
    return () => {
      cancelled = true
    }
  }, [isExpandedStage, activePayload?.key])

  const handleGenerateNewArticle = async (kind: 'weekly-deep' | 'three-day-curiosity'): Promise<void> => {
    if (generating) return
    setGenerating(true)
    playSfx('click', sound)
    try {
      const created = await window.starbridge.generateCognitiveArticle(kind)
      setSelectedId(created.id)
      flashToast(
        kind === 'weekly-deep'
          ? `🧠 已结合你的长期记忆生成新一期破界深度长文：《${created.title.slice(0, 24)}…》`
          : `🎲 已为你挖掘新一篇未知奇闻：《${created.title.slice(0, 24)}…》`
      )
    } finally {
      setGenerating(false)
    }
  }

  const handleAskInlineAi = async (questionText: string): Promise<void> => {
    const q = questionText.trim()
    if (!q || !activePayload || qaBusy) return
    setQaBusy(true)
    setQaInput('')
    const k = activePayload.key
    const userMsg: QaMessage = { id: `u-${Date.now()}`, role: 'user', text: q }
    setQaHistoryMap((cur) => ({ ...cur, [k]: [...(cur[k] ?? []), userMsg] }))
    try {
      const repoName = projects.find((p) => p.repoPath === linkedRepo)?.name
      const res = await window.starbridge.askCardQuestion({
        cardTitle: activePayload.title,
        cardContext: activePayload.markdownBody,
        cardUrl: activePayload.url,
        question: q,
        linkedRepoName: repoName
      })
      const aiMsg: QaMessage = {
        id: `a-${Date.now()}`,
        role: 'ai',
        text: res.answerZh,
        engine: res.engine
      }
      setQaHistoryMap((cur) => ({ ...cur, [k]: [...(cur[k] ?? []), aiMsg] }))
    } finally {
      setQaBusy(false)
    }
  }

  const handleConfirmGuidedIngest = async (): Promise<void> => {
    if (!activePayload || !ingestDiag || ingesting) return
    setIngesting(true)
    playSfx('click', sound)
    try {
      const res = await window.starbridge.executeGuidedIngest({
        optionId: selectedIngestOpt,
        vaultPath: overrideVaultPath || ingestDiag.recommendedVaultPath,
        title: activePayload.title,
        url: activePayload.url,
        source: activePayload.source,
        markdownBody: activePayload.markdownBody,
        tags: ingestDiag.suggestedTags,
        duplicateNotePath: ingestDiag.duplicateNotePath,
        autoGitSync: Boolean(ingestDiag.canAutoGitSync && autoGitSync)
      })
      setIngestReceipt(res)
      flashToast(
        res.gitSyncHeadlineZh ? `${res.headlineZh} ${res.gitSyncHeadlineZh}` : res.headlineZh
      )
    } finally {
      setIngesting(false)
    }
  }

  const handleParabolicThrow = async (target: 'dual' | 'command'): Promise<void> => {
    if (!activePayload) return
    playSfx('beam', sound)
    const repoObj = projects.find((p) => p.repoPath === linkedRepo)
    const repoClause = repoObj
      ? `\n（仅结合我的项目《${repoObj.name}》评估落地路径，严禁混入其他项目）`
      : ''
    const prompt = `【星桥知识卡深度研判】请用清晰结构化中文拆解以下内容的核心原理、优缺点与可落地启发${repoClause}：\n标题：${activePayload.title}\n原始链接：${activePayload.url}\n摘要：${activePayload.summary}`
    const res =
      target === 'dual'
        ? await window.starbridge.dispatchDualAi({ text: prompt, from: '星桥知识工作台' })
        : await window.starbridge.dispatchText({
            to: 'command',
            text: prompt,
            from: '星桥知识工作台',
            kind: 'intel'
          })
    flashToast(res.detail ?? '🚀 已通过星桥弧线光束抛射至目标 AI')
  }

  // ==================== 紧凑手风琴副卡态 ====================
  if (isCompactSide) {
    return (
      <div
        className="slot-body portal-stage compact-accordion-card"
        onClick={() => void window.starbridge.setRow3Slot(slotId)}
        title="点击立即在第三排展开为主宽栏阅读"
      >
        <div className="portal-rich-overlay full-card">
          <div className="portal-rich-head">
            <span>
              {slotId === 'xList'
                ? '🧠 破界与未知奇闻'
                : slotId === 'trending'
                  ? '🔥 GH 飙升中文卡'
                  : '📡 每日前沿速览'}
            </span>
            <span className="compact-expand-cta">展开 ⤢</span>
          </div>
          {slotId === 'xList' ? (
            <div className="portal-notes-list">
              <div className="feishu-quick-desc">
                🧠 记忆库已启（已探 {cognitiveHub?.memory.exploredTopicsCount ?? 0} 题 · Lv.
                {cognitiveHub?.memory.difficultyLevel ?? 2}）· 7天破界 & 3天奇闻自动定时运行中
              </div>
              {cognitiveHub?.weeklyArticles[0] && (
                <div className="portal-note-row">
                  📘 本周破界：{cognitiveHub.weeklyArticles[0].title.slice(0, 26)}…
                </div>
              )}
              {cognitiveHub?.curiosityArticles[0] && (
                <div className="portal-note-row">
                  🎲 最新奇闻：{cognitiveHub.curiosityArticles[0].title.slice(0, 26)}…
                </div>
              )}
            </div>
          ) : (
            <div className="portal-notes-list">
              {cards.slice(0, 3).map((c) => (
                <div key={c.id} className="portal-note-row">
                  <span>🔥 {c.zhTitle.slice(0, 26)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // ==================== 全舞台放大态（左列表 + 中深度全文/来源 + 右原地 AI 问答 & 中文入库建议，彻底告别下半屏黑空！） ====================
  if (isExpandedStage) {
    const curQaList = activePayload ? qaHistoryMap[activePayload.key] ?? [] : []

    return (
      <div className="khub-expanded-workstation" data-testid={`khub-expanded-${slotId}`}>
        {/* 左栏：文章 / 中文识字卡导航流 */}
        <aside className="khub-col-list">
          <div className="khub-list-toolbar">
            {slotId === 'xList' ? (
              <div style={{ display: 'flex', gap: 4, width: '100%', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`mini-btn ${cogTab === 'weekly-deep' ? 'accent' : ''}`}
                  onClick={() => {
                    setCogTab('weekly-deep')
                    setSelectedId('')
                  }}
                >
                  📘 每周破界 ({cognitiveHub?.weeklyArticles.length ?? 0})
                </button>
                <button
                  type="button"
                  className={`mini-btn ${cogTab === 'three-day-curiosity' ? 'accent' : ''}`}
                  onClick={() => {
                    setCogTab('three-day-curiosity')
                    setSelectedId('')
                  }}
                >
                  🎲 3天奇闻 ({cognitiveHub?.curiosityArticles.length ?? 0})
                </button>
                <button
                  type="button"
                  className="mini-btn accent"
                  style={{ marginLeft: 'auto' }}
                  disabled={generating}
                  onClick={() => void handleGenerateNewArticle(cogTab)}
                >
                  {generating ? '生成中…' : '⚡ 新写一篇'}
                </button>
              </div>
            ) : (
              <input
                className="hud-input"
                style={{ width: '100%' }}
                placeholder="🔎 搜索中文功能、项目名、语言、板块..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
          </div>

          {slotId === 'xList' && cognitiveHub && (
            <div className="khub-memory-banner">
              <div>
                🧠 <b>长期认知记忆：已开启</b> · 难度 Lv.{cognitiveHub.memory.difficultyLevel}/5
              </div>
              <div>
                已防重探索 {cognitiveHub.memory.exploredTopicsCount} 题 · 内化{' '}
                {cognitiveHub.memory.masteredConcepts.length} 概念 · 定时任务守护中
              </div>
            </div>
          )}

          {slotId === 'radar' && cognitiveHub && (
            <div className="khub-memory-banner">
              <div>
                <b>{cognitiveHub.dailyDigestHeadlineZh}</b>
              </div>
              {cognitiveHub.dailyDigestBulletsZh.slice(0, 2).map((b, i) => (
                <div key={i} style={{ marginTop: 2 }}>
                  • {b}
                </div>
              ))}
            </div>
          )}

          <div className="khub-list-scroll">
            {slotId === 'xList'
              ? articles.map((art) => {
                  const active = activeArticle?.id === art.id
                  return (
                    <div
                      key={art.id}
                      className={`khub-nav-card ${active ? 'active' : ''}`}
                      onClick={() => setSelectedId(art.id)}
                    >
                      <div className="khub-nav-meta">
                        <span className="ticker-badge">
                          {art.kind === 'weekly-deep' ? '每周破界 · 7d定时' : '未知奇闻 · 3d定时'}
                        </span>
                        <span>{art.createdAt.slice(0, 10)}</span>
                      </div>
                      <div className="khub-nav-title">{art.title}</div>
                      <div className="khub-nav-sub">{art.domainTag}</div>
                    </div>
                  )
                })
              : cards.map((c) => {
                  const active = activeCard?.id === c.id
                  return (
                    <div
                      key={c.id}
                      className={`khub-nav-card ${active ? 'active' : ''}`}
                      onClick={() => setSelectedId(c.id)}
                    >
                      <div className="khub-nav-meta">
                        <span className="ticker-badge">{c.sourceLabel}</span>
                        {c.starsTotal !== undefined && <span>★{c.starsTotal.toLocaleString()}</span>}
                        {c.starsDeltaZh && <span style={{ color: 'var(--ok)' }}>{c.starsDeltaZh}</span>}
                      </div>
                      <div className="khub-nav-title">{c.zhTitle}</div>
                      <div className="khub-nav-sub">{c.whatItDoesZh.slice(0, 68)}…</div>
                    </div>
                  )
                })}
          </div>
        </aside>

        {/* 中栏：深度知识卡片全文阅读器 + 可核实真实链接 + 开放思考题互动区 */}
        <article className="khub-col-reader">
          {slotId === 'xList' && activeArticle ? (
            <div className="khub-article-doc">
              <div className="khub-doc-tags">
                <span className="ticker-badge">{activeArticle.domainTag}</span>
                <span className="ticker-badge">动态难度 Lv.{activeArticle.difficultyLevel}/5</span>
                <span className="beacon-state">{activeArticle.generatedBy}</span>
              </div>
              <h2 className="khub-doc-title">{activeArticle.title}</h2>
              <div className="khub-doc-subtitle">{activeArticle.subtitle}</div>

              {/* 对外分享一句话核心理由 */}
              <div className="khub-share-box">
                <div>
                  <strong>💬 对外分享核心理由（一句话高金句概括）：</strong>
                  <p>{activeArticle.shareOneLiner}</p>
                </div>
                <button
                  type="button"
                  className="mini-btn accent"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      `【${activeArticle.title}】\n${activeArticle.shareOneLiner}`
                    )
                    flashToast('📋 已复制对外分享一句话核心金句')
                  }}
                >
                  📋 复制分享金句
                </button>
              </div>

              {/* 精炼总结概要 */}
              <div className="khub-summary-box">
                <strong>📌 精炼总结概要</strong>
                <ul>
                  {activeArticle.executiveSummary.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>

              {/* 深度正文章节 */}
              {activeArticle.sections.map((sec, idx) => (
                <section key={idx} className="khub-doc-section">
                  <h3>{sec.heading}</h3>
                  {sec.bodyMarkdown.split('\n\n').map((para, pIdx) => (
                    <p key={pIdx}>{para}</p>
                  ))}
                </section>
              ))}

              {activeArticle.crossDisciplineLinks.length > 0 && (
                <div className="khub-summary-box">
                  <strong>🔗 跨学科联想锚点</strong>
                  <ul>
                    {activeArticle.crossDisciplineLinks.map((l, idx) => (
                      <li key={idx}>{l}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 三个具体可回答的开放检验思考题（直接作答写入长期记忆！） */}
              {activeArticle.openQuestions.length > 0 && (
                <div className="khub-questions-box">
                  <strong>❓ 三个开放性检验思考题（写下你的思考即可点亮长期认知记忆并自适应升级难度）</strong>
                  {activeArticle.openQuestions.map((q, idx) => {
                    const mapKey = `${activeArticle.id}:${q.id}`
                    const draft = answersMap[mapKey] ?? q.userAnswer ?? ''
                    return (
                      <div key={q.id} className="khub-q-item">
                        <div className="khub-q-title">
                          思考题 {idx + 1}：{q.question}
                        </div>
                        <div className="khub-q-hint">💡 引导提示：{q.hint}</div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <input
                            className="hud-input"
                            style={{ flex: 1 }}
                            placeholder="输入你的独立思考或结合自身项目的回答..."
                            value={draft}
                            onChange={(e) =>
                              setAnswersMap((cur) => ({ ...cur, [mapKey]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            className="mini-btn accent"
                            disabled={submittingQ === mapKey || !draft.trim()}
                            onClick={async () => {
                              setSubmittingQ(mapKey)
                              try {
                                const res = await window.starbridge.submitCognitiveReflection(
                                  activeArticle.id,
                                  q.id,
                                  draft
                                )
                                flashToast(`🧠 思考已载入记忆库（当前难度 Lv.${res.nextDifficulty}/5）`)
                              } finally {
                                setSubmittingQ(null)
                              }
                            }}
                          >
                            {submittingQ === mapKey ? '点评中…' : '✅ 提交内化'}
                          </button>
                        </div>
                        {q.aiFeedback && <div className="khub-q-feedback">🤖 导师回响：{q.aiFeedback}</div>}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* 真实可核实参考来源链接 */}
              <div className="khub-refs-box">
                <strong>📚 真实 / 可核实权威参考来源（点击直达核验）</strong>
                <ul>
                  {activeArticle.references.map((r, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        className="khub-link-btn"
                        onClick={() => void window.starbridge.openPathExternal(r.url)}
                      >
                        🔗 {r.title} <span>({r.publisher} ↗)</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : activeCard ? (
            <div className="khub-article-doc">
              <div className="khub-doc-tags">
                <span className="ticker-badge">{activeCard.sourceLabel}</span>
                {activeCard.language && <span className="ticker-badge">💻 {activeCard.language}</span>}
                {activeCard.starsTotal !== undefined && (
                  <span className="ticker-badge">★ 总星标 {activeCard.starsTotal.toLocaleString()}</span>
                )}
                {activeCard.starsDeltaZh && (
                  <span className="status-clear-tag">📈 {activeCard.starsDeltaZh}</span>
                )}
                <span className="beacon-state">🕒 {activeCard.updatedAtZh}</span>
              </div>

              <h2 className="khub-doc-title">{activeCard.zhTitle}</h2>
              <div className="khub-doc-subtitle">原始标识：{activeCard.rawTitle}</div>

              <div className="khub-module-chips">
                {activeCard.keyModulesZh.map((m) => (
                  <span key={m} className="kw-chip">
                    {m}
                  </span>
                ))}
              </div>

              <div className="khub-summary-box">
                <strong>🧭 中文深度解读：它到底能干什么？</strong>
                <p style={{ marginTop: 6, lineHeight: 1.65 }}>{activeCard.whatItDoesZh}</p>
              </div>

              <div className="khub-summary-box">
                <strong>📌 核心要点与关键板块速览</strong>
                <ul>
                  {activeCard.summaryBulletsZh.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </div>

              <div className="khub-refs-box">
                <strong>🔗 真实可核实来源与官方仓库链接</strong>
                <ul>
                  {activeCard.references.map((r, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        className="khub-link-btn"
                        onClick={() => void window.starbridge.openPathExternal(r.url)}
                      >
                        🔗 {r.title} — {r.url} <span>({r.publisher} ↗)</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="slot-body">正在加载知识卡片...</div>
          )}
        </article>

        {/* 右栏：原地内嵌 AI 互动问答舱 + 中文智能入库判断确认舱（免切界面一步闭环！） */}
        <aside className="khub-col-action">
          {/* 上半舱：原地 AI 解读与问答 */}
          <div className="khub-qa-pane">
            <div className="khub-pane-hdr">
              <strong>💬 原地 AI 解读与互动问答（无需切窗）</strong>
              <select
                className="hud-select"
                value={linkedRepo}
                onChange={(e) => setLinkedRepo(e.target.value)}
                title="可选关联你的某个项目评估落地路径（严格单仓隔离）"
              >
                <option value="">🌐 通用拆解</option>
                {projects.map((p) => (
                  <option key={p.repoPath} value={p.repoPath}>
                    📁 结合《{p.name.slice(0, 12)}》
                  </option>
                ))}
              </select>
            </div>

            <div className="khub-quick-q-row">
              {QUICK_QUESTIONS.map((qq) => (
                <button
                  key={qq}
                  type="button"
                  className="mini-btn"
                  disabled={qaBusy}
                  onClick={() => void handleAskInlineAi(qq)}
                >
                  ⚡ {qq.slice(0, 13)}…
                </button>
              ))}
            </div>

            <div className="khub-qa-messages">
              {curQaList.length === 0 ? (
                <div className="khub-qa-empty">
                  点击上方快捷问题或在下方直接输入追问，星桥将在此空白区即时给出中文解答；也可点底部按钮一键弧线抛射至豆包/Gemini双发对比。
                </div>
              ) : (
                curQaList.map((m) => (
                  <div key={m.id} className={`khub-qa-bubble role-${m.role}`}>
                    <div className="khub-qa-text">{m.text}</div>
                    {m.engine && <div className="khub-qa-engine">{m.engine}</div>}
                  </div>
                ))
              )}
              {qaBusy && <div className="khub-qa-empty">⚡ AI 正在结合本卡内容生成中文解答...</div>}
            </div>

            <div style={{ display: 'flex', gap: 5 }}>
              <input
                className="hud-input"
                style={{ flex: 1 }}
                placeholder="在此直接提问（回车即时解答）..."
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && qaInput.trim()) {
                    void handleAskInlineAi(qaInput)
                  }
                }}
              />
              <button
                type="button"
                className="hud-btn primary"
                disabled={qaBusy || !qaInput.trim()}
                onClick={() => void handleAskInlineAi(qaInput)}
              >
                提问
              </button>
            </div>

            <div className="khub-throw-bar">
              <button
                type="button"
                className="mini-btn accent"
                onClick={() => void handleParabolicThrow('dual')}
              >
                🚀 弧线抛射豆包+Gemini双发
              </button>
              <button
                type="button"
                className="mini-btn"
                onClick={() => void handleParabolicThrow('command')}
              >
                ⚓ 抛射反重力总控落地
              </button>
            </div>
          </div>

          {/* 下半舱：中文智能入库判断与一键确认 */}
          <div className="khub-ingest-pane">
            <div className="khub-pane-hdr">
              <strong>🧭 知识入库智能判断与建议</strong>
              {vaults.length > 1 && (
                <select
                  className="hud-select"
                  value={overrideVaultPath}
                  onChange={(e) => setOverrideVaultPath(e.target.value)}
                  title="可切换存入其他 Obsidian 知识库"
                >
                  {vaults.map((v) => (
                    <option key={v.path} value={v.path}>
                      📚 {v.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {ingestDiag && (
              <>
                <div className="khub-ingest-reason">{ingestDiag.reasonZh}</div>
                <div className="khub-ingest-opts">
                  {ingestDiag.options.map((opt) => (
                    <label
                      key={opt.id}
                      className={`khub-ingest-opt ${selectedIngestOpt === opt.id ? 'picked' : ''}`}
                      onClick={() => setSelectedIngestOpt(opt.id)}
                    >
                      <input
                        type="radio"
                        name={`ingest-${slotId}`}
                        checked={selectedIngestOpt === opt.id}
                        onChange={() => setSelectedIngestOpt(opt.id)}
                      />
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {opt.titleZh}{' '}
                          {opt.recommended && <span className="advisor-rec-badge">★ 推荐</span>}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--muted)' }}>{opt.descZh}</div>
                      </div>
                    </label>
                  ))}
                </div>
                {ingestDiag.canAutoGitSync && (
                  <label className="advisor-auto-git-banner" style={{ fontSize: 10.5 }}>
                    <input
                      type="checkbox"
                      checked={autoGitSync}
                      onChange={(e) => setAutoGitSync(e.target.checked)}
                    />
                    <span>
                      ☁️ 入库后顺手自动打包同步至 GitHub《{ingestDiag.matchedGitRepoName}》（免积压未存改动）
                    </span>
                  </label>
                )}
              </>
            )}

            {ingestReceipt && (
              <div className={`git-action-result ${ingestReceipt.ok ? 'ok' : 'fail'}`}>
                <div>{ingestReceipt.headlineZh}</div>
                <div style={{ fontSize: 10.5 }}>{ingestReceipt.detailZh}</div>
                {ingestReceipt.gitSyncHeadlineZh && (
                  <div style={{ fontSize: 10.5, color: 'var(--accent)' }}>
                    {ingestReceipt.gitSyncHeadlineZh}
                  </div>
                )}
                {ingestReceipt.obsidianUri && (
                  <button
                    type="button"
                    className="mini-btn accent"
                    style={{ marginTop: 4 }}
                    onClick={() => void window.starbridge.openPathExternal(ingestReceipt.obsidianUri!)}
                  >
                    📚 立即在 Obsidian 打开查看 ↗
                  </button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 'auto' }}>
              {focus === slotId && (
                <button
                  type="button"
                  className="hud-btn"
                  onClick={() => void window.starbridge.toggleFocus(null)}
                >
                  ↩ 缩回三排全景
                </button>
              )}
              <button
                type="button"
                className="hud-btn primary"
                style={{ flex: 1 }}
                disabled={ingesting || !ingestDiag || ingestDiag.options.length === 0}
                onClick={() => void handleConfirmGuidedIngest()}
              >
                {ingesting ? '⚡ 正在归档入库...' : '✅ 确认按此建议归档入 Obsidian'}
              </button>
            </div>
          </div>
        </aside>
      </div>
    )
  }

  // ==================== 第三排常规宽栏态（高颜值中文识字卡片流，点击任意卡或解读/入库即刻展开三栏全能工作台！） ====================
  return (
    <div className="intel-list-wrap khub-compact-stage">
      {slotId === 'xList' ? (
        <>
          <div className="intel-filter-bar">
            <button
              type="button"
              className={`mini-btn ${cogTab === 'weekly-deep' ? 'accent' : ''}`}
              onClick={() => setCogTab('weekly-deep')}
            >
              📘 每周深度破界文 (7d定时)
            </button>
            <button
              type="button"
              className={`mini-btn ${cogTab === 'three-day-curiosity' ? 'accent' : ''}`}
              onClick={() => setCogTab('three-day-curiosity')}
            >
              🎲 每3天未知奇闻 (3d定时)
            </button>
            <span className="beacon-state">
              🧠 记忆已开启（已探 {cognitiveHub?.memory.exploredTopicsCount ?? 0} 题 · Lv.
              {cognitiveHub?.memory.difficultyLevel ?? 2}/5）
            </span>
            <button
              type="button"
              className="mini-btn accent"
              style={{ marginLeft: 'auto' }}
              disabled={generating}
              onClick={() => void handleGenerateNewArticle(cogTab)}
            >
              {generating ? '⚡ 撰写中...' : '⚡ 立即新写一篇'}
            </button>
            <button
              type="button"
              className="mini-btn accent"
              onClick={() => void window.starbridge.toggleFocus('xList')}
            >
              ⤢ 全文研读 & 作答思考题
            </button>
          </div>

          <div className="intel-cards-grid cols-2">
            {articles.map((art) => (
              <div
                key={art.id}
                className="intel-card escalated khub-cn-card"
                onClick={() => {
                  setSelectedId(art.id)
                  void window.starbridge.toggleFocus('xList')
                }}
              >
                <div className="intel-head">
                  <span className="intel-title">
                    {art.kind === 'weekly-deep' ? '📘 ' : '🎲 '}
                    {art.title}
                  </span>
                  <span className="intel-meta">{art.domainTag.split(' × ')[0]}</span>
                </div>
                <div className="intel-summary">💬 分享金句：{art.shareOneLiner}</div>
                <div className="intel-foot">
                  <span className="intel-meta">
                    🔗 附 {art.references.length} 处真实权威来源
                    {art.openQuestions.length > 0 ? ` · ❓ ${art.openQuestions.length} 道思考检验题` : ''}
                  </span>
                  <div className="intel-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="mini-btn accent"
                      onClick={() => {
                        setSelectedId(art.id)
                        void window.starbridge.toggleFocus('xList')
                      }}
                    >
                      📖 展开研读 / 问答 / 入库
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="intel-filter-bar">
            <input
              className="intel-search-input"
              placeholder="🔎 筛选中文功能 / 仓库名 / 语言 / 板块..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {slotId === 'radar' && cognitiveHub && (
              <span className="beacon-state" title={cognitiveHub.dailyDigestBulletsZh.join('\n')}>
                {cognitiveHub.dailyDigestHeadlineZh}
              </span>
            )}
            <button
              type="button"
              className="mini-btn accent"
              style={{ marginLeft: 'auto' }}
              onClick={() => void window.starbridge.toggleFocus(slotId)}
            >
              ⤢ 展开知识工作台（原地问答+入库）
            </button>
          </div>

          <div className={`intel-cards-grid ${width >= 880 ? 'cols-3' : width >= 540 ? 'cols-2' : 'cols-1'}`}>
            {cards.map((c) => (
              <div
                key={c.id}
                className={`intel-card ${c.escalated ? 'escalated' : ''} khub-cn-card`}
                onClick={() => {
                  setSelectedId(c.id)
                  void window.starbridge.toggleFocus(slotId)
                }}
              >
                <div className="intel-head">
                  <span className="intel-title">
                    {c.escalated ? '🔥 ' : '✦ '}
                    {c.zhTitle}
                  </span>
                  <span className="intel-meta">
                    {c.sourceLabel} · {c.score}分
                  </span>
                </div>
                <div className="intel-summary">{c.whatItDoesZh}</div>
                <div className="khub-card-metrics">
                  {c.starsTotal !== undefined && <span>★ {c.starsTotal.toLocaleString()}</span>}
                  {c.starsDeltaZh && <span style={{ color: 'var(--ok)' }}>📈 {c.starsDeltaZh}</span>}
                  {c.language && <span>💻 {c.language}</span>}
                  <span>{c.keyModulesZh.slice(0, 2).join(' · ')}</span>
                </div>
                <div className="intel-foot">
                  <span className="intel-meta">🕒 {c.updatedAtZh}</span>
                  <div className="intel-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => void window.starbridge.openPathExternal(c.url)}
                      title="打开真实原始链接核验"
                    >
                      原链 ↗
                    </button>
                    <button
                      type="button"
                      className="mini-btn accent"
                      onClick={() =>
                        openIngestAdvisor({
                          title: c.zhTitle,
                          url: c.url,
                          source: c.sourceLabel,
                          markdownBody: [
                            `## 中文核心用途`,
                            c.whatItDoesZh,
                            '',
                            `## 关键要点速览`,
                            ...c.summaryBulletsZh.map((b) => `- ${b}`)
                          ].join('\n'),
                          summary: c.whatItDoesZh,
                          categoryHint: c.sourceLabel
                        })
                      }
                    >
                      📥 智能入库
                    </button>
                    <button
                      type="button"
                      className="mini-btn accent"
                      onClick={() => {
                        setSelectedId(c.id)
                        void window.starbridge.toggleFocus(slotId)
                      }}
                    >
                      💬 原地解读
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
