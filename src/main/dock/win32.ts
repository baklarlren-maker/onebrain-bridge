// Windows user32 / dwmapi / kernel32 绑定（零跨进程 Owner，支持磁吸缓动与精确 Z 序编排）
import path from 'node:path'
import koffi from 'koffi'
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

const user32 = koffi.load('user32.dll')
const kernel32 = koffi.load('kernel32.dll')
const dwmapi = koffi.load('dwmapi.dll')

const EnumWindowsProc = koffi.proto('bool __stdcall EnumWindowsProc(uintptr_t hwnd, intptr_t lParam)')

const EnumWindows = user32.func('bool __stdcall EnumWindows(EnumWindowsProc *lpEnumFunc, intptr_t lParam)')
const EnumChildWindows = user32.func(
  'bool __stdcall EnumChildWindows(uintptr_t hWndParent, EnumWindowsProc *lpEnumFunc, intptr_t lParam)'
)
const GetClientRectRaw = user32.func('bool __stdcall GetClientRect(uintptr_t hwnd, _Out_ RECT *lpRect)')
const IsWindow = user32.func('bool __stdcall IsWindow(uintptr_t hwnd)')
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(uintptr_t hwnd)')
const IsIconic = user32.func('bool __stdcall IsIconic(uintptr_t hwnd)')
const IsZoomed = user32.func('bool __stdcall IsZoomed(uintptr_t hwnd)')
const GetAsyncKeyState = user32.func('int16_t __stdcall GetAsyncKeyState(int vKey)')
const GetForegroundWindowRaw = user32.func('uintptr_t __stdcall GetForegroundWindow()')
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

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
const GWLP_HWNDPARENT = -8
const GWL_EXSTYLE = -20
const WS_EX_TOOLWINDOW = 0x00000080
const DWMWA_EXTENDED_FRAME_BOUNDS = 9
const DWMWA_CLOAKED = 14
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

export function clearWindowOwner(hwnd: number): void {
  if (!isWindowValid(hwnd)) return
  try {
    SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, 0)
  } catch {
    // ignore UIPI
  }
}

/**
 * 零 Owner 无冲突定位：
 * - 不绑定跨进程 GWLP_HWNDPARENT（彻底消除最大化卡死、焦点跳屏、单独启动冲突）；
 * - 仅在最小化/最大化时才调用 SW_RESTORE，消除无谓重绘闪烁；
 * - 若已在目标位置 ±3px 内则不重复搬动，只按需置顶于外壳之上。
 */
/**
 * 修复豆包等 Chromium/CEF 客户端被外部调整大小或最大化后，
 * GPU 子窗口 `Intermediate D3D Window` 卡在旧尺寸（导致右下大片空白）的 Win32 顽疾。
 * 仅在子窗口与客户区宽高偏差 > 4px 时才同步，正常软件零干预。
 */
let d3dCollectBuf: number[] | null = null
const d3dChildEnumCb = koffi.register((child: number | bigint) => {
  if (d3dCollectBuf) d3dCollectBuf.push(Number(child))
  return true
}, koffi.pointer(EnumWindowsProc))

export function getClientSize(hwnd: number): { w: number; h: number } | null {
  if (!isWindowValid(hwnd) || IsIconic(hwnd)) return null
  const client = { left: 0, top: 0, right: 0, bottom: 0 }
  if (!GetClientRectRaw(hwnd, client)) return null
  return { w: client.right - client.left, h: client.bottom - client.top }
}

export function syncChromiumD3dChild(hwnd: number): boolean {
  const sz = getClientSize(hwnd)
  if (!sz || sz.w < 100 || sz.h < 100) return false
  const cw = sz.w
  const ch = sz.h

  let fixed = false
  const children: number[] = []
  d3dCollectBuf = children
  try {
    EnumChildWindows(hwnd, d3dChildEnumCb, 0)
  } finally {
    d3dCollectBuf = null
  }

  for (const chHwnd of children) {
    const cls = getWindowClassName(chHwnd)
    if (cls !== 'Intermediate D3D Window') continue
    const r = getWindowRect(chHwnd)
    if (!r) continue
    if (Math.abs(r.w - cw) > 4 || Math.abs(r.h - ch) > 4) {
      SetWindowPos(chHwnd, 0, 0, 0, cw, ch, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE)
      fixed = true
    }
  }
  return fixed
}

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
    syncChromiumD3dChild(hwnd)
    if (!raiseToTop) return true
    return Boolean(
      SetWindowPos(hwnd, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
    )
  }

  const flags = SWP_NOACTIVATE | SWP_SHOWWINDOW | (raiseToTop ? 0 : SWP_NOZORDER)
  const ok = Boolean(SetWindowPos(hwnd, HWND_TOP, x, y, w, h, flags))
  if (ok) {
    syncChromiumD3dChild(hwnd)
    setTimeout(() => {
      if (wasTransitioning && isWindowValid(hwnd) && !IsIconic(hwnd)) {
        SetWindowPos(hwnd, HWND_TOP, x, y, w, h, flags)
      }
      syncChromiumD3dChild(hwnd)
    }, 120)
  }
  return ok
}

/** 磁吸平滑归位：6 步三次缓出（~96ms），让拖回格位附近松手时有真实磁力吸入感 */
export async function animateWindowToRect(hwnd: number, target: PhysicalRect): Promise<boolean> {
  if (!isWindowValid(hwnd)) return false
  if (IsIconic(hwnd) || IsZoomed(hwnd)) {
    ShowWindow(hwnd, SW_RESTORE)
  }
  const insets = getInvisibleBorderInsets(hwnd)
  const endX = target.x - insets.left
  const endY = target.y - insets.top
  const endW = target.w + insets.left + insets.right
  const endH = target.h + insets.top + insets.bottom

  const start = getWindowRect(hwnd)
  if (!start) return dockWindowRect(hwnd, target, true)

  const steps = 6
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const ease = 1 - Math.pow(1 - t, 3)
    const cx = Math.round(start.x + (endX - start.x) * ease)
    const cy = Math.round(start.y + (endY - start.y) * ease)
    const cw = Math.round(start.w + (endW - start.w) * ease)
    const ch = Math.round(start.h + (endH - start.h) * ease)
    SetWindowPos(hwnd, HWND_TOP, cx, cy, cw, ch, SWP_NOACTIVATE | SWP_SHOWWINDOW)
    if (i < steps) await new Promise((r) => setTimeout(r, 14))
  }
  syncChromiumD3dChild(hwnd)
  setTimeout(() => syncChromiumD3dChild(hwnd), 140)
  return true
}

export function raiseWindowNoActivate(hwnd: number): boolean {
  if (!isWindowValid(hwnd) || IsIconic(hwnd)) return false
  return Boolean(
    SetWindowPos(hwnd, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
  )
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
