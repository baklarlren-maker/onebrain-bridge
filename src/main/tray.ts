// 系统托盘常驻管理器（点 ✕ 收进右下角托盘 0.1s 随时唤回，右键可彻底退出）
import { Menu, Tray, nativeImage } from 'electron'

// 16x16 冰青星桥菱形矢量图标（内置 PNG DataURL，零外部文件丢失风险）
const TRAY_ICON_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAfklEQVR4nGNgGAWjgPLAwMDA8J+BgeE/AwPDIyLV/sfiEgYGhqfEav0PxT8ZGBh+Eqv3HxL/Z2Bg+Em01v84XILDgP+MDAz/ibXjP4kGkA7IU4kX9T+Q6gYGhr8MDAx/ydT/h2wDgF78Sy4AenG01v8ZGBj+4lALcg42/wMALhQ505f0+rQAAAAASUVORK5CYII='

export interface TrayCallbacks {
  onShowBridge: () => void
  onAssembleBridge: () => void
  onToggleObservatory: () => void
  onRedockAll: () => void
  onToggleSound: () => void
  onQuit: () => void
}

export class BridgeTray {
  private tray: Tray | null = null

  init(callbacks: TrayCallbacks): void {
    if (this.tray) return
    const img = nativeImage.createFromDataURL(TRAY_ICON_PNG)
    this.tray = new Tray(img)
    this.tray.setToolTip('星桥 · OneBrain Bridge（单击唤回，Ctrl+Alt+Space）')
    this.tray.on('click', () => callbacks.onShowBridge())
    this.updateMenu(callbacks, true)
  }

  updateMenu(callbacks: TrayCallbacks, soundEnabled: boolean): void {
    if (!this.tray) return
    const menu = Menu.buildFromTemplate([
      { label: '🧲 一键启动并归位全部工具 (Ctrl+Alt+Home)', click: () => callbacks.onAssembleBridge() },
      { label: '🌌 切换深空星海观景 (Ctrl+Alt+Shift+G)', click: () => callbacks.onToggleObservatory() },
      { label: '✦ 唤回星桥舰桥 (Ctrl+Alt+Space)', click: () => callbacks.onShowBridge() },
      { label: '↻ 强制重新吸附全部窗口 (Ctrl+Alt+Shift+R)', click: () => callbacks.onRedockAll() },
      { type: 'separator' },
      {
        label: soundEnabled ? '🔇 静音科幻音效' : '🔊 开启科幻音效',
        click: () => callbacks.onToggleSound()
      },
      { type: 'separator' },
      { label: '✕ 彻底退出星桥（释放全部窗口）', click: () => callbacks.onQuit() }
    ])
    this.tray.setContextMenu(menu)
  }

  destroy(): void {
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}
