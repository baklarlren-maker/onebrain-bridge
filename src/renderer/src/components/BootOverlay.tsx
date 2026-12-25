import React from 'react'
import { useBridgeStore } from '../store/useBridgeStore'

export const BootOverlay: React.FC = () => {
  const boot = useBridgeStore((s) => s.state?.boot ?? [])
  const tagline = useBridgeStore((s) => s.state?.tagline ?? '')

  return (
    <div className="boot-overlay">
      <div className="boot-card">
        <div className="boot-title">✦ 星桥 ONE-BRAIN BRIDGE · 点火自检</div>
        <div className="boot-sub">{tagline}</div>
        <div className="boot-list">
          {boot.map((item) => {
            const led =
              item.status === 'ok'
                ? 'ok'
                : item.status === 'warn'
                  ? 'warn'
                  : item.status === 'fail'
                    ? 'fail'
                    : 'info'
            return (
              <div key={item.id} className="boot-row">
                <div className="boot-row-left">
                  <span className={`led ${led}`} />
                  <span>{item.label}</span>
                </div>
                <span className="boot-detail">{item.detail ?? item.status}</span>
              </div>
            )
          })}
        </div>
        <div className="boot-actions">
          <button className="hud-btn primary" onClick={() => void window.starbridge.dismissBoot()}>
            跳过等待，直接进入舰桥
          </button>
        </div>
      </div>
    </div>
  )
}
