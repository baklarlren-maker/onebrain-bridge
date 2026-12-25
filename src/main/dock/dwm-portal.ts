// Windows DWM 硬件实时缩放视口（DwmRegisterThumbnail / DwmUpdateThumbnailProperties）
// 在 1536px 小屏窄格/三并排下，以 0% CPU 消耗呈现 60fps 等比缩放实时镜像，彻底消除超宽原生窗溢出遮挡。
import koffi from 'koffi'
import type { NativeSlotId } from '../../shared/types'
import type { PhysicalRect } from './displays'

const dwmapi = koffi.load('dwmapi.dll')

const SIZE_STRUCT = koffi.struct('DWM_SIZE', {
  cx: 'long',
  cy: 'long'
})

const DwmRegisterThumbnail = dwmapi.func(
  'long __stdcall DwmRegisterThumbnail(uintptr_t hwndDestination, uintptr_t hwndSource, _Out_ uintptr_t *phThumbnailId)'
)
const DwmUnregisterThumbnail = dwmapi.func('long __stdcall DwmUnregisterThumbnail(uintptr_t hThumbnailId)')
const DwmQueryThumbnailSourceSize = dwmapi.func(
  'long __stdcall DwmQueryThumbnailSourceSize(uintptr_t hThumbnail, _Out_ DWM_SIZE *pSize)'
)
// DWM_THUMBNAIL_PROPERTIES 在 Windows SDK dwmapi.h 中使用 #include <pshpack1.h>（1 字节对齐，精确 45 字节）
const DwmUpdateThumbnailPropertiesRaw = dwmapi.func(
  'long __stdcall DwmUpdateThumbnailProperties(uintptr_t hThumbnailId, uint8_t *ptnProperties)'
)

const DWM_TNP_RECTDESTINATION = 0x00000001
const DWM_TNP_OPACITY = 0x00000004
const DWM_TNP_VISIBLE = 0x00000008
const DWM_TNP_SOURCECLIENTAREAONLY = 0x00000010

export interface PortalEntry {
  slot: NativeSlotId
  destHwnd: number
  srcHwnd: number
  /** 目标格位客户区相对外壳左上角的物理像素矩形 */
  destClientPhys: PhysicalRect
}

interface ActiveThumb {
  handle: number
  destHwnd: number
  srcHwnd: number
}

/** 计算保持原始宽高比的居中缩放目标矩形（contain 模式，零拉伸变形） */
export function fitAspectContain(
  srcW: number,
  srcH: number,
  box: PhysicalRect
): { left: number; top: number; right: number; bottom: number } {
  if (srcW <= 0 || srcH <= 0 || box.w <= 0 || box.h <= 0) {
    return { left: box.x, top: box.y, right: box.x + box.w, bottom: box.y + box.h }
  }
  const scale = Math.min(box.w / srcW, box.h / srcH)
  const drawW = Math.max(16, Math.round(srcW * scale))
  const drawH = Math.max(16, Math.round(srcH * scale))
  const left = box.x + Math.floor((box.w - drawW) / 2)
  const top = box.y + Math.floor((box.h - drawH) / 2)
  return { left, top, right: left + drawW, bottom: top + drawH }
}

/** 构造精确 45 字节 pack(1) 的 DWM_THUMBNAIL_PROPERTIES 二进制缓冲区 */
function packThumbnailProps(rc: { left: number; top: number; right: number; bottom: number }): Buffer {
  const buf = Buffer.alloc(45)
  const flags =
    DWM_TNP_RECTDESTINATION | DWM_TNP_OPACITY | DWM_TNP_VISIBLE | DWM_TNP_SOURCECLIENTAREAONLY
  buf.writeUInt32LE(flags, 0)
  buf.writeInt32LE(rc.left, 4)
  buf.writeInt32LE(rc.top, 8)
  buf.writeInt32LE(rc.right, 12)
  buf.writeInt32LE(rc.bottom, 16)
  // rcSource (offset 20..35) 置 0
  buf.writeUInt8(255, 36) // opacity = 255
  buf.writeInt32LE(1, 37) // fVisible = TRUE (pack(1) offset 37)
  buf.writeInt32LE(1, 41) // fSourceClientAreaOnly = TRUE (pack(1) offset 41)
  return buf
}

export class DwmPortalManager {
  private active = new Map<NativeSlotId, ActiveThumb>()

  /**
   * 同步当前所有 DWM 实时缩放视口；当模态弹窗打开或窗口隐藏时传 paused=true 立即撤下缩略图防遮挡。
   */
  sync(entries: PortalEntry[], paused = false): Set<NativeSlotId> {
    const okSlots = new Set<NativeSlotId>()
    if (paused || entries.length === 0) {
      this.clearAll()
      return okSlots
    }

    const wanted = new Set(entries.map((e) => e.slot))
    for (const [slot, thumb] of [...this.active.entries()]) {
      if (!wanted.has(slot)) {
        this.unregisterOne(slot, thumb.handle)
      }
    }

    for (const entry of entries) {
      if (!entry.destHwnd || !entry.srcHwnd || entry.destHwnd === entry.srcHwnd) continue
      let cur = this.active.get(entry.slot)
      if (cur && (cur.destHwnd !== entry.destHwnd || cur.srcHwnd !== entry.srcHwnd)) {
        this.unregisterOne(entry.slot, cur.handle)
        cur = undefined
      }

      if (!cur) {
        const out = [0]
        const hr = DwmRegisterThumbnail(entry.destHwnd, entry.srcHwnd, out) as number
        const handle = Number(out[0])
        if (hr !== 0 || !handle) continue
        cur = { handle, destHwnd: entry.destHwnd, srcHwnd: entry.srcHwnd }
        this.active.set(entry.slot, cur)
      }

      const sz = { cx: 0, cy: 0 }
      const qHr = DwmQueryThumbnailSourceSize(cur.handle, sz) as number
      const rc =
        qHr === 0 && sz.cx > 0 && sz.cy > 0
          ? fitAspectContain(sz.cx, sz.cy, entry.destClientPhys)
          : {
              left: entry.destClientPhys.x,
              top: entry.destClientPhys.y,
              right: entry.destClientPhys.x + entry.destClientPhys.w,
              bottom: entry.destClientPhys.y + entry.destClientPhys.h
            }

      const props = packThumbnailProps(rc)
      const uHr = DwmUpdateThumbnailPropertiesRaw(cur.handle, props) as number
      if (uHr === 0) {
        okSlots.add(entry.slot)
      } else {
        this.unregisterOne(entry.slot, cur.handle)
      }
    }

    return okSlots
  }

  private unregisterOne(slot: NativeSlotId, handle: number): void {
    try {
      DwmUnregisterThumbnail(handle)
    } catch {
      // ignore
    }
    this.active.delete(slot)
  }

  clearAll(): void {
    for (const [slot, thumb] of [...this.active.entries()]) {
      this.unregisterOne(slot, thumb.handle)
    }
  }
}
