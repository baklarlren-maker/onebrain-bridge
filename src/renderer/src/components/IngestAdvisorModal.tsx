import React, { useEffect, useState } from 'react'
import type { GuidedIngestExecResult, PlainIngestDiagnosis } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

/**
 * 全入口统一「📥 智能入库判断与顺手云端备份舱」
 * 统一承接：1) 情报/识字卡入库；2) RTX 5070 Ti Docling PDF/Word/PPT/Excel 提纯入库；
 * 3) 本地 Whisper 语音逐字稿 / 同声翻译入库；4) 内嵌网页右键划词入库；5) 底栏随时粘贴文本入库。
 * 三步说人话：① 内容提要 + 跨 8 库自动查重 → ② ★推荐存入哪个库哪个中文目录单选 → ③ 可选顺手打包备份到 GitHub 云端（零积压）！
 */
export const IngestAdvisorModal: React.FC = () => {
  const vaults = useBridgeStore((s) => s.state?.obsidianVaults ?? [])
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const draft = useBridgeStore((s) => s.ingestAdvisorDraft)
  const openIngestAdvisor = useBridgeStore((s) => s.openIngestAdvisor)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [source, setSource] = useState('星桥智能入库舱')
  const [markdownBody, setMarkdownBody] = useState('')

  const [diag, setDiag] = useState<PlainIngestDiagnosis | null>(null)
  const [selectedOptId, setSelectedOptId] = useState('save-recommended-structured')
  const [targetVaultPath, setTargetVaultPath] = useState('')
  const [autoGitSync, setAutoGitSync] = useState(true)
  const [doclingBusy, setDoclingBusy] = useState(false)
  const [ingesting, setIngesting] = useState(false)
  const [receipt, setReceipt] = useState<GuidedIngestExecResult | null>(null)

  useEffect(() => {
    if (!draft) return
    setTitle(draft.title || '')
    setUrl(draft.url || 'local://starbridge-note')
    setSource(draft.source || '星桥智能入库舱')
    setMarkdownBody(draft.markdownBody || draft.summary || '')
    setReceipt(null)
  }, [draft])

  // 当标题或正文变化时，实时刷新跨 8 库中文入库判断与推荐位置
  useEffect(() => {
    if (!draft) return
    const cleanTitle = title.trim() || '未命名知识摘录'
    let cancelled = false
    const timer = setTimeout(() => {
      void window.starbridge
        .diagnoseIngestPlain({
          title: cleanTitle,
          url: url.trim() || 'local://starbridge-note',
          summary: markdownBody.slice(0, 1800),
          categoryHint: source
        })
        .then((d) => {
          if (cancelled) return
          setDiag(d)
          const rec = d.options.find((o) => o.recommended) ?? d.options[0]
          setSelectedOptId(rec?.id ?? 'save-recommended-structured')
          setTargetVaultPath(d.recommendedVaultPath)
          setAutoGitSync(d.canAutoGitSync)
        })
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [draft, title, url, source, markdownBody])

  if (!draft) return null

  const closeModal = (): void => openIngestAdvisor(null)

  // 判断当前下拉选定的知识库是否属于某个已纳管 GitHub 仓库
  const activeVaultMatchedRepo = repos.find((r) => {
    if (!targetVaultPath) return false
    const nv = targetVaultPath.replace(/\\/g, '/').toLowerCase()
    const nr = r.path.replace(/\\/g, '/').toLowerCase()
    return nv === nr || nv.startsWith(`${nr}/`)
  })

  const handlePickDoclingFile = async (): Promise<void> => {
    if (doclingBusy) return
    setDoclingBusy(true)
    playSfx('click', sound)
    try {
      const res = await window.starbridge.pickDoclingForIngestAdvisor()
      if (res.canceled) return
      if (res.ok) {
        setTitle(res.title)
        setUrl(`local://docling/${encodeURIComponent(res.sourceFileName)}`)
        setSource(res.engine)
        setMarkdownBody(res.markdownBody)
        setReceipt(null)
        flashToast(res.detail)
      } else {
        flashToast(res.detail)
      }
    } finally {
      setDoclingBusy(false)
    }
  }

  const handleReadClipboard = async (): Promise<void> => {
    try {
      const clip = (await navigator.clipboard.readText()).trim()
      if (!clip) {
        flashToast('剪贴板当前为空，可直接在下方文本框粘贴内容或点左上选文档')
        return
      }
      const firstLine = clip.split(/\r?\n/)[0].replace(/^[#*>\-\s]+/, '').slice(0, 48)
      setTitle(firstLine || `剪贴板知识摘录_${new Date().toTimeString().slice(0, 5)}`)
      if (/^https?:\/\/\S+$/i.test(clip)) {
        setUrl(clip)
      }
      setSource('剪贴板智能摘录')
      setMarkdownBody(clip)
      setReceipt(null)
      flashToast('📋 已读取剪贴板内容并自动完成跨 8 库查重与归档位置推荐！')
    } catch {
      flashToast('请在下方输入框 Ctrl+V 粘贴需要判断入库的文字')
    }
  }

  const handleConfirmIngest = async (): Promise<void> => {
    if (!diag || ingesting || !title.trim()) return
    setIngesting(true)
    setReceipt(null)
    playSfx('click', sound)
    try {
      const res = await window.starbridge.executeGuidedIngest({
        optionId: selectedOptId,
        vaultPath: targetVaultPath || diag.recommendedVaultPath,
        title: title.trim(),
        url: url.trim() || 'local://starbridge-note',
        source,
        markdownBody: markdownBody.trim() || title.trim(),
        tags: diag.suggestedTags,
        duplicateNotePath: diag.duplicateNotePath,
        autoGitSync: Boolean(activeVaultMatchedRepo && autoGitSync)
      })
      setReceipt(res)
      flashToast(
        res.gitSyncHeadlineZh ? `${res.headlineZh} ${res.gitSyncHeadlineZh}` : res.headlineZh
      )
    } finally {
      setIngesting(false)
    }
  }

  const pickedVaultObj = vaults.find((v) => v.path === targetVaultPath)

  return (
    <div className="modal-backdrop" onClick={() => !doclingBusy && !ingesting && closeModal()}>
      <div
        className="modal-card advisor-modal advisor-wide-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="git-modal-head">
          <div>
            <strong>📥 知识与文档 · 全中文智能入库判断舱（查重体检 → 推荐落库目录 → 可选顺手同步云端）</strong>
            <div className="git-modal-sub">
              支持情报卡、PDF/Word/Excel 文档（RTX 5070 Ti Docling 提纯）、语音转写、网页划词与剪贴板统一智能判断落库
            </div>
          </div>
          <button
            type="button"
            className="hud-btn"
            disabled={doclingBusy || ingesting}
            onClick={closeModal}
          >
            关闭 (Esc)
          </button>
        </div>

        {/* 快捷导入素材栏：随时选本地 PDF/Office 文档或读剪贴板进入判断 */}
        <div className="advisor-ingest-source-bar">
          <button
            type="button"
            className="hud-btn primary"
            disabled={doclingBusy || ingesting}
            onClick={() => void handlePickDoclingFile()}
          >
            {doclingBusy
              ? '⚡ 5070Ti Docling 正在提纯文档...'
              : '📂 选本地 PDF / Word / PPT / Excel 文档解析判断'}
          </button>
          <button
            type="button"
            className="hud-btn"
            disabled={doclingBusy || ingesting}
            onClick={() => void handleReadClipboard()}
          >
            📋 读取剪贴板文本 / 链接判断入库
          </button>
          <span className="beacon-state">当前来源：{source}</span>
        </div>

        {/* 待入库标题与内容摘要预览（可按需微调） */}
        <div className="advisor-ingest-editor">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, flexShrink: 0 }}>📝 笔记标题：</span>
            <input
              type="text"
              className="hud-input"
              style={{ flex: 1 }}
              placeholder="输入或确认入库笔记标题..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <textarea
            className="hud-textarea"
            rows={4}
            placeholder="待入库正文或摘要内容（可直接粘贴任意资料、会议记录或点击上方按钮导入 PDF/Word 文档）..."
            value={markdownBody}
            onChange={(e) => setMarkdownBody(e.target.value)}
          />
        </div>

        {/* 第一步：中文内容提要 & 跨 8 库重名/同链接体检 */}
        {diag && (
          <div className="advisor-diagnosis-card">
            <div className="advisor-diag-top">
              <span className="advisor-headline">🔍 第一步：星桥内容解读与跨库防重体检</span>
              <span className={`advisor-risk-pill ${diag.duplicateFound ? 'risk-caution' : 'risk-safe'}`}>
                {diag.duplicateFound
                  ? `🟡 发现已有同源旧笔记（位于 ${diag.duplicateVaultName}）`
                  : `🟢 跨 ${vaults.length} 个 Obsidian 库查重通过 · 无重复建档`}
              </span>
            </div>
            <div className="advisor-detail-zh">{diag.contentSummaryZh}</div>
            <div className="khub-ingest-reason">{diag.reasonZh}</div>
          </div>
        )}

        {/* 第二步：目标知识库与归档方案单选 */}
        {diag && diag.options.length > 0 && (
          <div className="advisor-options-section">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap'
              }}
            >
              <div className="picker-step-label">
                👉 第二步：确认存入哪个知识库及目录（已自动匹配最契合的 ★ 推荐位置）：
              </div>
              {vaults.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>切换目标库：</span>
                  <select
                    className="hud-select"
                    value={targetVaultPath}
                    onChange={(e) => setTargetVaultPath(e.target.value)}
                  >
                    {vaults.map((v) => (
                      <option key={v.path} value={v.path}>
                        📚 {v.name}
                        {v.path === diag.recommendedVaultPath ? '（★智能匹配）' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="advisor-options-list">
              {diag.options.map((opt) => {
                const picked = selectedOptId === opt.id
                const displayTitle =
                  pickedVaultObj && pickedVaultObj.path !== diag.recommendedVaultPath
                    ? opt.titleZh.replace(diag.recommendedVaultName, pickedVaultObj.name)
                    : opt.titleZh
                return (
                  <label
                    key={opt.id}
                    className={`advisor-option-card ${picked ? 'picked' : ''}`}
                    onClick={() => setSelectedOptId(opt.id)}
                  >
                    <div className="advisor-opt-head">
                      <input
                        type="radio"
                        name="modal-ingest-opt"
                        checked={picked}
                        onChange={() => setSelectedOptId(opt.id)}
                      />
                      <span className="advisor-opt-title">{displayTitle}</span>
                      {opt.recommended && <span className="advisor-rec-badge">★ 首选推荐</span>}
                    </div>
                    <div className="advisor-opt-desc">{opt.descZh}</div>
                  </label>
                )
              })}
            </div>
          </div>
        )}

        {/* 第三步：可选顺手打包上传至所属 GitHub 云端（彻底根治入完库又积压一堆未存 Git 变更！） */}
        {activeVaultMatchedRepo && (
          <label className="advisor-auto-git-banner">
            <input
              type="checkbox"
              checked={autoGitSync}
              onChange={(e) => setAutoGitSync(e.target.checked)}
            />
            <div>
              <strong>
                ☁️ 入库写盘后，顺手自动将这篇新笔记打包备份到 GitHub 云端《{activeVaultMatchedRepo.name}》
              </strong>
              <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                强烈建议保持勾选：星桥只精准打包本次新建/更新的这篇笔记并上传云端，免去入完库底栏又冒出未同步提醒！
              </div>
            </div>
          </label>
        )}

        {receipt && (
          <div className={`git-action-result ${receipt.ok ? 'ok' : 'fail'}`}>
            <div style={{ fontWeight: 700 }}>{receipt.headlineZh}</div>
            <div style={{ fontSize: 11 }}>{receipt.detailZh}</div>
            {receipt.gitSyncHeadlineZh && (
              <div style={{ fontSize: 11, color: 'var(--accent)', marginTop: 2 }}>
                {receipt.gitSyncHeadlineZh}
              </div>
            )}
            {receipt.obsidianUri && (
              <button
                type="button"
                className="mini-btn accent"
                style={{ marginTop: 6 }}
                onClick={() => void window.starbridge.openPathExternal(receipt.obsidianUri!)}
              >
                📚 立即在 Obsidian 中打开查看这篇笔记 ↗
              </button>
            )}
          </div>
        )}

        <div className="git-action-buttons" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="hud-btn"
            disabled={ingesting || doclingBusy}
            onClick={async () => {
              const prompt = `【知识深度精修入库协助】请帮我把以下资料整理成结构清晰的中文双链 Markdown 笔记并存入「${pickedVaultObj?.name || diag?.recommendedVaultName || '第二大脑'}」：\n标题：${title}\n来源：${url}\n内容：\n${markdownBody.slice(0, 3500)}`
              const res = await window.starbridge.dispatchText({
                to: 'command',
                text: prompt,
                from: '星桥智能入库舱',
                ensembleId: 'obsidian',
                kind: 'intel'
              })
              closeModal()
              flashToast(res.detail ?? '已交由左侧反重力总控深度润色后入库')
            }}
          >
            🤖 交左侧「反重力·总控」深度润色后入库
          </button>

          <button
            type="button"
            className="hud-btn primary advisor-confirm-cta"
            disabled={ingesting || doclingBusy || !title.trim() || !diag || diag.options.length === 0}
            onClick={() => void handleConfirmIngest()}
          >
            {ingesting
              ? '⚡ 星桥正在归档并同步...'
              : activeVaultMatchedRepo && autoGitSync
                ? '✅ 确认入库，并顺手同步备份至 GitHub 云端'
                : '✅ 确认按此推荐方案归档入 Obsidian'}
          </button>
        </div>
      </div>
    </div>
  )
}
