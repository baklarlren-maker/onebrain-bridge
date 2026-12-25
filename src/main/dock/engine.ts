import type { AppEntry } from '../config'
import type { DockInfo, LayoutResult, MagnetPreview, NativeSlotId } from '../../shared/types'
import { dipSlotToPhysical, type PhysicalRect } from './displays'
import { evaluateCrossSlotMagnet, isDraggedAway } from './magnet'
import {
  animateWindowToRect,
  clearWindowOwner,
  dockWindowRect,
  enumTopLevelWindows,
  focusWindow,
  getClientSize,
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
  lastClientKey: string
  lastD3dSyncAt: number
}

export interface MagnetTickResult {
  magnet: MagnetPreview
  snappedSlot: NativeSlotId | null
  swappedPair: [NativeSlotId, NativeSlotId] | null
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
  private visibleTargets = new Map<NativeSlotId, { phys: PhysicalRect; scale: number }>()
  private shellHwnds = new Set<number>()
  private lastMouseDown = false
  private lastMagnet: MagnetPreview = { targetSlot: null, draggedSlot: null, kind: null }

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
        dragging: prev?.hwnd === win.hwnd ? prev.dragging : false,
        lastClientKey: prev?.hwnd === win.hwnd ? prev.lastClientKey : '',
        lastD3dSyncAt: prev?.hwnd === win.hwnd ? prev.lastD3dSyncAt : 0
      }
      this.managed.set(slot, entry)
      out[slot] = entry
    }
    return out
  }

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

    this.visibleTargets.clear()
    for (const s of shells) {
      for (const [slotId, rect] of Object.entries(s.layout.slots)) {
        if (!rect) continue
        const nativeSlot = slotId as NativeSlotId
        const isNative = Object.values(apps).some((a) => a.slot === nativeSlot)
        if (!isNative) continue
        this.visibleTargets.set(nativeSlot, {
          phys: dipSlotToPhysical(rect, s.originDip, s.scaleFactor),
          scale: s.scaleFactor
        })
      }
    }

    const statuses: Partial<Record<NativeSlotId, DockInfo>> = {}

    for (const app of Object.values(apps)) {
      const slot = app.slot
      const target = this.visibleTargets.get(slot)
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

      if (!force && managed.attach === 'free') {
        statuses[slot] = {
          status: 'free',
          title: managed.title,
          detail: '已自由脱壳（拖近任意格位自动磁吸，或点「吸回」）'
        }
        continue
      }
      if (!force && (managed.attach === 'maximized' || isWindowMaximized(managed.hwnd))) {
        managed.attach = 'maximized'
        statuses[slot] = {
          status: 'maximized',
          title: managed.title,
          detail: '原生全屏放大中（按 Ctrl+Alt+Z 或点顶部胶囊缩回星桥）'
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

  /** 隐藏到托盘或最小化时重置拖拽/磁吸状态，防止后台幽灵吸回 */
  resetDragState(): void {
    this.lastMouseDown = false
    this.lastMagnet = { targetSlot: null, draggedSlot: null, kind: null }
    for (const m of this.managed.values()) {
      m.dragging = false
    }
  }

  getHwnd(slot: NativeSlotId): number | undefined {
    return this.getManaged(slot)?.hwnd
  }

  private maybeSyncD3d(m: ManagedWindow, now: number): void {
    const sz = getClientSize(m.hwnd)
    const key = sz ? `${sz.w}x${sz.h}` : ''
    if (key && key !== m.lastClientKey) {
      m.lastClientKey = key
      m.lastD3dSyncAt = now
      syncChromiumD3dChild(m.hwnd)
    } else if (now - m.lastD3dSyncAt > 2500) {
      m.lastD3dSyncAt = now
      syncChromiumD3dChild(m.hwnd)
    }
  }

  /**
   * 磁吸巡检（每 150ms 调用，支持归位回吸 + 跨格位互换上报 + 远距自由脱壳 + 节流 D3D 画布自愈）。
   * 注意：跨格互换只返回 swappedPair，由主进程交换布局槽位坐标置换表，永远保持 this.managed 以应用身份索引。
   */
  async tickMagnet(): Promise<MagnetTickResult> {
    const now = Date.now()
    const mouseDown = isLeftMouseDown()
    const justReleased = this.lastMouseDown && !mouseDown
    this.lastMouseDown = mouseDown

    let nextMagnet: MagnetPreview = { targetSlot: null, draggedSlot: null, kind: null }
    let snappedSlot: NativeSlotId | null = null
    let swappedPair: [NativeSlotId, NativeSlotId] | null = null
    let hasMaximizedApp = false
    let changed = false

    const visibleMap: Partial<Record<NativeSlotId, PhysicalRect>> = {}
    for (const [k, v] of this.visibleTargets.entries()) visibleMap[k] = v.phys

    for (const m of [...this.managed.values()]) {
      if (!isWindowValid(m.hwnd) || !m.lastTarget) continue
      if (isWindowMinimized(m.hwnd)) continue

      const maxed = isWindowMaximized(m.hwnd)
      if (maxed) {
        hasMaximizedApp = true
        this.maybeSyncD3d(m, now)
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

      if (!mouseDown && m.attach === 'snapped') {
        this.maybeSyncD3d(m, now)
      }

      const actual = getVisibleFrameRect(m.hwnd) ?? getWindowRect(m.hwnd)
      if (!actual) continue

      const away = isDraggedAway(actual, m.lastTarget, m.lastScale, 20)

      if (mouseDown) {
        if (away || m.attach === 'free') {
          m.dragging = true
          const ev = evaluateCrossSlotMagnet(m.slot, actual, visibleMap, m.lastScale, 110)
          if (ev.withinRadius && ev.slot && (away || ev.kind === 'swap')) {
            nextMagnet = { targetSlot: ev.slot, draggedSlot: m.slot, kind: ev.kind }
          }
        }
      } else if (justReleased && m.dragging) {
        m.dragging = false
        const ev = evaluateCrossSlotMagnet(m.slot, actual, visibleMap, m.lastScale, 110)
        if (ev.withinRadius && ev.slot) {
          if (ev.kind === 'swap' && ev.slot !== m.slot && visibleMap[ev.slot]) {
            m.attach = 'snapped'
            swappedPair = [m.slot, ev.slot]
            changed = true
          } else {
            m.attach = 'snapped'
            await animateWindowToRect(m.hwnd, m.lastTarget)
            snappedSlot = m.slot
            changed = true
          }
        } else if (away) {
          if (m.attach !== 'free') {
            m.attach = 'free'
            changed = true
          }
        }
      }
    }

    if (
      nextMagnet.targetSlot !== this.lastMagnet.targetSlot ||
      nextMagnet.kind !== this.lastMagnet.kind
    ) {
      this.lastMagnet = nextMagnet
      changed = true
    }

    return { magnet: nextMagnet, snappedSlot, swappedPair, hasMaximizedApp, changed }
  }

  raiseSnappedVisible(): void {
    for (const m of this.managed.values()) {
      if (m.attach === 'snapped' && m.lastTarget && isWindowValid(m.hwnd) && !isWindowMinimized(m.hwnd)) {
        raiseWindowNoActivate(m.hwnd)
      }
    }
  }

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
