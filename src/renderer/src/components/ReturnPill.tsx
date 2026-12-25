import React, { useEffect } from 'react'

/**
 * 可自由拖动、贴边记忆、避让标签栏的「缩回星桥」悬浮胶囊（?pill=1）：
 * - 默认停靠工作区右下安全角，绝不挡住顶部浏览器标签栏与窗口关闭键；
 * - 左侧抓手区与外框采用 Windows 原生 -webkit-app-region: drag，60fps 丝滑拖到任意位置并自动记忆坐标；
 * - 右侧 × 可在本次放大期间临时隐藏胶囊（随时按 Ctrl+Alt+End 仍可一键缩回）。
 */
export const ReturnPill: React.FC = () => {
  useEffect(() => {
    document.documentElement.classList.add('fx-overlay-mode')
    document.body.classList.add('fx-overlay-mode')
  }, [])

  return (
    <div className="return-pill-wrap">
      <div
        className="return-pill-shell"
        title="按住左侧抓手拖动可移至屏幕任意位置（自动记忆坐标）"
      >
        <span className="return-pill-grip" aria-label="拖拽抓手">
          ⋮⋮
        </span>
        <button
          type="button"
          className="return-pill-main no-drag"
          onClick={() => void window.starbridge.restoreToBridge()}
          title="退出全屏/弹起并平滑吸回星桥 (Ctrl+Alt+End)"
        >
          <span>✦ 缩回星桥</span>
          <kbd>Ctrl+Alt+End</kbd>
        </button>
        <button
          type="button"
          className="return-pill-close no-drag"
          title="本次临时隐藏悬浮胶囊（随时可用 Ctrl+Alt+End 缩回）"
          onClick={() => void window.starbridge.dismissReturnPill()}
        >
          ×
        </button>
      </div>
    </div>
  )
}
