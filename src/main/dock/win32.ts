// Windows user32 / dwmapi / kernel32 绑定（零跨进程 Owner，支持磁吸缓动、Win11 主题发光边框染色与精确 Z 序编排）
import path from 'node:path'
import koffi from 'koffi'
import type { ThemeId } from '../../shared/types'
import type { PhysicalRect } from './displays'

export interface NativeWindowInfo {
  hwnd: number
  pid: number
  processName: string
  exePath: string
  title: string
  className: string
  rect: PhysicalRect
  minimized: boolean
  maximized: boolean
}

const RECT = koffi.struct('RECT', {
  left: 'long',
  top: 'long',
  right: 'long',
  bottom: 'long'
})

const POINT = koffi.struct('WIN_POINT', {
  x: 'long',
  y: 'long'
})

const MINMAXINFO = koffi.struct('WIN_MINMAXINFO', {
  ptReserved: POINT,
  ptMaxSize: POINT,
  ptMaxPosition: POINT,
  ptMinTrackSize: POINT,
  ptMaxTrackSize: POINT
})

const user32 = koffi.load('user32.dll')
const kernel32 = koffi.load('kernel32.dll')
const dwmapi = koffi.load('dwmapi.dll')

const EnumWindowsProc = koffi.proto('bool __stdcall EnumWindowsProc(uintptr_t hwnd, intptr_t lParam)')

const EnumWindows = user32.func('bool __stdcall EnumWindows(EnumWindowsProc *lpEnumFunc, intptr_t lParam)')
const IsWindow = user32.func('bool __stdcall IsWindow(uintptr_t hwnd)')
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(uintptr_t hwnd)')
const IsIconic = user32.func('bool __stdcall IsIconic(uintptr_t hwnd)')
const IsZoomed = user32.func('bool __stdcall IsZoomed(uintptr_t hwnd)')
const GetAsyncKeyState = user32.func('int16_t __stdcall GetAsyncKeyState(int vKey)')
const GetForegroundWindowRaw = user32.func('uintptr_t __stdcall GetForegroundWindow()')
const GetWindowRaw = user32.func('uintptr_t __stdcall GetWindow(uintptr_t hwnd, uint32_t uCmd)')
const GetWindowTextLengthW = user32.func('int __stdcall GetWindowTextLengthW(uintptr_t hwnd)')
const GetWindowTextW = user32.func('int __stdcall GetWindowTextW(uintptr_t hwnd, _Out_ uint16_t *buf, int maxCount)')
const GetClassNameW = user32.func('int __stdcall GetClassNameW(uintptr_t hwnd, _Out_ uint16_t *buf, int maxCount)')
const GetWindowThreadProcessId = user32.func(
  'uint32_t __stdcall GetWindowThreadProcessId(uintptr_t hwnd, _Out_ uint32_t *lpdwProcessId)'
)
const GetWindowRectRaw = user32.func('bool __stdcall GetWindowRect(uintptr_t hwnd, _Out_ RECT *lpRect)')
const SetWindowPos = user32.func(
  'bool __stdcall SetWindowPos(uintptr_t hwnd, uintptr_t hwndInsertAfter, int x, int y, int cx, int cy, uint32_t uFlags)'
)
const ShowWindow = user32.func('bool __stdcall ShowWindow(uintptr_t hwnd, int nCmdShow)')
const SetForegroundWindow = user32.func('bool __stdcall SetForegroundWindow(uintptr_t hwnd)')
const BringWindowToTop = user32.func('bool __stdcall BringWindowToTop(uintptr_t hwnd)')
const GetWindowLongPtrW = user32.func('intptr_t __stdcall GetWindowLongPtrW(uintptr_t hwnd, int nIndex)')
const SetWindowLongPtrW = user32.func(
  'intptr_t __stdcall SetWindowLongPtrW(uintptr_t hwnd, int nIndex, intptr_t dwNewLong)'
)
const SendMessageTimeoutWMinMax = user32.func(
  'uintptr_t __stdcall SendMessageTimeoutW(uintptr_t hWnd, uint32_t Msg, uintptr_t wParam, _Inout_ WIN_MINMAXINFO *lParam, uint32_t fuFlags, uint32_t uTimeout, _Out_ uintptr_t *lpdwResult)'
)
const RedrawWindow = user32.func(
  'bool __stdcall RedrawWindow(uintptr_t hWnd, uintptr_t lprcUpdate, uintptr_t hrgnUpdate, uint32_t flags)'
)

const OpenProcess = kernel32.func(
  'uintptr_t __stdcall OpenProcess(uint32_t dwDesiredAccess, bool bInheritHandle, uint32_t dwProcessId)'
)
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(uintptr_t hObject)')
const QueryFullProcessImageNameW = kernel32.func(
  'bool __stdcall QueryFullProcessImageNameW(uintptr_t hProcess, uint32_t dwFlags, _Out_ uint16_t *lpExeName, _Inout_ uint32_t *lpdwSize)'
)

const DwmGetWindowAttributeRect = dwmapi.func(
  'long __stdcall DwmGetWindowAttribute(uintptr_t hwnd, uint32_t dwAttribute, _Out_ RECT *pvAttribute, uint32_t cbAttribute)'
)
const DwmGetWindowAttributeInt = dwmapi.func(
  'long __stdcall DwmGetWindowAttribute(uintptr_t hwnd, uint32_t dwAttribute, _Out_ uint32_t *pvAttribute, uint32_t cbAttribute)'
)
const DwmSetWindowAttributeInt = dwmapi.func(
  'long __stdcall DwmSetWindowAttribute(uintptr_t hwnd, uint32_t dwAttribute, const uint32_t *pvAttribute, uint32_t cbAttribute)'
)

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
const GWLP_HWNDPARENT = -8
const GWL_EXSTYLE = -20
const WS_EX_TOOLWINDOW = 0x00000080
const DWMWA_EXTENDED_FRAME_BOUNDS = 9
const DWMWA_CLOAKED = 14
const DWMWA_USE_IMMERSIVE_DARK_MODE = 20
const DWMWA_BORDER_COLOR = 34
const DWMWA_CAPTION_COLOR = 35
const DWMWA_TEXT_COLOR = 36
const DWMWA_COLOR_DEFAULT = 0xffffffff
const VK_LBUTTON = 0x01

const SW_MAXIMIZE = 3
const SW_MINIMIZE = 6
const SW_RESTORE = 9

const HWND_TOP = 0
const SWP_NOSIZE = 0x0001
const SWP_NOMOVE = 0x0002
const SWP_NOZORDER = 0x0004
const SWP_NOACTIVATE = 0x0010
const SWP_SHOWWINDOW = 0x0040

function decodeUtf16(buf: Uint16Array, len: number): string {
  if (len <= 0) return ''
  return Buffer.from(buf.buffer, buf.byteOffset, len * 2).toString('utf16le')
}

export function isLeftMouseDown(): boolean {
  return ((GetAsyncKeyState(VK_LBUTTON) as number) & 0x8000) !== 0
}

export function getForegroundHwnd(): number {
  return Number(GetForegroundWindowRaw())
}

export function getWindowProcessId(hwnd: number): number {
  if (!hwnd || !IsWindow(hwnd)) return 0
  const pidArr = [0]
  GetWindowThreadProcessId(hwnd, pidArr)
  return pidArr[0] || 0
}

export function isWindowMaximized(hwnd: number): boolean {
  return Boolean(hwnd && IsWindow(hwnd) && IsZoomed(hwnd))
}

export function isWindowMinimized(hwnd: number): boolean {
  return Boolean(hwnd && IsWindow(hwnd) && IsIconic(hwnd))
}

export function getWindowTitle(hwnd: number): string {
  const len = GetWindowTextLengthW(hwnd) as number
  if (len <= 0) return ''
  const buf = new Uint16Array(len + 1)
  const copied = GetWindowTextW(hwnd, buf, len + 1) as number
  return decodeUtf16(buf, copied)
}

export function getWindowClassName(hwnd: number): string {
  const buf = new Uint16Array(256)
  const copied = GetClassNameW(hwnd, buf, 256) as number
  return decodeUtf16(buf, copied)
}

export function getProcessExePath(pid: number): string {
  const hProc = Number(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid))
  if (!hProc) return ''
  try {
    const buf = new Uint16Array(1024)
    const size = [1024]
    const ok = QueryFullProcessImageNameW(hProc, 0, buf, size) as boolean
    if (!ok) return ''
    return decodeUtf16(buf, size[0])
  } finally {
    CloseHandle(hProc)
  }
}

export function isWindowCloaked(hwnd: number): boolean {
  const cloaked = [0]
  const hr = DwmGetWindowAttributeInt(hwnd, DWMWA_CLOAKED, cloaked, 4) as number
  return hr === 0 && cloaked[0] !== 0
}

export function getWindowRect(hwnd: number): PhysicalRect | null {
  const r = { left: 0, top: 0, right: 0, bottom: 0 }
  if (!GetWindowRectRaw(hwnd, r)) return null
  return { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top }
}

/** 获取窗口视觉可见边界（去除 Windows 10/11 透明阴影边距） */
export function getVisibleFrameRect(hwnd: number): PhysicalRect | null {
  const ext = { left: 0, top: 0, right: 0, bottom: 0 }
  const hr = DwmGetWindowAttributeRect(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, ext, 16) as number
  if (hr === 0 && ext.right > ext.left && ext.bottom > ext.top) {
    return { x: ext.left, y: ext.top, w: ext.right - ext.left, h: ext.bottom - ext.top }
  }
  return getWindowRect(hwnd)
}

export function getInvisibleBorderInsets(hwnd: number): {
  left: number
  top: number
  right: number
  bottom: number
} {
  const win = { left: 0, top: 0, right: 0, bottom: 0 }
  const ext = { left: 0, top: 0, right: 0, bottom: 0 }
  if (!GetWindowRectRaw(hwnd, win)) return { left: 0, top: 0, right: 0, bottom: 0 }
  const hr = DwmGetWindowAttributeRect(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, ext, 16) as number
  if (hr !== 0) return { left: 0, top: 0, right: 0, bottom: 0 }

  const clamp = (n: number): number => (n >= 0 && n <= 20 ? n : 0)
  return {
    left: clamp(ext.left - win.left),
    top: clamp(ext.top - win.top),
    right: clamp(win.right - ext.right),
    bottom: clamp(win.bottom - ext.bottom)
  }
}

export function isWindowValid(hwnd: number): boolean {
  return Boolean(hwnd && IsWindow(hwnd))
}

export function enumTopLevelWindows(excludeHwnds: Set<number> = new Set()): NativeWindowInfo[] {
  const hwnds: number[] = []
  const cb = koffi.register((hwnd: number | bigint) => {
    const h = Number(hwnd)
    if (!excludeHwnds.has(h) && IsWindowVisible(h)) {
      hwnds.push(h)
    }
    return true
  }, koffi.pointer(EnumWindowsProc))

  try {
    EnumWindows(cb, 0)
  } finally {
    koffi.unregister(cb)
  }

  const exeCache = new Map<number, string>()
  const results: NativeWindowInfo[] = []

  for (const hwnd of hwnds) {
    if (isWindowCloaked(hwnd)) continue
    const exStyle = Number(GetWindowLongPtrW(hwnd, GWL_EXSTYLE))
    if ((exStyle & WS_EX_TOOLWINDOW) !== 0) continue

    const pidArr = [0]
    GetWindowThreadProcessId(hwnd, pidArr)
    const pid = pidArr[0]
    if (!pid) continue

    let exePath = exeCache.get(pid)
    if (exePath === undefined) {
      exePath = getProcessExePath(pid)
      exeCache.set(pid, exePath)
    }
    const processName = exePath ? path.basename(exePath, path.extname(exePath)) : ''
    const title = getWindowTitle(hwnd)
    const className = getWindowClassName(hwnd)
    const rect = getWindowRect(hwnd) ?? { x: 0, y: 0, w: 0, h: 0 }

    results.push({
      hwnd,
      pid,
      processName,
      exePath,
      title,
      className,
      rect,
      minimized: Boolean(IsIconic(hwnd)),
      maximized: Boolean(IsZoomed(hwnd))
    })
  }

  return results
}

const WM_GETMINMAXINFO = 0x0024
const SMTO_ABORTIFHUNG = 0x0002

/** 非阻塞查询窗口真实 OS 最小宽高（DIP），超时 120ms 自动回退避免卡主进程 */
export function getWindowMinTrackSizeDip(
  hwnd: number,
  scaleFactor: number
): { w: number; h: number } | null {
  if (!isWindowValid(hwnd)) return null
  try {
    const mmi = {
      ptReserved: { x: 0, y: 0 },
      ptMaxSize: { x: 0, y: 0 },
      ptMaxPosition: { x: 0, y: 0 },
      ptMinTrackSize: { x: 0, y: 0 },
      ptMaxTrackSize: { x: 0, y: 0 }
    }
    const res = [0]
    const ok = SendMessageTimeoutWMinMax(hwnd, WM_GETMINMAXINFO, 0, mmi, SMTO_ABORTIFHUNG, 120, res)
    if (!ok) return null
    const s = Math.max(1, scaleFactor)
    const w = Math.round(mmi.ptMinTrackSize.x / s)
    const h = Math.round(mmi.ptMinTrackSize.y / s)
    if (w < 80 && h < 80) return null
    return { w, h }
  } catch {
    return null
  }
}

/**
 * 将超宽/超高原生窗无痕收入星桥外壳正后方（不最小化），
 * 使 Windows DWM 保持 60fps 实时合成画布供 DwmRegisterThumbnail 缩放渲染，同时零像素探出外壳边界。
 */
export function tuckWindowBehindShell(
  hwnd: number,
  shellHwnd: number,
  physRect: PhysicalRect
): boolean {
  if (!isWindowValid(hwnd) || !isWindowValid(shellHwnd)) return false
  if (IsIconic(hwnd) || IsZoomed(hwnd)) {
    ShowWindow(hwnd, SW_RESTORE)
  }
  const insets = getInvisibleBorderInsets(hwnd)
  const x = physRect.x - insets.left
  const y = physRect.y - insets.top
  const w = physRect.w + insets.left + insets.right
  const h = physRect.h + insets.top + insets.bottom
  return Boolean(
    SetWindowPos(hwnd, shellHwnd, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW)
  )
}

export function clearWindowOwner(hwnd: number): void {
  if (!isWindowValid(hwnd)) return
  try {
    SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, 0)
  } catch {
    // ignore UIPI
  }
}

/**
 * 零 Owner 无冲突定位（专为 Chromium/Electron DirectComposition 优化）：
 * - 严禁跨进程修改 `Intermediate D3D Window`（Chromium GPU 进程按 256px 桶自动管理，外部强改会打断重绘导致留白与卡顿）；
 * - 仅在最小化/最大化时才调用 SW_RESTORE，并通过单次原子 SetWindowPos 完成尺寸变化，彻底消除多帧 D3D 重分配卡顿；
 * - 若已在目标位置 ±3px 内则绝不重复改尺寸，仅按需置顶。
 */
export function dockWindowRect(
  hwnd: number,
  target: PhysicalRect,
  raiseToTop = true
): boolean {
  if (!isWindowValid(hwnd)) return false

  const wasTransitioning = Boolean(IsIconic(hwnd) || IsZoomed(hwnd))
  if (wasTransitioning) {
    ShowWindow(hwnd, SW_RESTORE)
  }

  const insets = getInvisibleBorderInsets(hwnd)
  const x = target.x - insets.left
  const y = target.y - insets.top
  const w = target.w + insets.left + insets.right
  const h = target.h + insets.top + insets.bottom

  const cur = getWindowRect(hwnd)
  const samePos =
    !wasTransitioning &&
    cur !== null &&
    Math.abs(cur.x - x) <= 3 &&
    Math.abs(cur.y - y) <= 3 &&
    Math.abs(cur.w - w) <= 3 &&
    Math.abs(cur.h - h) <= 3

  if (samePos) {
    if (!raiseToTop) return true
    return Boolean(
      SetWindowPos(hwnd, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
    )
  }

  const sizeUnchanged =
    !wasTransitioning &&
    cur !== null &&
    Math.abs(cur.w - w) <= 2 &&
    Math.abs(cur.h - h) <= 2

  const flags =
    SWP_NOACTIVATE |
    SWP_SHOWWINDOW |
    (raiseToTop ? 0 : SWP_NOZORDER) |
    (sizeUnchanged ? SWP_NOSIZE : 0)

  const ok = Boolean(SetWindowPos(hwnd, HWND_TOP, x, y, w, h, flags))
  if (ok && wasTransitioning) {
    // 仅在刚从最小化/最大化恢复且窗口坐标未落到位时做一次校正，绝不重复触发无谓 resize
    setTimeout(() => {
      if (!isWindowValid(hwnd) || IsIconic(hwnd) || IsZoomed(hwnd)) return
      const nowRect = getWindowRect(hwnd)
      if (
        !nowRect ||
        Math.abs(nowRect.x - x) > 6 ||
        Math.abs(nowRect.y - y) > 6 ||
        Math.abs(nowRect.w - w) > 6 ||
        Math.abs(nowRect.h - h) > 6
      ) {
        SetWindowPos(hwnd, HWND_TOP, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW | (raiseToTop ? 0 : SWP_NOZORDER))
      }
    }, 150)
  }
  return ok
}

/**
 * 零重排磁吸归位：
 * - 若尺寸一致（纯拖拽回位）：用 4 步纯平移 SWP_NOSIZE 缓动（0 DOM 重排、0 GPU 纹理重建，60fps 丝滑）；
 * - 若尺寸不同（如刚退出全屏或跨格互换）：一步原子定位，彻底杜绝连续多帧 resize 导致豆包/反重力卡顿。
 */
export async function animateWindowToRect(hwnd: number, target: PhysicalRect): Promise<boolean> {
  if (!isWindowValid(hwnd)) return false
  if (IsIconic(hwnd) || IsZoomed(hwnd)) {
    return dockWindowRect(hwnd, target, true)
  }
  const insets = getInvisibleBorderInsets(hwnd)
  const endX = target.x - insets.left
  const endY = target.y - insets.top
  const endW = target.w + insets.left + insets.right
  const endH = target.h + insets.top + insets.bottom

  const start = getWindowRect(hwnd)
  if (!start) return dockWindowRect(hwnd, target, true)

  const sameSize = Math.abs(start.w - endW) <= 8 && Math.abs(start.h - endH) <= 8
  if (!sameSize) {
    return dockWindowRect(hwnd, target, true)
  }

  // 纯平移 SWP_NOSIZE：零重排、零 D3D 重建，丝滑磁吸回位
  const steps = 4
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const ease = 1 - Math.pow(1 - t, 3)
    const cx = Math.round(start.x + (endX - start.x) * ease)
    const cy = Math.round(start.y + (endY - start.y) * ease)
    SetWindowPos(hwnd, HWND_TOP, cx, cy, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
    if (i < steps) await new Promise((r) => setTimeout(r, 12))
  }
  if (Math.abs(start.w - endW) > 2 || Math.abs(start.h - endH) > 2) {
    SetWindowPos(hwnd, HWND_TOP, endX, endY, endW, endH, SWP_NOACTIVATE | SWP_SHOWWINDOW)
  }
  return true
}

export function raiseWindowNoActivate(hwnd: number): boolean {
  if (!isWindowValid(hwnd) || IsIconic(hwnd)) return false
  return Boolean(
    SetWindowPos(hwnd, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
  )
}

/** 保持后台 DWM 源窗紧贴外壳正后方（不改尺寸、不抢焦点） */
export function keepWindowBehindShell(hwnd: number, shellHwnd: number): boolean {
  if (!isWindowValid(hwnd) || !isWindowValid(shellHwnd) || IsIconic(hwnd)) return false
  return Boolean(
    SetWindowPos(hwnd, shellHwnd, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
  )
}

const GW_HWNDNEXT = 2
const GW_HWNDPREV = 3

/** 检查外壳当前是否压在了任意已吸附实窗上方（O(N) 极轻检查，Chrome 在最顶时返回 false 绝不抢焦） */
export function isShellAboveAny(shellHwnd: number, targetHwnds: number[]): boolean {
  if (!isWindowValid(shellHwnd) || IsIconic(shellHwnd) || targetHwnds.length === 0) return false
  const wanted = new Set(targetHwnds.filter((h) => h && h !== shellHwnd && isWindowValid(h) && !IsIconic(h)))
  if (wanted.size === 0) return false
  let cur = Number(GetWindowRaw(shellHwnd, GW_HWNDNEXT))
  let guard = 0
  while (cur && guard++ < 160) {
    if (wanted.has(cur)) return true
    cur = Number(GetWindowRaw(cur, GW_HWNDNEXT))
  }
  return false
}

/** 检查是否有任何应藏于星桥外壳后方的后台源窗（portal / hidden）意外越界浮到了外壳上方 */
export function findWindowsAboveShell(shellHwnd: number, targetHwnds: number[]): number[] {
  if (!isWindowValid(shellHwnd) || IsIconic(shellHwnd) || targetHwnds.length === 0) return []
  const wanted = new Set(targetHwnds.filter((h) => h && h !== shellHwnd && isWindowValid(h) && !IsIconic(h)))
  if (wanted.size === 0) return []
  const above: number[] = []
  let cur = Number(GetWindowRaw(shellHwnd, GW_HWNDPREV))
  let guard = 0
  while (cur && guard++ < 220) {
    if (wanted.has(cur)) above.push(cur)
    cur = Number(GetWindowRaw(cur, GW_HWNDPREV))
  }
  return above
}

/**
 * 确定性三层 Z 序链式编排（零焦点抢夺、零跨进程 HWND_TOP 越权拦截）：
 * Windows 11 禁止非置顶他进程窗口以 SWP_NOACTIVATE 越过当前前景外壳(shellHwnd)，但完全允许插入其正下方并让外壳自我下移一位：
 * 1. 可选将 shellHwnd 锚定到顶端；
 * 2. 依次将所有 popout/snapped 实窗通过 SetWindowPos(h, prev) 紧贴串联在 shellHwnd 正下方（全部稳压 Chrome 等无关窗）；
 * 3. 若至少有一个实窗串联成功，仅将 shellHwnd 自身精准下移到链路末端最后一个实窗的正下方（外壳不失焦、不盖实窗、稳压 Chrome）；
 * 4. 将所有后台 DWM 源窗紧贴串联在 shellHwnd 正后方（保活 60fps 且零像素探出）。
 */
export function stackBridgeLayers(
  shellHwnd: number,
  snappedHwnds: number[],
  tuckedPortals: Array<{ hwnd: number; phys?: PhysicalRect }>,
  raiseShellFirst = true
): void {
  if (!isWindowValid(shellHwnd) || IsIconic(shellHwnd)) return
  if (raiseShellFirst) {
    raiseWindowNoActivate(shellHwnd)
  }

  let prev = shellHwnd
  for (const h of snappedHwnds) {
    if (!isWindowValid(h) || IsIconic(h) || h === shellHwnd) continue
    const ok = Boolean(
      SetWindowPos(h, prev, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
    )
    if (ok) prev = h
  }

  if (prev !== shellHwnd) {
    SetWindowPos(shellHwnd, prev, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
  }

  let tuckPrev = shellHwnd
  for (const tp of tuckedPortals) {
    if (!isWindowValid(tp.hwnd) || tp.hwnd === shellHwnd) continue
    const ok = tp.phys
      ? tuckWindowBehindShell(tp.hwnd, tuckPrev, tp.phys)
      : keepWindowBehindShell(tp.hwnd, tuckPrev)
    if (ok) tuckPrev = tp.hwnd
  }
}

/**
 * 浮层/抽屉/演示播放器升顶编排（根治原生窗口压死星桥弹窗与侧栏浮层抽屉）：
 * 将星桥外壳提到顶端，并把所有已吸附/弹起/后台实窗无痕压到外壳正后方（绝不最小化、绝不改尺寸）。
 */
export function elevateShellAboveWindows(shellHwnd: number, belowHwnds: number[]): void {
  if (!isWindowValid(shellHwnd) || IsIconic(shellHwnd)) return
  raiseWindowNoActivate(shellHwnd)
  let prev = shellHwnd
  for (const h of belowHwnds) {
    if (!isWindowValid(h) || IsIconic(h) || h === shellHwnd) continue
    const ok = keepWindowBehindShell(h, prev)
    if (ok) prev = h
  }
}

/** 唤醒冷启动后台 Chromium/Electron 源窗的首帧 D3D/GPU 绘制，防止 DWM 视口停留在纯白首帧 */
export function wakeWindowPaint(hwnd: number): void {
  if (!isWindowValid(hwnd) || IsIconic(hwnd)) return
  try {
    // RDW_INVALIDATE(0x0001) | RDW_UPDATENOW(0x0100) | RDW_ALLCHILDREN(0x0080)
    RedrawWindow(hwnd, 0, 0, 0x0181)
  } catch {
    // ignore
  }
}

export function minimizeWindow(hwnd: number): boolean {
  if (!isWindowValid(hwnd)) return false
  if (IsIconic(hwnd)) return true
  return Boolean(ShowWindow(hwnd, SW_MINIMIZE))
}

export function focusWindow(hwnd: number): boolean {
  if (!isWindowValid(hwnd)) return false
  if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE)
  BringWindowToTop(hwnd)
  return Boolean(SetForegroundWindow(hwnd))
}

export function restoreWindowRaw(
  hwnd: number,
  rect: PhysicalRect,
  wasMaximized: boolean
): boolean {
  if (!isWindowValid(hwnd)) return false
  clearWindowOwner(hwnd)
  ShowWindow(hwnd, SW_RESTORE)
  SetWindowPos(hwnd, HWND_TOP, rect.x, rect.y, rect.w, rect.h, SWP_NOACTIVATE | SWP_NOZORDER)
  if (wasMaximized) ShowWindow(hwnd, SW_MAXIMIZE)
  return true
}

export function getWindowState(hwnd: number): { rect: PhysicalRect | null; maximized: boolean } {
  return {
    rect: getWindowRect(hwnd),
    maximized: Boolean(hwnd && IsZoomed(hwnd))
  }
}

export function hwndFromBuffer(buf: Buffer): number {
  if (buf.length >= 8) return Number(buf.readBigUInt64LE(0))
  return buf.readUInt32LE(0)
}

/** Windows COLORREF 编码：0x00BBGGRR */
const THEME_DWM_COLORS: Record<ThemeId, { border: number; caption: number; text: number }> = {
  'deep-space': {
    border: 0x00f8bd38, // #38bdf8 冰青微光
    caption: 0x00281408, // #081428 深空暗蓝
    text: 0x00fff1e2 // #e2f1ff
  },
  'cyber-mech': {
    border: 0x00a0f500, // #00f5a0 荧光量子绿
    caption: 0x0013150c, // #0c1513 枪铁钛灰黑
    text: 0x00f2ffe6 // #e6fff2
  },
  'mars-outpost': {
    border: 0x003c92fb, // #fb923c 猛禽尾焰橙
    caption: 0x000c1122, // #22110c 赤铁矿暗红
    text: 0x00e6f2ff // #fff2e6
  }
}

const appliedHwndThemes = new Map<number, ThemeId>()

/**
 * 为已吸附的外部 Win32 原生窗口注入 Windows 11 沉浸式深色标题栏与主题色发光边框（0 侵入，脱壳/退出自动还原）。
 */
export function applyWindowThemeFrame(hwnd: number, theme: ThemeId): void {
  if (!isWindowValid(hwnd)) return
  if (appliedHwndThemes.get(hwnd) === theme) return
  appliedHwndThemes.set(hwnd, theme)
  const palette = THEME_DWM_COLORS[theme] ?? THEME_DWM_COLORS['deep-space']
  try {
    DwmSetWindowAttributeInt(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, [1], 4)
    DwmSetWindowAttributeInt(hwnd, DWMWA_BORDER_COLOR, [palette.border], 4)
    DwmSetWindowAttributeInt(hwnd, DWMWA_CAPTION_COLOR, [palette.caption], 4)
    DwmSetWindowAttributeInt(hwnd, DWMWA_TEXT_COLOR, [palette.text], 4)
  } catch {
    // Windows 10 旧版本不支持 34~36 属性时静默降级
  }
}

export function resetWindowThemeFrame(hwnd: number): void {
  appliedHwndThemes.delete(hwnd)
  if (!isWindowValid(hwnd)) return
  try {
    DwmSetWindowAttributeInt(hwnd, DWMWA_BORDER_COLOR, [DWMWA_COLOR_DEFAULT], 4)
    DwmSetWindowAttributeInt(hwnd, DWMWA_CAPTION_COLOR, [DWMWA_COLOR_DEFAULT], 4)
    DwmSetWindowAttributeInt(hwnd, DWMWA_TEXT_COLOR, [DWMWA_COLOR_DEFAULT], 4)
  } catch {
    // ignore
  }
}
