import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { useBridgeStore } from '../store/useBridgeStore'

export const GitPopover: React.FC = () => {
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const tier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const setGitOpen = useBridgeStore((s) => s.setGitOpen)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (tier !== 'low' && ref.current) {
      gsap.fromTo(
        ref.current,
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.18, ease: 'power3.out' }
      )
    }
  }, [tier])

  return (
    <div ref={ref} className="git-popover">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ color: 'var(--accent)' }}>仓库状态总览（只读）</strong>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="mini-btn" onClick={() => void window.starbridge.refreshGit()}>
            刷新
          </button>
          <button className="mini-btn" onClick={() => setGitOpen(false)}>
            关闭
          </button>
        </div>
      </div>
      {repos.map((r) => (
        <div key={r.path} className="repo-card">
          <div className="repo-card-top">
            <span className="repo-name">
              {r.name} {r.branch ? `(${r.branch})` : ''}
            </span>
            <span className="repo-badges">
              ↑{r.ahead} ↓{r.behind} ✎{r.changes}
            </span>
          </div>
          <div className="repo-commit">
            {r.lastCommit ? `${r.lastCommit.hash} ${r.lastCommit.subject}` : r.error ?? ''}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              className="mini-btn"
              onClick={() => void window.starbridge.openRepoInDesktop(r.path)}
            >
              在 GitHub Desktop 打开
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
