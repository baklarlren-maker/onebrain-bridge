import type { AppEntry } from '../config'
import { NATIVE_MIN_DIP } from '../../shared/layout'
import type { DockInfo, LayoutResult, MagnetPreview, NativeSlotId, ThemeId } from '../../shared/types'
import { dipSlotToPhysical, SLOT_HEADER_H, type PhysicalRect } from './displays'
import { DwmPortalManager, type PortalEntry } from './dwm-portal'
import { evaluateCrossSlotMagnet, isDraggedAway } from './magnet'
import {
  animateWindowToRect,
  applyWindowThemeFrame,
  clearWindowOwner,
  dockWindowRect,
  elevateShellAboveWindows,
  enumTopLevelWindows,
  findWindowsAboveShell,
  focusWindow,
  getVisibleFrameRect,
  getWindowMinTrackSizeDip,
  getWindowRect,
  isLeftMouseDown,
  isShellAboveAny,
  isWindowMaximized,
  isWindowMinimized,
  isWindowValid,
  resetWindowThemeFrame,
  stackBridgeLayers,
  wakeWindowPaint,
  type NativeWindowInfo
} from './win32'

export type SlotAttachState = 'snapped' | 'free' | 'maximized' | 'portal' | 'popout'

export interface ManagedWindow {
  slot: NativeSlotId
  hwnd: number
  pid: number
  title: string
  processName: string
  attach: SlotAttachState
  lastTarget: PhysicalRect | null
  popoutOrigin?: PhysicalRect | null
  lastScale: number
  dragging: boolean
  minSizeDip?: { w: number; h: number }
}

export interface MagnetTickResult {
  magnet: MagnetPreview
  snappedSlot: NativeSlotId | null
  swappedPair: [NativeSlotId, NativeSlotId] | null
  popoutReturned: NativeSlotId | null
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

/**
 * 人机工学可读舒适最小宽高（DIP）：
 * Obsidian 的 OS 硬底线仅 212×157，但在三并排 330px 窄格中原生渲染会只剩左侧文件树看不到正文与图谱；
 * 提升舒适底线至 540×240，使其在宽窗/单窗下 1:1 满血，在三并排小格下自动呈现宽幅全貌缩略视口 + 最近笔记摘要。
 */
const COMFORT_MIN_DIP: Partial<Record<NativeSlotId, { w: number; h: number }>> = {
  obsidian: { w: 540, h: 240 }
}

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

  const matchesTitleRule = (win: NativeWindowInfo, app: AppEntry): boolean => {
    if (!app.titleIncludes || app.titleIncludes.length === 0) return true
    const t = win.title.toLowerCase()
    return app.titleIncludes.some((kw) => t.includes(kw.toLowerCase()))
  }

  for (const app of entries) {
    const prevHwnd = existing[app.slot]
    if (!prevHwnd || usedHwnds.has(prevHwnd)) continue
    const names = new Set(app.processNames.map((n) => n.toLowerCase()))
    const match = candidates.find(
      (w) => w.hwnd === prevHwnd && names.has(w.processName.toLowerCase()) && matchesTitleRule(w, app)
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
      .filter((w) => !usedHwnds.has(w.hwnd) && names.has(w.processName.toLowerCase()) && matchesTitleRule(w, app))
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
  private visibleTargets = new Map<
    NativeSlotId,
    {
      phys: PhysicalRect
      scale: number
      shellHwnd: number
      shellRectDip: { x: number; y: number; w: number; h: number }
      slotRectDip: { x: number; y: number; w: number; h: number }
    }
  >()
  private portals = new DwmPortalManager()
  private shellHwnds = new Set<number>()
  private hiddenTucked = new Map<number, Set<number>>()
  private warmedPortalHwnds = new Set<number>()
  private lastPortalRequests: PortalEntry[] = []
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
        dragging: prev?.hwnd === win.hwnd ? prev.dragging : false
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
      sizeDip: { w: number; h: number }
      scaleFactor: number
      layout: LayoutResult
    }>,
    options: {
      force?: boolean
      suppressRaise?: boolean
      popoutSlot?: NativeSlotId | null
      theme?: ThemeId
    } = {}
  ): Partial<Record<NativeSlotId, DockInfo>> {
    const { force = false, suppressRaise = false, popoutSlot = null, theme = 'deep-space' } = options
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
          scale: s.scaleFactor,
          shellHwnd: s.hwnd,
          shellRectDip: { x: s.originDip.x, y: s.originDip.y, w: s.sizeDip.w, h: s.sizeDip.h },
          slotRectDip: rect
        })
      }
    }

    const statuses: Partial<Record<NativeSlotId, DockInfo>> = {}
    const portalRequests: PortalEntry[] = []
    const layersByShell = new Map<
      number,
      {
        snapped: number[]
        popout: number[]
        tucked: Array<{ hwnd: number; phys: PhysicalRect }>
      }
    >()
    const ensureShellLayer = (shellHwnd: number) => {
      let bucket = layersByShell.get(shellHwnd)
      if (!bucket) {
        bucket = { snapped: [], popout: [], tucked: [] }
        layersByShell.set(shellHwnd, bucket)
      }
      return bucket
    }
    for (const s of shells) ensureShellLayer(s.hwnd)
    this.hiddenTucked.clear()
    const primaryShell = shells[0]
    let popoutFocusHwnd = 0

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
        resetWindowThemeFrame(managed.hwnd)
        statuses[slot] = {
          status: 'free',
          title: managed.title,
          detail: '已自由脱壳（拖近任意格位自动磁吸，或点「归位星桥」）'
        }
        continue
      }
      applyWindowThemeFrame(managed.hwnd, theme)
      if (!force && (managed.attach === 'maximized' || isWindowMaximized(managed.hwnd))) {
        managed.attach = 'maximized'
        statuses[slot] = {
          status: 'maximized',
          title: managed.title,
          detail: '原生全屏放大中（按 Ctrl+Alt+End 或点悬浮胶囊缩回星桥）'
        }
        continue
      }

      if (!target) {
        // 零最小化平滑隐藏：不调用 SW_MINIMIZE（防止豆包切回时触发 600×460 渲染器锁死 & 防止 GitHub Desktop / 飞书 DWM 缩略图变白），
        // 改为收入主外壳正后方保活，且限定在外壳边界内零像素探出。
        managed.attach = 'snapped'
        if (primaryShell && !isWindowMinimized(managed.hwnd)) {
          const curRect = getWindowRect(managed.hwnd)
          const maxW = Math.max(400, Math.round((primaryShell.sizeDip.w - 40) * primaryShell.scaleFactor))
          const maxH = Math.max(300, Math.round((primaryShell.sizeDip.h - 120) * primaryShell.scaleFactor))
          const keepW = curRect ? Math.min(curRect.w, maxW) : Math.round(720 * primaryShell.scaleFactor)
          const keepH = curRect ? Math.min(curRect.h, maxH) : Math.round(480 * primaryShell.scaleFactor)
          const centerPhysX =
            Math.round(primaryShell.originDip.x * primaryShell.scaleFactor) +
            Math.max(20, Math.round((primaryShell.sizeDip.w * primaryShell.scaleFactor - keepW) / 2))
          const centerPhysY =
            Math.round((primaryShell.originDip.y + 76) * primaryShell.scaleFactor) +
            Math.max(0, Math.round(((primaryShell.sizeDip.h - 128) * primaryShell.scaleFactor - keepH) / 2))
          const tuckPhys: PhysicalRect = {
            x: centerPhysX,
            y: centerPhysY,
            w: keepW,
            h: keepH
          }
          ensureShellLayer(primaryShell.hwnd).tucked.push({ hwnd: managed.hwnd, phys: tuckPhys })
          let hset = this.hiddenTucked.get(primaryShell.hwnd)
          if (!hset) {
            hset = new Set()
            this.hiddenTucked.set(primaryShell.hwnd, hset)
          }
          hset.add(managed.hwnd)
        }
        statuses[slot] = { status: 'hidden', title: managed.title }
        continue
      }

      // 实时测量或查表获取该原生应用的 OS 最小宽高底线，并与人机工学可读底线取大值
      if (!managed.minSizeDip) {
        managed.minSizeDip =
          getWindowMinTrackSizeDip(managed.hwnd, target.scale) ?? NATIVE_MIN_DIP[slot]
      }
      const osMin = managed.minSizeDip
      const comfort = COMFORT_MIN_DIP[slot]
      const minDip = osMin
        ? {
            w: Math.max(osMin.w, comfort?.w ?? 0),
            h: Math.max(osMin.h, comfort?.h ?? 0)
          }
        : comfort
      const availDipW = target.slotRectDip.w - 2
      const availDipH = Math.max(40, target.slotRectDip.h - SLOT_HEADER_H - 1)
      const needsPortal =
        slot !== 'command' &&
        slot !== popoutSlot &&
        Boolean(minDip && (availDipW < minDip.w - 8 || availDipH < minDip.h - 8))

      if (slot === popoutSlot && minDip) {
        // Focus Accordion Isolation：严格留出顶部 34px 顶栏 + 36px 专属「↩ 缩回星桥」横幅带 & 底部 52px 安全区，
        // 彻底杜绝弹起窗口遮挡缩回键或冲出屏幕底边/右边！
        const topReserve = 74
        const botReserve = 52
        const maxPopW = Math.max(520, target.shellRectDip.w - 40)
        const maxPopH = Math.max(360, target.shellRectDip.h - topReserve - botReserve)
        const desiredW = Math.max(availDipW, (osMin?.w ?? minDip.w) + 28, slot === 'obsidian' ? 920 : 0)
        const desiredH = Math.max(availDipH, (osMin?.h ?? minDip.h) + 24, slot === 'obsidian' ? 620 : 0)
        const popW = Math.min(maxPopW, desiredW)
        const popH = Math.min(maxPopH, desiredH)
        const popX = target.shellRectDip.x + Math.round((target.shellRectDip.w - popW) / 2)
        const popY =
          target.shellRectDip.y + topReserve + Math.max(0, Math.round((maxPopH - popH) / 2))
        const popPhys: PhysicalRect = {
          x: Math.round(popX * target.scale),
          y: Math.round(popY * target.scale),
          w: Math.round(popW * target.scale),
          h: Math.round(popH * target.scale)
        }
        managed.attach = 'popout'
        managed.popoutOrigin = popPhys
        dockWindowRect(managed.hwnd, popPhys, false)
        wakeWindowPaint(managed.hwnd)
        const hPopWake = managed.hwnd
        setTimeout(() => {
          if (isWindowValid(hPopWake) && !isWindowMinimized(hPopWake)) {
            wakeWindowPaint(hPopWake)
          }
        }, 140)
        if (!suppressRaise) {
          ensureShellLayer(target.shellHwnd).popout.push(managed.hwnd)
          popoutFocusHwnd = managed.hwnd
        }
        statuses[slot] = {
          status: 'popout',
          title: managed.title,
          minSize: minDip,
          detail: '实窗聚焦交互中（点上方「↩ 缩回星桥」横幅 / Ctrl+Alt+End / Esc / 拖移即可缩回）'
        }
        continue
      }

      if (needsPortal && minDip) {
        // 约束感知自适应：原生或可读尺寸超出当前窄格 -> 将实窗以宽幅全貌尺寸藏于外壳正后方保活，
        // 并由 DWM 实时缩略图 + 缩回前抓拍的高清快照双保险呈现，绝不压成残废窗、绝不变空白框！
        const maxHostW = Math.round((target.shellRectDip.w - 16) * target.scale)
        const maxHostH = Math.round((target.shellRectDip.h - 24) * target.scale)
        const idealW = slot === 'obsidian' ? 960 : Math.max(minDip.w + 16, 680)
        const idealH = slot === 'obsidian' ? 660 : Math.max(minDip.h + 16, 480)
        const minHostW = Math.round(minDip.w * target.scale)
        const minHostH = Math.round(minDip.h * target.scale)
        const curWin = getWindowRect(managed.hwnd)
        const curSizeReusable =
          curWin !== null &&
          curWin.w >= minHostW &&
          curWin.h >= minHostH &&
          curWin.w <= maxHostW &&
          curWin.h <= maxHostH
        const hostW = curSizeReusable
          ? curWin.w
          : Math.round(Math.min(target.shellRectDip.w - 16, idealW) * target.scale)
        const hostH = curSizeReusable
          ? curWin.h
          : Math.round(Math.min(target.shellRectDip.h - 24, idealH) * target.scale)
        const tuckCenterPhysX =
          Math.round(target.shellRectDip.x * target.scale) +
          Math.max(20, Math.round((target.shellRectDip.w * target.scale - hostW) / 2))
        const tuckCenterPhysY =
          Math.round((target.shellRectDip.y + 76) * target.scale) +
          Math.max(0, Math.round(((target.shellRectDip.h - 128) * target.scale - hostH) / 2))
        const tuckPhys: PhysicalRect = {
          x: tuckCenterPhysX,
          y: tuckCenterPhysY,
          w: hostW,
          h: hostH
        }
        ensureShellLayer(target.shellHwnd).tucked.push({ hwnd: managed.hwnd, phys: tuckPhys })
        managed.attach = 'portal'

        // 首帧防白屏唤醒：新接入的后台源窗（如刚冷启动的 GitHub Desktop）延迟唤醒一次绘制并刷新 DWM 视口
        if (!this.warmedPortalHwnds.has(managed.hwnd)) {
          this.warmedPortalHwnds.add(managed.hwnd)
          const hWarm = managed.hwnd
          setTimeout(() => {
            if (!isWindowValid(hWarm) || isWindowMinimized(hWarm)) return
            wakeWindowPaint(hWarm)
            if (this.lastPortalRequests.length > 0) {
              this.portals.sync(this.lastPortalRequests, false)
            }
          }, 950)
          setTimeout(() => {
            if (!isWindowValid(hWarm) || isWindowMinimized(hWarm)) return
            wakeWindowPaint(hWarm)
            if (this.lastPortalRequests.length > 0) {
              this.portals.sync(this.lastPortalRequests, false)
            }
          }, 2400)
        }

        const insetTop = Math.min(SLOT_HEADER_H, Math.max(0, target.slotRectDip.h - 40))
        const footerH = 22
        // Chromium/Electron/WebView2 系应用（豆包 / Gemini / Obsidian / GitHub Desktop / 飞书）藏于不透明外壳后方或退居三排手风琴窄副卡时，
        // 会触发 WindowOcclusionTracker 停绘，若叠加 DWM 缩略图会盖上一层纯深灰/纯黑死帧；统一改由前端渲染高对比度实时活卡 + 有效快照！
        const isOccludedChromiumOrCompact =
          availDipW < 360 ||
          slot === 'doubao' ||
          slot === 'gemini' ||
          slot === 'obsidian' ||
          slot === 'githubDesktop' ||
          slot === 'feishuMinutes'
        if (!isOccludedChromiumOrCompact) {
          portalRequests.push({
            slot,
            destHwnd: target.shellHwnd,
            srcHwnd: managed.hwnd,
            destClientPhys: {
              x: Math.round((target.slotRectDip.x + 2) * target.scale),
              y: Math.round((target.slotRectDip.y + insetTop + 2) * target.scale),
              w: Math.max(40, Math.round((target.slotRectDip.w - 4) * target.scale)),
              h: Math.max(40, Math.round((target.slotRectDip.h - insetTop - footerH - 3) * target.scale))
            }
          })
        }
        statuses[slot] = {
          status: 'portal',
          title: managed.title,
          minSize: minDip,
          detail: `DWM 60fps 实时自适应视口（原生最小 ${minDip.w}×${minDip.h}）· 点击即可弹起实窗交互`
        }
        continue
      }

      managed.attach = 'snapped'
      const ok = dockWindowRect(managed.hwnd, target.phys, false)
      if (ok) {
        if (!suppressRaise) ensureShellLayer(target.shellHwnd).snapped.push(managed.hwnd)
        const actual = getVisibleFrameRect(managed.hwnd) ?? getWindowRect(managed.hwnd)
        const overflow =
          actual !== null && (actual.w > target.phys.w + 48 || actual.h > target.phys.h + 48)
        statuses[slot] = {
          status: overflow ? 'overflow' : 'docked',
          title: managed.title,
          minSize: minDip,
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

    // 确定性三层 Z 序链式编排（每个外壳独立成组）：
    // - 模态弹窗/浮层抽屉/演示播放打开（suppressRaise=true）时：外壳升顶，所有实窗无痕压至外壳正后方，彻底根治遮挡弹窗！
    // - 存在 popout 弹起大窗（如 GitHub Desktop）时：将背后其他原生实窗暂退至外壳后方，仅留 popout 独占干净聚焦层，杜绝四窗叠罗汉！
    for (const [shellHwnd, layer] of layersByShell.entries()) {
      if (suppressRaise) {
        const allBelow = [...layer.popout, ...layer.snapped, ...layer.tucked.map((t) => t.hwnd)]
        elevateShellAboveWindows(shellHwnd, allBelow)
      } else if (layer.popout.length > 0) {
        const isolatedTucked = [
          ...layer.snapped.map((hwnd) => ({ hwnd })),
          ...layer.tucked
        ]
        stackBridgeLayers(shellHwnd, layer.popout, isolatedTucked, true)
      } else {
        stackBridgeLayers(shellHwnd, layer.snapped, layer.tucked, true)
      }
    }
    if (!suppressRaise && popoutFocusHwnd) {
      focusWindow(popoutFocusHwnd)
    }

    // 同步全部 DWM 硬件实时缩放视口（弹窗或 popout 隔离态自动暂隐防干扰）
    this.lastPortalRequests = suppressRaise ? [] : portalRequests
    this.portals.sync(portalRequests, suppressRaise)

    return statuses
  }

  /** 返回当前最顶层可见已吸附/弹起实窗 HWND（供一键归位后合法交接前台焦点，杜绝 Windows 11 外壳视觉盖顶） */
  getTopSnappedHwnd(): number {
    let fallback = 0
    for (const m of this.managed.values()) {
      if (!isWindowValid(m.hwnd) || isWindowMinimized(m.hwnd)) continue
      if (m.attach === 'popout') return m.hwnd
      if (m.attach === 'snapped' && m.lastTarget) {
        if (m.slot === 'command') return m.hwnd
        if (!fallback) fallback = m.hwnd
      }
    }
    return fallback
  }

  /** 只读被动扫描：用于开机待命态/星海观景态，绝不挪动或改变任何外部软件位置 */
  getPassiveStatuses(apps: Record<string, AppEntry>): Partial<Record<NativeSlotId, DockInfo>> {
    const found = this.scan(apps)
    const out: Partial<Record<NativeSlotId, DockInfo>> = {}
    for (const entry of Object.values(apps)) {
      const m = found[entry.slot]
      if (m) {
        out[entry.slot] = {
          status: 'free',
          title: m.title,
          detail: '已在桌面运行（点「归位星桥」即刻吸附入位）'
        }
      } else {
        out[entry.slot] = {
          status: 'missing',
          detail: entry.windowIndex ? '未检测到第 2 窗口' : '待启动（点「归位星桥」自动启动并吸附）'
        }
      }
    }
    return out
  }

  /** 深空星海观景态：零最小化撤下 DWM 缩略图并把所有已受管原生窗压到星桥外壳正后方 */
  elevateShellOverAll(shellHwnd: number): void {
    this.portals.clearAll()
    this.lastPortalRequests = []
    const below: number[] = []
    for (const m of this.managed.values()) {
      if (isWindowValid(m.hwnd) && !isWindowMinimized(m.hwnd)) {
        below.push(m.hwnd)
      }
    }
    elevateShellAboveWindows(shellHwnd, below)
  }

  /** 隐藏到托盘或最小化时撤下 DWM 缩略图并重置拖拽/磁吸状态，防止后台幽灵吸回 */
  resetDragState(): void {
    this.portals.clearAll()
    this.lastMouseDown = false
    this.lastMagnet = { targetSlot: null, draggedSlot: null, kind: null }
    for (const m of this.managed.values()) {
      m.dragging = false
    }
  }

  getHwnd(slot: NativeSlotId): number | undefined {
    return this.getManaged(slot)?.hwnd
  }

  /**
   * 磁吸巡检（每 150ms 调用，支持归位回吸 + 跨格位互换上报 + 远距自由脱壳）。
   * 注意：不触碰 Chromium GPU 子窗口；从最大化还原时单次原子归位，彻底消除缩放卡顿。
   */
  async tickMagnet(): Promise<MagnetTickResult> {
    const mouseDown = isLeftMouseDown()
    const justReleased = this.lastMouseDown && !mouseDown
    this.lastMouseDown = mouseDown

    let nextMagnet: MagnetPreview = { targetSlot: null, draggedSlot: null, kind: null }
    let snappedSlot: NativeSlotId | null = null
    let swappedPair: [NativeSlotId, NativeSlotId] | null = null
    let popoutReturned: NativeSlotId | null = null
    let hasMaximizedApp = false
    let changed = false

    const visibleMap: Partial<Record<NativeSlotId, PhysicalRect>> = {}
    for (const [k, v] of this.visibleTargets.entries()) visibleMap[k] = v.phys

    for (const m of [...this.managed.values()]) {
      if (!isWindowValid(m.hwnd) || !m.lastTarget) continue
      if (m.attach === 'portal') continue
      if (isWindowMinimized(m.hwnd)) continue

      // 支持 popout 弹起窗（如 GitHub Desktop / 飞书）拖拽磁吸缩回：
      // 仅当窗口实际被拖离弹起原位 > 18 DIP 再松手才触发吸回，正常点击/滚动/打字绝不误触发！
      if (m.attach === 'popout') {
        const maxedPop = isWindowMaximized(m.hwnd)
        if (maxedPop) {
          hasMaximizedApp = true
          continue
        }
        const actualPop = getVisibleFrameRect(m.hwnd) ?? getWindowRect(m.hwnd)
        if (!actualPop) continue
        const origin = m.popoutOrigin ?? actualPop
        const movedPop = isDraggedAway(actualPop, origin, m.lastScale, 18)
        if (mouseDown) {
          if (movedPop) {
            m.dragging = true
            nextMagnet = { targetSlot: m.slot, draggedSlot: m.slot, kind: 'return' }
          }
        } else if (justReleased && m.dragging) {
          m.dragging = false
          popoutReturned = m.slot
          changed = true
        }
        continue
      }

      const maxed = isWindowMaximized(m.hwnd)
      if (maxed) {
        hasMaximizedApp = true
        if (m.attach !== 'maximized') {
          m.attach = 'maximized'
          m.dragging = false
          changed = true
        }
        continue
      } else if (m.attach === 'maximized') {
        m.attach = 'snapped'
        dockWindowRect(m.hwnd, m.lastTarget, true)
        snappedSlot = m.slot
        changed = true
        continue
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

    return { magnet: nextMagnet, snappedSlot, swappedPair, popoutReturned, hasMaximizedApp, changed }
  }

  raiseSnappedVisible(): void {
    const byShell = new Map<
      number,
      { snapped: number[]; popout: number[]; tucked: Array<{ hwnd: number }> }
    >()
    const ensure = (shellHwnd: number) => {
      let b = byShell.get(shellHwnd)
      if (!b) {
        b = { snapped: [], popout: [], tucked: [] }
        byShell.set(shellHwnd, b)
      }
      return b
    }

    for (const m of this.managed.values()) {
      const t = this.visibleTargets.get(m.slot)
      if (!t || !isWindowValid(m.hwnd) || isWindowMinimized(m.hwnd)) continue
      if (m.attach === 'snapped') ensure(t.shellHwnd).snapped.push(m.hwnd)
      else if (m.attach === 'popout') ensure(t.shellHwnd).popout.push(m.hwnd)
      else if (m.attach === 'portal') ensure(t.shellHwnd).tucked.push({ hwnd: m.hwnd })
    }

    for (const [shellHwnd, b] of byShell.entries()) {
      const hidden = this.hiddenTucked.get(shellHwnd)
      if (hidden) {
        for (const h of hidden) {
          if (isWindowValid(h) && !isWindowMinimized(h)) b.tucked.push({ hwnd: h })
        }
      }
      // 外壳刚被用户聚焦时已在顶端，通过链式插序让实窗自然浮于外壳之上且不抢外壳焦点
      stackBridgeLayers(shellHwnd, [...b.popout, ...b.snapped], b.tucked, false)
    }
  }

  /**
   * Z 序自愈守卫（0.05ms）：仅当星桥外壳意外盖住任意已吸附实窗时（例如在已聚焦的外壳内再次点击标签/文本框），
   * 自动将外壳精准滑回实窗正下方；若用户切去了 Chrome 等外部软件，外壳并不在实窗上方，完全零干扰。
   */
  ensureBridgeZOrder(): boolean {
    if (isLeftMouseDown()) return false
    const byShell = new Map<
      number,
      { snapped: number[]; popout: number[]; tucked: Array<{ hwnd: number }> }
    >()
    const ensure = (shellHwnd: number) => {
      let b = byShell.get(shellHwnd)
      if (!b) {
        b = { snapped: [], popout: [], tucked: [] }
        byShell.set(shellHwnd, b)
      }
      return b
    }

    for (const m of this.managed.values()) {
      const t = this.visibleTargets.get(m.slot)
      if (!t || !isWindowValid(m.hwnd) || isWindowMinimized(m.hwnd)) continue
      if (m.attach === 'snapped') ensure(t.shellHwnd).snapped.push(m.hwnd)
      else if (m.attach === 'popout') ensure(t.shellHwnd).popout.push(m.hwnd)
      else if (m.attach === 'portal') ensure(t.shellHwnd).tucked.push({ hwnd: m.hwnd })
    }

    let repaired = false
    for (const [shellHwnd, b] of byShell.entries()) {
      const hasPopout = b.popout.length > 0
      const active = hasPopout ? b.popout : b.snapped
      const hidden = this.hiddenTucked.get(shellHwnd)
      const tuckedList = hasPopout
        ? [...b.snapped.map((hwnd) => ({ hwnd })), ...b.tucked]
        : [...b.tucked]
      if (hidden) {
        for (const h of hidden) {
          if (isWindowValid(h) && !isWindowMinimized(h)) tuckedList.push({ hwnd: h })
        }
      }
      const tuckedHwnds = tuckedList.map((t) => t.hwnd)
      const shellCoveredActive = active.length > 0 && isShellAboveAny(shellHwnd, active)
      const tuckedLeakedAbove =
        tuckedHwnds.length > 0 && findWindowsAboveShell(shellHwnd, tuckedHwnds).length > 0
      if (shellCoveredActive || tuckedLeakedAbove) {
        stackBridgeLayers(shellHwnd, active, tuckedList, tuckedLeakedAbove)
        repaired = true
      }
    }
    return repaired
  }

  /** 检测当前前台 HWND 是否属于被藏于外壳后方的 portal 源窗（如用户从任务栏 / Alt+Tab / URI 外部唤起） */
  findForegroundPortalSlot(fgHwnd: number): NativeSlotId | null {
    if (!fgHwnd) return null
    for (const m of this.managed.values()) {
      if (m.hwnd === fgHwnd && isWindowValid(m.hwnd) && !isWindowMinimized(m.hwnd)) {
        if (m.attach === 'portal') return m.slot
      }
    }
    return null
  }

  /** 检测是否有任何应藏于外壳后方的 portal / hidden 源窗越界浮到了外壳上方 */
  hasLeakedTuckedAboveShell(shellHwnd: number): boolean {
    if (!shellHwnd || !isWindowValid(shellHwnd) || isWindowMinimized(shellHwnd)) return false
    const shouldBeBelow: number[] = []
    const hasPopout = [...this.managed.values()].some(
      (m) => m.attach === 'popout' && isWindowValid(m.hwnd) && !isWindowMinimized(m.hwnd)
    )
    for (const m of this.managed.values()) {
      if (!isWindowValid(m.hwnd) || isWindowMinimized(m.hwnd)) continue
      if (m.attach === 'portal' || !this.visibleTargets.has(m.slot) || (hasPopout && m.attach === 'snapped')) {
        shouldBeBelow.push(m.hwnd)
      }
    }
    return findWindowsAboveShell(shellHwnd, shouldBeBelow).length > 0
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
    // 严禁直接 SetForegroundWindow 后台 portal 或隐藏源窗，彻底杜绝将后台保活窗拽到外壳上方产生无缩回键遮挡框！
    if (m.attach === 'portal' || !this.visibleTargets.has(slot)) return false
    return focusWindow(m.hwnd)
  }

  detachSlot(slot: NativeSlotId): boolean {
    const m = this.getManaged(slot)
    if (!m) return false
    m.attach = 'free'
    m.dragging = false
    clearWindowOwner(m.hwnd)
    resetWindowThemeFrame(m.hwnd)
    return true
  }

  releaseAll(): void {
    this.portals.clearAll()
    for (const m of this.managed.values()) {
      if (isWindowValid(m.hwnd)) {
        clearWindowOwner(m.hwnd)
        resetWindowThemeFrame(m.hwnd)
      }
    }
    this.managed.clear()
  }

  snapshot(shellHwnd?: number): Array<{
    slot: NativeSlotId
    hwnd: number
    processName: string
    title: string
    attach: SlotAttachState
    rect: PhysicalRect | null
    aboveShell?: boolean
  }> {
    const allHwnds = [...this.managed.values()].filter((m) => isWindowValid(m.hwnd)).map((m) => m.hwnd)
    const aboveSet = shellHwnd ? new Set(findWindowsAboveShell(shellHwnd, allHwnds)) : null
    const list: Array<{
      slot: NativeSlotId
      hwnd: number
      processName: string
      title: string
      attach: SlotAttachState
      rect: PhysicalRect | null
      aboveShell?: boolean
    }> = []
    for (const m of this.managed.values()) {
      if (!isWindowValid(m.hwnd)) continue
      list.push({
        slot: m.slot,
        hwnd: m.hwnd,
        processName: m.processName,
        title: m.title,
        attach: m.attach,
        rect: getWindowRect(m.hwnd),
        aboveShell: aboveSet ? aboveSet.has(m.hwnd) : undefined
      })
    }
    return list
  }
}
