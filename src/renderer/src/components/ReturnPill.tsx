import React, { useEffect } from 'react'

/**
 * 顶部迷你悬浮「缩回星桥」胶囊（?pill=1）：
 * 仅在原生窗口被全屏放大、或格位聚焦放大时出现，点击或按 Ctrl+Alt+Z 一键退回星桥完整网格，永不卡死。
 */
export const ReturnPill: React.FC = () => {
  useEffect(() => {
    document.documentElement.classList.add('fx-overlay-mode')
    document.body.classList.add('fx-overlay-mode')
  }, [])

  return (
    <div className="return-pill-wrap">
      <button
        className="return-pill-btn"
        onClick={() => void window.starbridge.restoreToBridge()}
        title="退出全屏/聚焦并平滑吸回星桥 (Ctrl+Alt+Z)"
      >
        <span>✦ 缩回星桥</span>
        <kbd>Ctrl+Alt+Z</kbd>
      </button>
    </div>
  )
}
