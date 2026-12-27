import React, { useEffect, useMemo, useState } from 'react'
import type {
  BatchGuidedGitResult,
  GuidedGitExecResult,
  PlainGitDiagnosis
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

/**
 * 1+2 双模融合「全仓中文同步总参谋 & 逐仓闯关向导舱」
 * - 彻底取代旧版只读小浮层（GitPopover）与晦涩英文符号（↑↓✎ / Commit / Push / Pull / Fetch）；
 * - 模式 1【🗂 全仓一屏总参谋】：一屏看清全部 5 仓各自改了什么、公开/私有安全体检、每仓默认勾好的「★ 首选推荐方案」，支持微调后一键批量全部自动执行；
 * - 模式 2【🧭 逐仓闯关向导】：把每个仓库的变动自动分成「📄 核心正文/代码」与「⚙ 软件外观/插件配置」两组说人话，点确认执行完第 1 仓自动跳到第 2 仓，直至清零。
 */
export const GitActionModal: React.FC = () => {
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const gitOpen = useBridgeStore((s) => s.gitOpen)
  const setGitOpen = useBridgeStore((s) => s.setGitOpen)
  const repoPath = useBridgeStore((s) => s.gitModalRepoPath)
  const setRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const isOpen = gitOpen || Boolean(repoPath)

  const [viewMode, setViewMode] = useState<'overview' | 'wizard'>('overview')
  const [wizardRepoPath, setWizardRepoPath] = useState<string>('')
  const [allDiags, setAllDiags] = useState<PlainGitDiagnosis[]>([])
  const [loadingAll, setLoadingAll] = useState(false)

  // 每个仓库当前勾选的方案 ID 与自定义中文保存说明
  const [planMap, setPlanMap] = useState<Record<string, string>>({})
  const [commitNoteMap, setCommitNoteMap] = useState<Record<string, string>>({})
  const [suggestingPath, setSuggestingPath] = useState<string | null>(null)

  const [executingSingle, setExecutingSingle] = useState(false)
  const [executingBatch, setExecutingBatch] = useState(false)
  const [singleReceipt, setSingleReceipt] = useState<GuidedGitExecResult | null>(null)
  const [batchReceipt, setBatchReceipt] = useState<BatchGuidedGitResult | null>(null)
  const [showFilesDetail, setShowFilesDetail] = useState(true)

  const closeModal = (): void => {
    setGitOpen(false)
    setRepoPath(null)
  }

  const loadAllDiagnoses = async (preferFocusPath?: string): Promise<PlainGitDiagnosis[]> => {
    setLoadingAll(true)
    try {
      const list = await window.starbridge.diagnoseAllGitPlain()
      setAllDiags(list)
      setPlanMap((prev) => {
        const next: Record<string, string> = { ...prev }
        for (const d of list) {
          const validIds = new Set(d.options.map((o) => o.id))
          if (d.riskLevel === 'clean') {
            next[d.repoPath] = 'skip-now'
          } else if (!next[d.repoPath] || !validIds.has(next[d.repoPath])) {
            const rec = d.options.find((o) => o.recommended) ?? d.options[0]
            next[d.repoPath] = rec?.id ?? 'skip-now'
          }
        }
        return next
      })
      setCommitNoteMap((prev) => {
        const next: Record<string, string> = { ...prev }
        for (const d of list) {
          if (!next[d.repoPath] && d.suggestedCommitZh) {
            next[d.repoPath] = d.suggestedCommitZh
          }
        }
        return next
      })
      const firstDirty = list.find((d) => d.riskLevel !== 'clean')
      const target =
        (preferFocusPath &&
          list.find((d) => d.repoPath.toLowerCase() === preferFocusPath.toLowerCase())?.repoPath) ||
        firstDirty?.repoPath ||
        list[0]?.repoPath ||
        ''
      if (target) setWizardRepoPath(target)
      return list
    } finally {
      setLoadingAll(false)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    setSingleReceipt(null)
    setBatchReceipt(null)
    if (repoPath) {
      setViewMode('wizard')
      void loadAllDiagnoses(repoPath)
    } else {
      setViewMode('overview')
      void loadAllDiagnoses()
    }
  }, [isOpen, repoPath])

  const pendingDiags = useMemo(
    () => allDiags.filter((d) => d.riskLevel !== 'clean'),
    [allDiags]
  )

  const actionableBatchCount = useMemo(
    () =>
      pendingDiags.filter((d) => {
        const opt = planMap[d.repoPath]
        return Boolean(opt && opt !== 'skip-now')
      }).length,
    [pendingDiags, planMap]
  )

  const activeDiag = useMemo(() => {
    if (allDiags.length === 0) return null
    return (
      allDiags.find((d) => d.repoPath.toLowerCase() === wizardRepoPath.toLowerCase()) ??
      pendingDiags[0] ??
      allDiags[0]
    )
  }, [allDiags, pendingDiags, wizardRepoPath])

  if (!isOpen) return null

  const needsCommitInput = (optId?: string): boolean =>
    optId === 'one-click-commit-push' ||
    optId === 'commit-core-only-push' ||
    optId === 'commit-only' ||
    optId === 'smart-stash-pull-commit-push'

  const handleRegenerateCommit = async (targetPath: string): Promise<void> => {
    if (suggestingPath) return
    setSuggestingPath(targetPath)
    playSfx('click', sound)
    try {
      const res = await window.starbridge.suggestSmartCommit(targetPath)
      if (res.ok && res.message) {
        setCommitNoteMap((cur) => ({ ...cur, [targetPath]: res.message }))
        flashToast(`✨ 已根据真实改动刷新保存说明：${res.message}`)
      }
    } finally {
      setSuggestingPath(null)
    }
  }

  const handleExecuteBatch = async (): Promise<void> => {
    if (executingBatch || actionableBatchCount === 0) return
    setExecutingBatch(true)
    setBatchReceipt(null)
    playSfx('click', sound)
    try {
      const plan = pendingDiags
        .map((d) => ({
          repoPath: d.repoPath,
          optionId: planMap[d.repoPath] || 'skip-now',
          customCommitZh: commitNoteMap[d.repoPath]?.trim() || undefined
        }))
        .filter((p) => p.optionId !== 'skip-now')
      const res = await window.starbridge.executeBatchGuidedGit(plan)
      setBatchReceipt(res)
      flashToast(res.headlineZh)
      await loadAllDiagnoses()
    } finally {
      setExecutingBatch(false)
    }
  }

  const handleExecuteWizardStep = async (autoAdvanceNext: boolean): Promise<void> => {
    if (!activeDiag || executingSingle) return
    const selectedOpt = planMap[activeDiag.repoPath] || activeDiag.options[0]?.id || ''
    if (!selectedOpt) return
    setExecutingSingle(true)
    setSingleReceipt(null)
    playSfx('click', sound)
    try {
      const res = await window.starbridge.executeGuidedGit(
        activeDiag.repoPath,
        selectedOpt,
        commitNoteMap[activeDiag.repoPath]?.trim() || undefined
      )
      setSingleReceipt(res)
      flashToast(res.headlineZh)
      const refreshed = await loadAllDiagnoses(autoAdvanceNext ? undefined : activeDiag.repoPath)
      if (autoAdvanceNext && res.ok) {
        const nextPending = refreshed.find(
          (d) =>
            d.riskLevel !== 'clean' &&
            d.repoPath.toLowerCase() !== activeDiag.repoPath.toLowerCase()
        )
        if (nextPending) {
          setWizardRepoPath(nextPending.repoPath)
          setSingleReceipt({
            ok: true,
            optionId: selectedOpt,
            headlineZh: `✅ 上一仓《${activeDiag.repoName}》已处理完毕！现已自动为你切到下一待办仓：《${nextPending.repoName}》`,
            stepsLogZh: res.stepsLogZh
          })
        } else {
          setSingleReceipt({
            ok: true,
            optionId: selectedOpt,
            headlineZh: '🎉 恭喜！全部待办仓库均已按你确认的方案闯关处理清零！',
            stepsLogZh: res.stepsLogZh
          })
        }
      }
    } finally {
      setExecutingSingle(false)
    }
  }

  const totalChangesAll = allDiags.reduce((acc, d) => acc + d.changesCount, 0)
  const totalAheadAll = allDiags.reduce((acc, d) => acc + d.aheadCount, 0)
  const totalBehindAll = allDiags.reduce((acc, d) => acc + d.behindCount, 0)

  const activeSelectedOpt = activeDiag
    ? planMap[activeDiag.repoPath] || activeDiag.options[0]?.id || ''
    : ''
  const activeCoreFiles = activeDiag
    ? activeDiag.changedFilesZh.filter((f) => f.group === 'core')
    : []
  const activeConfigFiles = activeDiag
    ? activeDiag.changedFilesZh.filter((f) => f.group === 'config')
    : []
  const remainingOtherPending = activeDiag
    ? pendingDiags.filter((d) => d.repoPath.toLowerCase() !== activeDiag.repoPath.toLowerCase())
    : []

  return (
    <div className="modal-backdrop" onClick={closeModal}>
      <div
        className="modal-card git-action-modal advisor-modal advisor-wide-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏标题 + 1+2 双模式一键切换 */}
        <div className="git-modal-head">
          <div>
            <strong>🧭 代码与知识库 · 全中文智能同步决策舱（人话翻译 → 推荐建议 → 你确认 → 自动执行）</strong>
            <div className="git-modal-sub">
              彻底告别晦涩英文符号：星桥已自动完成隐私与冲突体检、区分「核心正文」与「软件配置」，确认方案后一键自动完成
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
            <button
              type="button"
              className="mini-btn"
              disabled={loadingAll}
              onClick={() => void loadAllDiagnoses(activeDiag?.repoPath)}
            >
              {loadingAll ? '体检中…' : '↻ 重新体检'}
            </button>
            <button type="button" className="hud-btn" onClick={closeModal}>
              关闭 (Esc)
            </button>
          </div>
        </div>

        {/* 1+2 模式切换条 */}
        <div className="advisor-mode-switch-bar">
          <button
            type="button"
            className={`hud-btn ${viewMode === 'overview' ? 'primary' : ''}`}
            onClick={() => {
              playSfx('click', sound)
              setViewMode('overview')
            }}
          >
            🗂 模式 1：全仓一屏总参谋（{allDiags.length || repos.length} 仓总览 · 一键批量执行）
          </button>
          <button
            type="button"
            className={`hud-btn ${viewMode === 'wizard' ? 'primary' : ''}`}
            onClick={() => {
              playSfx('click', sound)
              setViewMode('wizard')
            }}
          >
            🧭 模式 2：逐仓闯关向导（
            {pendingDiags.length > 0 ? `共 ${pendingDiags.length} 个待确认仓 · 步步清零` : '逐仓精细查看'}
            ）
          </button>
        </div>

        {/* ================= 模式 1：全仓一屏批量总参谋 ================= */}
        {viewMode === 'overview' ? (
          <>
            <div className="advisor-global-summary-banner">
              {loadingAll ? (
                <span>🔍 星桥正在并行扫描并翻译全部 {repos.length} 个仓库的最新改动与云端状态...</span>
              ) : pendingDiags.length === 0 ? (
                <span>
                  🎉 <b>全部 {allDiags.length} 个仓库均已 100% 同步清零！</b>本机与 GitHub 云端完全一致，没有任何积压改动。
                </span>
              ) : (
                <span>
                  📊 <b>全仓人话汇总：</b>当前共 <b>{pendingDiags.length}</b> 个仓库有待处理事项（合计{' '}
                  <b>{totalChangesAll}</b> 处本机新改动待存档
                  {totalAheadAll > 0 ? ` · ${totalAheadAll} 个已打包版本待上传云端` : ''}
                  {totalBehindAll > 0 ? ` · ${totalBehindAll} 个云端新版本待拉回` : ''}
                  ）。星桥已为每仓默认勾选 <b>★ 首选推荐方案</b>，你可微调任意单仓选项后点右下角一键全部搞定！
                </span>
              )}
            </div>

            <div className="advisor-batch-list">
              {allDiags.map((diag, idx) => {
                const isClean = diag.riskLevel === 'clean'
                const pickedOpt = planMap[diag.repoPath] || (isClean ? 'skip-now' : diag.options[0]?.id || '')
                return (
                  <div
                    key={diag.repoPath}
                    className={`advisor-batch-card ${isClean ? 'is-clean' : 'is-pending'}`}
                  >
                    <div className="advisor-batch-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span className="ticker-badge">#{idx + 1}</span>
                        <strong style={{ fontSize: 13 }}>{diag.repoName}</strong>
                        <span className="beacon-state">
                          {diag.isPublicHint ? '🌐 公开仓（自动零泄露保护）' : '🔒 个人/私有库'}
                        </span>
                        <span className={`advisor-risk-pill risk-${diag.riskLevel}`}>
                          {diag.riskLabelZh}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="mini-btn accent"
                        onClick={() => {
                          setWizardRepoPath(diag.repoPath)
                          setViewMode('wizard')
                        }}
                      >
                        🔍 展开文件明细 / 单独处理
                      </button>
                    </div>

                    <div className="advisor-batch-explain">{diag.detailExplanationZh || diag.headlineZh}</div>

                    {!isClean && diag.options.length > 0 && (
                      <div className="advisor-batch-controls">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>
                            👉 本仓确认动作：
                          </span>
                          <select
                            className="hud-select advisor-batch-select"
                            value={pickedOpt}
                            onChange={(e) =>
                              setPlanMap((cur) => ({ ...cur, [diag.repoPath]: e.target.value }))
                            }
                          >
                            {diag.options.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.recommended ? '★ 首选推荐：' : '○ 可选方案：'}
                                {opt.titleZh}
                              </option>
                            ))}
                          </select>
                        </div>

                        {needsCommitInput(pickedOpt) && (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 5 }}>
                            <span style={{ fontSize: 10.5, color: 'var(--muted)', flexShrink: 0 }}>
                              自动保存备注：
                            </span>
                            <input
                              type="text"
                              className="hud-input"
                              style={{ flex: 1, fontSize: 11 }}
                              value={commitNoteMap[diag.repoPath] ?? ''}
                              onChange={(e) =>
                                setCommitNoteMap((cur) => ({
                                  ...cur,
                                  [diag.repoPath]: e.target.value
                                }))
                              }
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {batchReceipt && (
              <div className={`git-action-result ${batchReceipt.ok ? 'ok' : 'fail'}`}>
                <div style={{ fontWeight: 700, marginBottom: 5 }}>{batchReceipt.headlineZh}</div>
                {batchReceipt.results.map((r) => (
                  <div key={r.repoPath} style={{ fontSize: 11, marginBottom: 3 }}>
                    <b>《{r.repoName}》</b>：{r.headlineZh}
                  </div>
                ))}
              </div>
            )}

            <div className="git-action-buttons" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="hud-btn"
                  disabled={executingBatch}
                  onClick={async () => {
                    const summaryLines = pendingDiags.map(
                      (d, i) => `${i + 1}. 《${d.repoName}》：${d.categorySummaryZh}（路径：${d.repoPath}）`
                    )
                    const prompt = `【全仓同步总控协助请求】请帮我核查以下 ${pendingDiags.length} 个待同步仓库的变更，用通俗中文汇报并按安全规范协助处理：\n${summaryLines.join('\n')}`
                    const res = await window.starbridge.dispatchText({
                      to: 'command',
                      text: prompt,
                      from: '星桥全仓同步总参谋',
                      ensembleId: 'shared-git',
                      kind: 'system'
                    })
                    closeModal()
                    flashToast(res.detail ?? '已将全仓清单发往左侧反重力总控代办')
                  }}
                >
                  🤖 交左侧「反重力·总控」对话协助
                </button>
                {pendingDiags.length > 0 && (
                  <button
                    type="button"
                    className="hud-btn"
                    onClick={() => {
                      if (pendingDiags[0]) setWizardRepoPath(pendingDiags[0].repoPath)
                      setViewMode('wizard')
                    }}
                  >
                    🧭 切逐仓闯关向导逐个确认
                  </button>
                )}
              </div>

              <button
                type="button"
                className="hud-btn primary advisor-confirm-cta"
                disabled={executingBatch || actionableBatchCount === 0}
                onClick={() => void handleExecuteBatch()}
              >
                {executingBatch
                  ? '⚡ 星桥正在依次自动执行所选方案...'
                  : actionableBatchCount > 0
                    ? `✅ 确认以上方案，一键批量自动执行 (${actionableBatchCount} 个仓库)`
                    : '✓ 当前所有仓库已同步无需执行'}
              </button>
            </div>
          </>
        ) : (
          /* ================= 模式 2：逐仓闯关向导 ================= */
          <>
            {/* 顶部闯关站点胶囊（全中文状态提示） */}
            <div className="git-repo-tabs">
              {allDiags.map((d, idx) => {
                const active = activeDiag?.repoPath.toLowerCase() === d.repoPath.toLowerCase()
                const clean = d.riskLevel === 'clean'
                const statusZh = clean
                  ? ' ✓已清零'
                  : [
                      d.changesCount > 0 ? ` · ${d.changesCount}处待存` : '',
                      d.aheadCount > 0 ? ` · ${d.aheadCount}版待传` : '',
                      d.behindCount > 0 ? ` · ${d.behindCount}版待拉` : ''
                    ].join('')
                return (
                  <button
                    key={d.repoPath}
                    type="button"
                    className={`mini-btn ${active ? 'accent' : ''}`}
                    onClick={() => {
                      setSingleReceipt(null)
                      setWizardRepoPath(d.repoPath)
                    }}
                  >
                    第{idx + 1}站：{d.repoName}
                    {statusZh}
                  </button>
                )
              })}
            </div>

            {activeDiag && (
              <>
                {/* 第一步：大白话现状 + 核心正文 vs 软件外观配置 分组清单 */}
                <div className="advisor-diagnosis-card">
                  <div className="advisor-diag-top">
                    <span className="advisor-headline">{activeDiag.headlineZh}</span>
                    <span className={`advisor-risk-pill risk-${activeDiag.riskLevel}`}>
                      {activeDiag.riskLabelZh}
                    </span>
                  </div>

                  <div className="advisor-detail-zh">{activeDiag.detailExplanationZh}</div>

                  {activeDiag.changedFilesZh.length > 0 && (
                    <div className="advisor-files-wrap">
                      <div className="advisor-files-hdr">
                        <span>
                          📋 本仓具体改了什么（已自动分为「核心正文」与「软件外观配置」两组中文说明）
                        </span>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => setShowFilesDetail((v) => !v)}
                        >
                          {showFilesDetail ? '收起明细' : '展开明细'}
                        </button>
                      </div>

                      {showFilesDetail && (
                        <div className="advisor-grouped-files">
                          {activeCoreFiles.length > 0 && (
                            <div className="advisor-file-group">
                              <div className="advisor-group-title">
                                📄 你的核心正文 / 代码资产（共 {activeDiag.coreCount} 项）
                              </div>
                              <ul className="advisor-files-list">
                                {activeCoreFiles.map((f) => (
                                  <li key={f.file}>
                                    <span className="advisor-file-tag">{f.statusZh}</span>
                                    <strong>{f.meaningZh}</strong>
                                    <code className="advisor-file-raw">{f.file}</code>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {activeConfigFiles.length > 0 && (
                            <div className="advisor-file-group">
                              <div className="advisor-group-title">
                                ⚙ 软件自动产生的外观 / 插件配置（共 {activeDiag.configCount} 项，可在下方选择一起同步或跳过）
                              </div>
                              <ul className="advisor-files-list">
                                {activeConfigFiles.map((f) => (
                                  <li key={f.file}>
                                    <span className="advisor-file-tag">{f.statusZh}</span>
                                    <strong>{f.meaningZh}</strong>
                                    <code className="advisor-file-raw">{f.file}</code>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 第二步：点选星桥推荐方案 */}
                {activeDiag.options.length > 0 && (
                  <div className="advisor-options-section">
                    <div className="picker-step-label">
                      👉 请确认本仓采取哪个方案（已为你默认勾选 ★ 首选推荐）：
                    </div>
                    <div className="advisor-options-list">
                      {activeDiag.options.map((opt) => {
                        const picked = activeSelectedOpt === opt.id
                        return (
                          <label
                            key={opt.id}
                            className={`advisor-option-card ${picked ? 'picked' : ''}`}
                            onClick={() =>
                              setPlanMap((cur) => ({ ...cur, [activeDiag.repoPath]: opt.id }))
                            }
                          >
                            <div className="advisor-opt-head">
                              <input
                                type="radio"
                                name="wizard-git-option"
                                checked={picked}
                                onChange={() =>
                                  setPlanMap((cur) => ({ ...cur, [activeDiag.repoPath]: opt.id }))
                                }
                              />
                              <span className="advisor-opt-title">{opt.titleZh}</span>
                              {opt.recommended && <span className="advisor-rec-badge">★ 首选推荐</span>}
                            </div>
                            <div className="advisor-opt-desc">{opt.descZh}</div>
                            <div className="advisor-opt-steps">
                              自动执行步骤：{opt.stepsPreviewZh.map((s, i) => `${i + 1}) ${s}`).join(' → ')}
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}

                {needsCommitInput(activeSelectedOpt) && (
                  <div className="git-commit-row">
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        type="text"
                        className="hud-input"
                        style={{ flex: 1 }}
                        placeholder="本次存档备注（已自动拟好，也可直接改写中文）..."
                        value={commitNoteMap[activeDiag.repoPath] ?? ''}
                        onChange={(e) =>
                          setCommitNoteMap((cur) => ({
                            ...cur,
                            [activeDiag.repoPath]: e.target.value
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="hud-btn"
                        disabled={suggestingPath === activeDiag.repoPath}
                        onClick={() => void handleRegenerateCommit(activeDiag.repoPath)}
                      >
                        {suggestingPath === activeDiag.repoPath ? '拟写中…' : '✨ 重新拟写备注'}
                      </button>
                    </div>
                  </div>
                )}

                {singleReceipt && (
                  <div className={`git-action-result ${singleReceipt.ok ? 'ok' : 'fail'}`}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>{singleReceipt.headlineZh}</div>
                    {singleReceipt.stepsLogZh.map((step, idx) => (
                      <div key={idx} style={{ fontSize: 11, opacity: 0.92 }}>
                        {step}
                      </div>
                    ))}
                  </div>
                )}

                {/* 第三步：确认执行（自动闯关跳下一待办仓） */}
                <div className="git-action-buttons" style={{ justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="hud-btn"
                      disabled={executingSingle}
                      onClick={async () => {
                        const prompt = `【单仓精细审查协助】请帮我核查仓库「${activeDiag.repoName}」（路径：${activeDiag.repoPath}，${activeDiag.categorySummaryZh}），用通俗中文给出处理结果。`
                        const res = await window.starbridge.dispatchText({
                          to: 'command',
                          text: prompt,
                          from: '星桥逐仓向导',
                          ensembleId: 'shared-git',
                          kind: 'system'
                        })
                        closeModal()
                        flashToast(res.detail ?? '已移交左侧反重力总控代为排查')
                      }}
                    >
                      ⚓ 交左侧「反重力·总控」协助
                    </button>
                    <button
                      type="button"
                      className="hud-btn"
                      disabled={executingSingle}
                      onClick={() => {
                        void window.starbridge.openRepoInDesktop(activeDiag.repoPath)
                        closeModal()
                      }}
                    >
                      🖥 查看原始逐行差异
                    </button>
                    {remainingOtherPending.length > 0 && (
                      <button
                        type="button"
                        className="hud-btn"
                        disabled={executingSingle}
                        onClick={() => {
                          setSingleReceipt(null)
                          setWizardRepoPath(remainingOtherPending[0].repoPath)
                        }}
                      >
                        ⏭ 暂跳过，看下一待办仓 ({remainingOtherPending[0].repoName.slice(0, 8)})
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    className="hud-btn primary advisor-confirm-cta"
                    disabled={executingSingle || !activeSelectedOpt}
                    onClick={() => void handleExecuteWizardStep(remainingOtherPending.length > 0)}
                  >
                    {executingSingle
                      ? '⚡ 星桥正在自动执行...'
                      : remainingOtherPending.length > 0 && activeDiag.riskLevel !== 'clean'
                        ? `✅ 确认执行本仓，并自动进入下一待办仓 (余 ${remainingOtherPending.length} 仓) ➔`
                        : '✅ 确认此方案，由星桥自动执行'}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
