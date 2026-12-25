import React, { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import type { NoiseItem } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'

const CAT_LABELS: Record<'all' | NoiseItem['category'], string> = {
  all: '全部',
  intel: '低分情报',
  boot: '启动提示',
  shortcut: '热键冲突',
  git: 'Git 提示',
  system: '系统'
}

/**
 * 对应 METR 图中的 "Not for human escalation" 降噪折叠池：
 * 集中收纳无需打断指挥官的低相关性情报、未自启工具提示与热键占用日志。
 */
export const NoiseDrawer: React.FC = () => {
  const noise = useBridgeStore((s) => s.state?.noise ?? [])
  const tier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const setNoiseOpen = useBridgeStore((s) => s.setNoiseOpen)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [cat, setCat] = useState<'all' | NoiseItem['category']>('all')
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (tier !== 'low' && panelRef.current) {
      gsap.fromTo(
        panelRef.current,
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.18, ease: 'power3.out' }
      )
    }
  }, [tier])

  const filtered = useMemo(
    () => (cat === 'all' ? noise : noise.filter((n) => n.category === cat)),
    [noise, cat]
  )

  return (
    <div ref={panelRef} className="noise-drawer">
      <div className="noise-head">
        <div>
          <strong style={{ color: 'var(--accent)' }}>🔇 降噪折叠池</strong>
          <span className="noise-sub"> · Not for human escalation ({noise.length})</span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            className="mini-btn"
            onClick={() => {
              void window.starbridge.clearNoise()
              flashToast('已清空系统与启动降噪告警')
            }}
          >
            清空告警
          </button>
          <button className="mini-btn" onClick={() => setNoiseOpen(false)}>
            关闭
          </button>
        </div>
      </div>

      <div className="noise-filters">
        {(['all', 'intel', 'boot', 'shortcut', 'git', 'system'] as const).map((k) => (
          <button
            key={k}
            className={`mini-btn ${cat === k ? 'accent' : ''}`}
            onClick={() => setCat(k)}
          >
            {CAT_LABELS[k]}
          </button>
        ))}
      </div>

      <div className="noise-list">
        {filtered.length === 0 ? (
          <div style={{ color: 'var(--muted)', padding: '14px 6px', textAlign: 'center', fontSize: 11 }}>
            当前分类暂无降噪记录。
          </div>
        ) : (
          filtered.map((item) => (
            <div key={item.id} className="noise-item">
              <div className="noise-item-top">
                <span className={`noise-badge cat-${item.category}`}>
                  {CAT_LABELS[item.category]}
                </span>
                <span className="noise-ts">{item.ts.slice(11, 19)}</span>
              </div>
              {item.url ? (
                <button
                  className="intel-title"
                  onClick={() => void window.starbridge.openPathExternal(item.url!)}
                >
                  {item.title}
                </button>
              ) : (
                <div className="noise-title">{item.title}</div>
              )}
              {item.detail && <div className="noise-detail">{item.detail}</div>}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
