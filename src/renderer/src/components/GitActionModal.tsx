import React, { useMemo, useState } from 'react'
import type { GitRepoActionKind } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

/**
 * 智能体顶栏 Git 提醒点击后的专属确认操作面板（联通 GitHub Desktop + 安全受控 Fetch/Pull/Commit/Push）
 */
export const GitActionModal: React.FC = () => {
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const repoPath = useBridgeStore((s) => s.gitModalRepoPath)
  const setRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [commitMsg, setCommitMsg] = useState('')
  const [busyAction, setBusyAction] = useState<GitRepoActionKind | null>(null)
  const [lastResult, setLastResult] = useState<{ ok: boolean; detail: string } | null>(null)

  const activeRepo = useMemo(() => {
    if (!repoPath) return null
    return (
      repos.find((r) => r.path.toLowerCase() === repoPath.toLowerCase()) ??
      repos[0] ??
      null
    )
  }, [repos, repoPath])

  if (!repoPath || !activeRepo) return null

  const runAction = async (action: GitRepoActionKind): Promise<void> => {
    if (busyAction) return
    setBusyAction(action)
    setLastResult(null)
    playSfx('click', sound)
    try {
      const msg =
        action === 'commit'
          ? commitMsg.trim() || `chore: sync ${activeRepo.name} workspace updates`
          : undefined
      const res = await window.starbridge.gitRepoAction(activeRepo.path, action, msg)
      setLastResult({ ok: res.ok, detail: res.detail })
      flashToast(res.detail)
      if (res.ok && action === 'commit') setCommitMsg('')
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => setRepoPath(null)}>
      <div className="modal-card git-action-modal" onClick={(e) => e.stopPropagation()}>
        <div className="git-modal-head">
          <div>
            <strong>🔀 仓库同步确认面板（联通 GitHub Desktop）</strong>
            <div className="git-modal-sub">所有 Commit / Pull / Push 均经你二次确认后执行，提交前自动运行零泄露核验</div>
          </div>
          <button className="hud-btn" onClick={() => setRepoPath(null)}>
            关闭 (Esc)
          </button>
        </div>

        {/* 快速切换仓库胶囊 */}
        <div className="git-repo-tabs">
          {repos.map((r) => {
            const hasTodo = r.changes > 0 || r.ahead > 0 || r.behind > 0
            const active = r.path.toLowerCase() === activeRepo.path.toLowerCase()
            return (
              <button
                key={r.path}
                className={`mini-btn ${active ? 'accent' : ''}`}
                onClick={() => {
                  setRepoPath(r.path)
                  setLastResult(null)
                }}
              >
                {r.name}
                {hasTodo ? ` (✎${r.changes} ↑${r.ahead} ↓${r.behind})` : ' ✓'}
              </button>
            )
          })}
        </div>

        {/* 当前仓库实况 */}
        <div className="git-repo-summary-box">
          <div className="git-repo-title-row">
            <span className="repo-name">{activeRepo.name}</span>
            <span className="ticker-badge">{activeRepo.branch ?? 'detached'}</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
              {activeRepo.path}
            </span>
          </div>
          <div className="git-stat-pills">
            <span className={`git-stat-chip ${activeRepo.changes > 0 ? 'warn' : ''}`}>
              ✎ 待 Commit：{activeRepo.changes}
            </span>
            <span className={`git-stat-chip ${activeRepo.ahead > 0 ? 'info' : ''}`}>
              ⬆ 待 Push：{activeRepo.ahead}
            </span>
            <span className={`git-stat-chip ${activeRepo.behind > 0 ? 'danger' : ''}`}>
              ⬇ 待 Pull：{activeRepo.behind}
            </span>
            <span className={`git-stat-chip ${activeRepo.needsFetch ? 'warn' : ''}`}>
              ↻ Fetch：{activeRepo.needsFetch ? '建议检测远端' : '近期已检测'}
            </span>
          </div>
          {activeRepo.lastCommit && (
            <div className="git-last-commit">
              最近提交：<code>{activeRepo.lastCommit.hash}</code> {activeRepo.lastCommit.subject} ({activeRepo.lastCommit.date.slice(0, 16)})
            </div>
          )}
        </div>

        {/* 变更文件列表 */}
        {activeRepo.changedFiles && activeRepo.changedFiles.length > 0 && (
          <div className="git-files-box">
            <div className="git-files-title">待提交改动文件（前 {activeRepo.changedFiles.length} 项）</div>
            <ul className="git-files-list">
              {activeRepo.changedFiles.map((f) => (
                <li key={f} className="mono">
                  {f}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Commit 说明输入框 */}
        {activeRepo.changes > 0 && (
          <div className="git-commit-row">
            <input
              type="text"
              className="hud-input"
              placeholder={`输入 Commit 提交说明（留空将用默认摘要 sync ${activeRepo.name}）...`}
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
            />
          </div>
        )}

        {lastResult && (
          <div className={`git-action-result ${lastResult.ok ? 'ok' : 'fail'}`}>
            {lastResult.detail}
          </div>
        )}

        {/* 一键确认操作按钮组 */}
        <div className="git-action-buttons">
          <button
            className="hud-btn primary"
            disabled={busyAction !== null}
            onClick={() => void runAction('open-desktop')}
          >
            🖥 在 GitHub Desktop 打开此仓
          </button>
          <button
            className="hud-btn"
            disabled={busyAction !== null}
            onClick={() => void runAction('fetch')}
          >
            {busyAction === 'fetch' ? '检测中...' : '↻ 确认 Fetch'}
          </button>
          <button
            className="hud-btn"
            disabled={busyAction !== null || activeRepo.changes > 0}
            title={activeRepo.changes > 0 ? '存在未提交改动，请先 Commit 或在 GitHub Desktop 暂存' : '安全执行 git pull --ff-only'}
            onClick={() => void runAction('pull')}
          >
            {busyAction === 'pull' ? '拉取中...' : `⬇ 确认 Pull${activeRepo.behind > 0 ? ` (${activeRepo.behind})` : ''}`}
          </button>
          <button
            className="hud-btn"
            disabled={busyAction !== null || activeRepo.changes === 0}
            onClick={() => void runAction('commit')}
          >
            {busyAction === 'commit' ? '提交中...' : `📝 确认 Commit (${activeRepo.changes})`}
          </button>
          <button
            className={`hud-btn ${activeRepo.ahead > 0 ? 'primary' : ''}`}
            disabled={busyAction !== null || activeRepo.ahead === 0}
            onClick={() => void runAction('push')}
          >
            {busyAction === 'push' ? '推送中...' : `⬆ 确认 Push (${activeRepo.ahead})`}
          </button>
          <button
            className="hud-btn"
            disabled={busyAction !== null}
            onClick={async () => {
              const prompt = `【仓库同步核查】请检查【${activeRepo.name}】（路径：${activeRepo.path}，分支：${activeRepo.branch ?? '?'}，待提交 ${activeRepo.changes}、待推 ${activeRepo.ahead}、待拉 ${activeRepo.behind}）的改动内容，先做公开仓零泄露检查，再给出精确 Commit 信息与是否可 Push 结论。`
              setRepoPath(null)
              const res = await window.starbridge.dispatchText({
                to: 'command',
                text: prompt,
                from: `${activeRepo.name} · Git`,
                ensembleId: 'shared-git',
                kind: 'review'
              })
              flashToast(res.detail ?? '已派给主 Agent 审查 Diff')
            }}
          >
            🤖 交主 Agent 审查
          </button>
        </div>
      </div>
    </div>
  )
}
