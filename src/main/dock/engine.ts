import type { AppEntry } from '../config'
import type { DockInfo, LayoutResult, NativeSlotId } from '../../shared/types'
import { dipSlotToPhysical, type PhysicalRect } from './displays'
import {
  dockWindowRect,
  enumTopLevelWindows,
  focusWindow,
  getWindowRect,
  isWindowValid,
  minimizeWindow,
  raiseAboveOwner,
  setWindowOwner,
  type NativeWindowInfo
} from './win32'

export interface ManagedWindow {
  slot: NativeSlotId
  hwnd: number
  pid: number
  title: string
  processName: string
  ownerBound: boolean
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

/** 过滤明显不是应用主窗的小浮窗 / 系统窗 */
export function isCandidateMainWindow(win: NativeWindowInfo): boolean {
  if (!win.processName) return false
  if (IGNORED_CLASSES.has(win.className)) return false
  // 最小化窗口 GetWindowRect 会返回 (-32000,-32000,160x28)，依然可能是目标主窗！
  if (!win.minimized) {
    if (win.rect.w < 180 || win.rect.h < 120) return false
  } else {
    if (!win.title.trim()) return false
  }
  return true
}

/**
 * 纯函数：把当前桌面顶层窗口匹配到配置里的原生格位。
 * 同一个 HWND 绝不重复分配给两个格位；多窗口应用按 windowIndex 分配（面积从大到小排序）。
 */
export function matchWindowsToSlots(
  windows: NativeWindowInfo[],
  apps: Record<string, AppEntry>,
  existing: Partial<Record<NativeSlotId, number>> = {}
): Partial<Record<NativeSlotId, NativeWindowInfo>> {
  const candidates = windows.filter(isCandidateMainWindow)
  const usedHwnds = new Set<number>()
  const result: Partial<Record<NativeSlotId, NativeWindowInfo>> = {}

  // 按 windowIndex 从小到大排，确保主窗口先匹配、第 2 窗口再匹配
  const entries = Object.values(apps).sort((a, b) => (a.windowIndex ?? 0) - (b.windowIndex ?? 0))

  // 第一轮：优先复用已经绑定的有效窗口，避免反复跳窗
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

  // 第二轮：为尚未匹配的格位按进程名 + 面积/标题匹配
  for (const app of entries) {
    if (result[app.slot]) continue
    const names = new Set(app.processNames.map((n) => n.toLowerCase()))
    const pool = candidates
      .filter((w) => !usedHwnds.has(w.hwnd) && names.has(w.processName.toLowerCase()))
      .sort((a, b) => {
        // 有标题优先，非最小化优先，面积大优先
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

  /** 重新扫描桌面窗口并更新绑定表 */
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
      const entry: ManagedWindow = {
        slot,
        hwnd: win.hwnd,
        pid: win.pid,
        title: win.title,
        processName: win.processName,
        ownerBound: prev?.hwnd === win.hwnd ? prev.ownerBound : false
      }
      this.managed.set(slot, entry)
      out[slot] = entry
    }
    return out
  }

  /** 将所有原生窗口按当前外壳布局吸附 / 最小化 */
  applyLayout(
    apps: Record<string, AppEntry>,
    shells: Array<{
      hwnd: number
      originDip: { x: number; y: number }
      scaleFactor: number
      layout: LayoutResult
    }>
  ): Partial<Record<NativeSlotId, DockInfo>> {
    this.scan(apps)

    // 汇总所有外壳（单屏或双屏）上需要显示的原生格位
    const visibleSlots = new Map<
      NativeSlotId,
      { phys: PhysicalRect; shellHwnd: number }
    >()
    for (const s of shells) {
      for (const [slotId, rect] of Object.entries(s.layout.slots)) {
        if (!rect) continue
        const nativeSlot = slotId as NativeSlotId
        const isNative = Object.values(apps).some((a) => a.slot === nativeSlot)
        if (!isNative) continue
        visibleSlots.set(nativeSlot, {
          phys: dipSlotToPhysical(rect, s.originDip, s.scaleFactor),
          shellHwnd: s.hwnd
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

      if (!target) {
        minimizeWindow(managed.hwnd)
        statuses[slot] = { status: 'hidden', title: managed.title }
        continue
      }

      const ok = dockWindowRect(managed.hwnd, target.phys, target.shellHwnd)
      if (ok) {
        managed.ownerBound = true
        raiseAboveOwner(managed.hwnd)
        const actual = getWindowRect(managed.hwnd)
        const overflow =
          actual !== null && (actual.w > target.phys.w + 48 || actual.h > target.phys.h + 48)
        statuses[slot] = {
          status: overflow ? 'overflow' : 'docked',
          title: managed.title,
          detail: overflow ? '应用最小尺寸略大于格位，双击标题栏可放大聚焦' : undefined
        }
      } else {
        statuses[slot] = {
          status: 'missing',
          title: managed.title,
          detail: '窗口定位失败（可能权限受限）'
        }
      }
    }

    return statuses
  }

  /** 聚焦某个格位的原生窗口 */
  focusSlot(slot: NativeSlotId): boolean {
    const m = this.getManaged(slot)
    if (!m) return false
    return focusWindow(m.hwnd)
  }

  /** 解除某个格位的 Owner 绑定（单独自由拖动） */
  detachSlot(slot: NativeSlotId): boolean {
    const m = this.getManaged(slot)
    if (!m) return false
    setWindowOwner(m.hwnd, 0)
    m.ownerBound = false
    return true
  }

  /** 退出星桥前释放所有窗口 Owner 关系，确保不连带关闭/锁死原生应用 */
  releaseAll(): void {
    for (const m of this.managed.values()) {
      if (isWindowValid(m.hwnd)) {
        setWindowOwner(m.hwnd, 0)
      }
    }
    this.managed.clear()
  }

  /** 供冒烟脚本检测所有吸附窗口的当前矩形 */
  snapshot(): Array<{
    slot: NativeSlotId
    hwnd: number
    processName: string
    title: string
    rect: PhysicalRect | null
  }> {
    const list: Array<{
      slot: NativeSlotId
      hwnd: number
      processName: string
      title: string
      rect: PhysicalRect | null
    }> = []
    for (const m of this.managed.values()) {
      if (!isWindowValid(m.hwnd)) continue
      list.push({
        slot: m.slot,
        hwnd: m.hwnd,
        processName: m.processName,
        title: m.title,
        rect: getWindowRect(m.hwnd)
      })
    }
    return list
  }
}
