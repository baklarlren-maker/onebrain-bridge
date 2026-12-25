import type { AppEntry } from '../config'
import type { DockInfo, LayoutResult, NativeSlotId } from '../../shared/types'
import { dipSlotToPhysical, type PhysicalRect } from './displays'
import { evaluateMagnetSnap, isDraggedAway } from './magnet'
import {
  animateWindowToRect,
  clearWindowOwner,
  dockWindowRect,
  enumTopLevelWindows,
  focusWindow,
  getVisibleFrameRect,
  getWindowRect,
  isLeftMouseDown,
  isWindowMaximized,
  isWindowMinimized,
  isWindowValid,
  minimizeWindow,
  raiseWindowNoActivate,
  syncChromiumD3dChild,
  type NativeWindowInfo
} from './win32'

export type SlotAttachState = 'snapped' | 'free' | 'maximized'

export interface ManagedWindow {
  slot: NativeSlotId
  hwnd: number
  pid: number
  title: string
  processName: string
  attach: SlotAttachState
  lastTarget: PhysicalRect | null
  lastScale: number
  dragging: boolean
}

export interface MagnetTickResult {
  magnetTarget: NativeSlotId | null
  snappedSlot: NativeSlotId | null
  hasMaximizedApp: boolean
  changed: boolean
}

const IGNORED_CLASSES = new Set([
  'Shell_TrayWnd',
  'Progman',
  'WorkerW',
  'Windows.UI.Core.CoreWindow',
  'ApplicationFrameWindow',
  'SysShadow',
  'tooltips_class32'
])

export function isCandidateMainWindow(win: NativeWindowInfo): boolean {
  if (!win.processName) return false
  if (IGNORED_CLASSES.has(win.className)) return false
  if (!win.minimized) {
    if (win.rect.w < 180 || win.rect.h < 120) return false
  } else {
    if (!win.title.trim()) return false
  }
  return true
}

export function matchWindowsToSlots(
  windows: NativeWindowInfo[],
  apps: Record<string, AppEntry>,
  existing: Partial<Record<NativeSlotId, number>> = {}
): Partial<Record<NativeSlotId, NativeWindowInfo>> {
  const candidates = windows.filter(isCandidateMainWindow)
  const usedHwnds = new Set<number>()
  const result: Partial<Record<NativeSlotId, NativeWindowInfo>> = {}

  const entries = Object.values(apps).sort((a, b) => (a.windowIndex ?? 0) - (b.windowIndex ?? 0))

  for (const app of entries) {
    const prevHwnd = existing[app.slot]
    if (!prevHwnd || usedHwnds.has(prevHwnd)) continue
    const names = new Set(app.processNames.map((n) => n.toLowerCase()))
    const match = candidates.find(
      (w) => w.hwnd === prevHwnd && names.has(w.processName.toLowerCase())
    )
    if (match) {
      result[app.slot] = match
      usedHwnds.add(match.hwnd)
    }
  }

  for (const app of entries) {
    if (result[app.slot]) continue
    const names = new Set(app.processNames.map((n) => n.toLowerCase()))
    const pool = candidates
      .filter((w) => !usedHwnds.has(w.hwnd) && names.has(w.processName.toLowerCase()))
      .sort((a, b) => {
        const aTitle = a.title.trim() ? 1 : 0
        const bTitle = b.title.trim() ? 1 : 0
        if (aTitle !== bTitle) return bTitle - aTitle
        if (a.minimized !== b.minimized) return a.minimized ? 1 : -1
        return b.rect.w * b.rect.h - a.rect.w * a.rect.h
      })

    if (pool.length > 0) {
      const picked = pool[0]
      result[app.slot] = picked
      usedHwnds.add(picked.hwnd)
    }
  }

  return result
}

export class DockEngine {
  private managed = new Map<NativeSlotId, ManagedWindow>()
  private shellHwnds = new Set<number>()
  private lastMouseDown = false
  private magnetTarget: NativeSlotId | null = null

  registerShellHwnd(hwnd: number): void {
    if (hwnd) this.shellHwnds.add(hwnd)
  }

  unregisterShellHwnd(hwnd: number): void {
    this.shellHwnds.delete(hwnd)
  }

  getManaged(slot: NativeSlotId): ManagedWindow | undefined {
    const m = this.managed.get(slot)
    if (m && !isWindowValid(m.hwnd)) {
      this.managed.delete(slot)
      return undefined
    }
    return m
  }

  scan(apps: Record<string, AppEntry>): Partial<Record<NativeSlotId, ManagedWindow>> {
    const existing: Partial<Record<NativeSlotId, number>> = {}
    for (const [slot, m] of this.managed.entries()) {
      if (isWindowValid(m.hwnd)) existing[slot] = m.hwnd
      else this.managed.delete(slot)
    }

    const windows = enumTopLevelWindows(this.shellHwnds)
    const matched = matchWindowsToSlots(windows, apps, existing)

    const out: Partial<Record<NativeSlotId, ManagedWindow>> = {}
    for (const [slot, win] of Object.entries(matched) as [NativeSlotId, NativeWindowInfo][]) {
      const prev = this.managed.get(slot)
      // 确保彻底解除任何旧版遗留的跨进程 Owner
      clearWindowOwner(win.hwnd)
      const entry: ManagedWindow = {
        slot,
        hwnd: win.hwnd,
        pid: win.pid,
        title: win.title,
        processName: win.processName,
        attach: prev?.hwnd === win.hwnd ? prev.attach : 'snapped',
        lastTarget: prev?.hwnd === win.hwnd ? prev.lastTarget : null,
        lastScale: prev?.hwnd === win.hwnd ? prev.lastScale : 1,
        dragging: prev?.hwnd === win.hwnd ? prev.dragging : false
      }
      this.managed.set(slot, entry)
      out[slot] = entry
    }
    return out
  }

  /**
   * 将当前布局应用到原生窗口（零 Owner、不抢用户自由拖出或最大化的窗口）。
   * force=true 时（点「重吸」或 Ctrl+Shift+R / Ctrl+Shift+Z）会把自由/最大化窗口一并平滑归位。
   */
  applyLayout(
    apps: Record<string, AppEntry>,
    shells: Array<{
      hwnd: number
      originDip: { x: number; y: number }
      scaleFactor: number
      layout: LayoutResult
    }>,
    options: { force?: boolean; suppressRaise?: boolean } = {}
  ): Partial<Record<NativeSlotId, DockInfo>> {
    const { force = false, suppressRaise = false } = options
    this.scan(apps)

    const visibleSlots = new Map<NativeSlotId, { phys: PhysicalRect; scale: number }>()
    for (const s of shells) {
      for (const [slotId, rect] of Object.entries(s.layout.slots)) {
        if (!rect) continue
        const nativeSlot = slotId as NativeSlotId
        const isNative = Object.values(apps).some((a) => a.slot === nativeSlot)
        if (!isNative) continue
        visibleSlots.set(nativeSlot, {
          phys: dipSlotToPhysical(rect, s.originDip, s.scaleFactor),
          scale: s.scaleFactor
        })
      }
    }

    const statuses: Partial<Record<NativeSlotId, DockInfo>> = {}

    for (const app of Object.values(apps)) {
      const slot = app.slot
      const target = visibleSlots.get(slot)
      const managed = this.getManaged(slot)

      if (!managed) {
        statuses[slot] = {
          status: 'missing',
          detail: app.windowIndex ? '未检测到第 2 窗口' : '应用未启动'
        }
        continue
      }

      if (target) {
        managed.lastTarget = target.phys
        managed.lastScale = target.scale
      } else {
        managed.lastTarget = null
      }

      if (force) {
        managed.attach = 'snapped'
        managed.dragging = false
      }

      // 尊重用户单独最大化或远距拖出（除非强制重吸）
      if (!force && managed.attach === 'free') {
        statuses[slot] = {
          status: 'free',
          title: managed.title,
          detail: '已自由脱壳（拖近此框自动磁吸，或点「吸回」）'
        }
        continue
      }
      if (!force && (managed.attach === 'maximized' || isWindowMaximized(managed.hwnd))) {
        managed.attach = 'maximized'
        statuses[slot] = {
          status: 'maximized',
          title: managed.title,
          detail: '原生全屏放大中（按 Ctrl+Shift+Z 或点顶部胶囊缩回星桥）'
        }
        continue
      }

      if (!target) {
        minimizeWindow(managed.hwnd)
        statuses[slot] = { status: 'hidden', title: managed.title }
        continue
      }

      const ok = dockWindowRect(managed.hwnd, target.phys, !suppressRaise)
      if (ok) {
        const actual = getVisibleFrameRect(managed.hwnd) ?? getWindowRect(managed.hwnd)
        const overflow =
          actual !== null && (actual.w > target.phys.w + 48 || actual.h > target.phys.h + 48)
        statuses[slot] = {
          status: overflow ? 'overflow' : 'docked',
          title: managed.title,
          detail: overflow ? '该软件自带较大最小宽度，可切单窗大格或双击聚焦' : undefined
        }
      } else {
        statuses[slot] = {
          status: 'missing',
          title: managed.title,
          detail: '窗口定位失败（可能软件以管理员权限运行）'
        }
      }
    }

    return statuses
  }

  /**
   * 磁吸巡检（每 150ms 调用，只读 2~4 个可见 HWND，<0.1% CPU）：
   * - 检测用户拖动离位 -> 靠近格位 120 DIP 内亮起磁力提示；松手时在半径内平滑磁吸回位，在半径外转为自由脱壳；
   * - 检测原生最大化 -> 自动切换 maximized 状态并触发顶部「缩回星桥」胶囊；用户还原时自动接回格位。
   */
  async tickMagnet(): Promise<MagnetTickResult> {
    const mouseDown = isLeftMouseDown()
    const justReleased = this.lastMouseDown && !mouseDown
    this.lastMouseDown = mouseDown

    let nextMagnetTarget: NativeSlotId | null = null
    let snappedSlot: NativeSlotId | null = null
    let hasMaximizedApp = false
    let changed = false

    for (const m of this.managed.values()) {
      if (!isWindowValid(m.hwnd) || !m.lastTarget) continue
      if (isWindowMinimized(m.hwnd)) continue

      // 1. 最大化状态检测（同时自动修复豆包等应用全屏后 D3D 渲染画布不跟随撑满的问题）
      const maxed = isWindowMaximized(m.hwnd)
      if (maxed) {
        hasMaximizedApp = true
        syncChromiumD3dChild(m.hwnd)
        if (m.attach !== 'maximized') {
          m.attach = 'maximized'
          m.dragging = false
          changed = true
        }
        continue
      } else if (m.attach === 'maximized') {
        m.attach = 'snapped'
        await animateWindowToRect(m.hwnd, m.lastTarget)
        snappedSlot = m.slot
        changed = true
        continue
      }

      // 在位正常态也静默巡检 D3D 子画布尺寸偏差（零开销、确保豆包永远严丝合缝铺满）
      if (!mouseDown && m.attach === 'snapped') {
        syncChromiumD3dChild(m.hwnd)
      }

      const actual = getVisibleFrameRect(m.hwnd) ?? getWindowRect(m.hwnd)
      if (!actual) continue

      const away = isDraggedAway(actual, m.lastTarget, m.lastScale, 20)

      if (mouseDown) {
        if (away || m.attach === 'free') {
          m.dragging = true
          const ev = evaluateMagnetSnap(m.slot, actual, m.lastTarget, m.lastScale)
          if (ev.withinRadius && away) {
            nextMagnetTarget = m.slot
          }
        }
      } else if (justReleased && m.dragging) {
        m.dragging = false
        const ev = evaluateMagnetSnap(m.slot, actual, m.lastTarget, m.lastScale)
        if (ev.withinRadius) {
          // 靠近对应框 -> 磁力平滑吸回！
          m.attach = 'snapped'
          await animateWindowToRect(m.hwnd, m.lastTarget)
          snappedSlot = m.slot
          changed = true
        } else if (away) {
          // 拖远了 -> 自动变为自由窗口，星桥不再抢夺
          if (m.attach !== 'free') {
            m.attach = 'free'
            changed = true
          }
        }
      }
    }

    if (nextMagnetTarget !== this.magnetTarget) {
      this.magnetTarget = nextMagnetTarget
      changed = true
    }

    return { magnetTarget: nextMagnetTarget, snappedSlot, hasMaximizedApp, changed }
  }

  /** 将所有当前已吸附且可见的窗口轻柔置顶于外壳之上（不抢焦点、不碰自由/最大化窗） */
  raiseSnappedVisible(): void {
    for (const m of this.managed.values()) {
      if (m.attach === 'snapped' && m.lastTarget && isWindowValid(m.hwnd) && !isWindowMinimized(m.hwnd)) {
        raiseWindowNoActivate(m.hwnd)
      }
    }
  }

  /** 将指定格位磁吸回位 */
  async snapSlotBack(slot: NativeSlotId): Promise<boolean> {
    const m = this.getManaged(slot)
    if (!m || !m.lastTarget) return false
    m.attach = 'snapped'
    m.dragging = false
    return animateWindowToRect(m.hwnd, m.lastTarget)
  }

  focusSlot(slot: NativeSlotId): boolean {
    const m = this.getManaged(slot)
    if (!m) return false
    return focusWindow(m.hwnd)
  }

  detachSlot(slot: NativeSlotId): boolean {
    const m = this.getManaged(slot)
    if (!m) return false
    m.attach = 'free'
    m.dragging = false
    clearWindowOwner(m.hwnd)
    return true
  }

  releaseAll(): void {
    for (const m of this.managed.values()) {
      if (isWindowValid(m.hwnd)) clearWindowOwner(m.hwnd)
    }
    this.managed.clear()
  }

  snapshot(): Array<{
    slot: NativeSlotId
    hwnd: number
    processName: string
    title: string
    attach: SlotAttachState
    rect: PhysicalRect | null
  }> {
    const list: Array<{
      slot: NativeSlotId
      hwnd: number
      processName: string
      title: string
      attach: SlotAttachState
      rect: PhysicalRect | null
    }> = []
    for (const m of this.managed.values()) {
      if (!isWindowValid(m.hwnd)) continue
      list.push({
        slot: m.slot,
        hwnd: m.hwnd,
        processName: m.processName,
        title: m.title,
        attach: m.attach,
        rect: getWindowRect(m.hwnd)
      })
    }
    return list
  }
}
