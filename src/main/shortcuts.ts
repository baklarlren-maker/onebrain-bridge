// 零撞车全局快捷键管理器（采用 Ctrl+Alt 组合，绝不劫持 Chrome/飞书/反重力/Obsidian 的 Ctrl+1~4）
import { globalShortcut } from 'electron'
import type { DeckId } from '../shared/types'

export interface ShortcutHandlers {
  onDeck: (d: DeckId) => void
  onStageIndex: (idx: number) => void
  onRedockAll: () => void
  onAssembleBridge: () => void
  onRestoreToBridge: () => void
  onToggleObservatory: () => void
  onToggleBridgeVisibility: () => void
}

export interface ShortcutRegisterReport {
  registered: string[]
  conflicts: string[]
}

export function registerBridgeShortcuts(handlers: ShortcutHandlers): ShortcutRegisterReport {
  globalShortcut.unregisterAll()
  const registered: string[] = []
  const conflicts: string[] = []

  const bind = (accel: string, fn: () => void): void => {
    try {
      const ok = globalShortcut.register(accel, fn)
      if (ok) registered.push(accel)
      else conflicts.push(accel)
    } catch {
      conflicts.push(accel)
    }
  }

  for (const d of [1, 2, 3, 4] as DeckId[]) {
    bind(`CommandOrControl+Alt+${d}`, () => handlers.onDeck(d))
    bind(`Alt+Shift+${d}`, () => handlers.onStageIndex(d - 1))
  }
  bind('Alt+Shift+5', () => handlers.onStageIndex(4))

  // 严禁使用 Ctrl+Alt+Z（被中文 Windows 腾讯 QQ 默认抢占），全面切换至零冲突 Ctrl+Alt+End
  bind('CommandOrControl+Alt+End', () => handlers.onRestoreToBridge())
  bind('CommandOrControl+Alt+Home', () => handlers.onAssembleBridge())
  bind('CommandOrControl+Alt+Shift+G', () => handlers.onToggleObservatory())
  bind('CommandOrControl+Alt+Shift+R', () => handlers.onRedockAll())
  bind('CommandOrControl+Alt+Space', () => handlers.onToggleBridgeVisibility())

  return { registered, conflicts }
}

export function unregisterBridgeShortcuts(): void {
  globalShortcut.unregisterAll()
}
