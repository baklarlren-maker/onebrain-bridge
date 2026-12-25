// 跨格位磁力近距回吸与互换判定（纯函数，便于单元测试与 M7 压力测试）
import type { NativeSlotId } from '../../shared/types'
import type { PhysicalRect } from './displays'

export const DEFAULT_MAGNET_RADIUS_DIP = 110

export interface MagnetEval {
  slot: NativeSlotId | null
  kind: 'return' | 'swap' | null
  distanceDip: number
  withinRadius: boolean
}

/** 计算窗口视觉矩形与目标格位物理矩形之间的最小视觉距离（左上角与中心点取较小值，单位 DIP） */
export function rectDistanceDip(
  actual: PhysicalRect,
  target: PhysicalRect,
  scaleFactor: number
): number {
  const s = Math.max(1, scaleFactor)
  const cornerDist = Math.hypot(actual.x - target.x, actual.y - target.y) / s
  const acx = actual.x + actual.w / 2
  const acy = actual.y + actual.h / 2
  const tcx = target.x + target.w / 2
  const tcy = target.y + target.h / 2
  const centerDist = Math.hypot(acx - tcx, acy - tcy) / s
  return Math.min(cornerDist, centerDist)
}

export function isDraggedAway(
  actual: PhysicalRect,
  target: PhysicalRect,
  scaleFactor: number,
  thresholdDip = 22
): boolean {
  const s = Math.max(1, scaleFactor)
  return Math.hypot(actual.x - target.x, actual.y - target.y) / s > thresholdDip
}

export function evaluateMagnetSnap(
  homeSlot: NativeSlotId,
  actual: PhysicalRect,
  homeTarget: PhysicalRect,
  scaleFactor: number,
  radiusDip = DEFAULT_MAGNET_RADIUS_DIP
): MagnetEval {
  const distanceDip = rectDistanceDip(actual, homeTarget, scaleFactor)
  const withinRadius = distanceDip <= radiusDip
  return {
    slot: withinRadius ? homeSlot : null,
    kind: withinRadius ? 'return' : null,
    distanceDip: Math.round(distanceDip),
    withinRadius
  }
}

/**
 * 跨格位磁吸判定：扫描全部当前可见格位，选出半径内最近的格位。
 * 落回原格位 -> kind='return'；落入相邻其他格位 -> kind='swap'（松手互换格位）。
 */
export function evaluateCrossSlotMagnet(
  draggedSlot: NativeSlotId,
  actual: PhysicalRect,
  visibleSlots: Partial<Record<NativeSlotId, PhysicalRect>>,
  scaleFactor: number,
  radiusDip = DEFAULT_MAGNET_RADIUS_DIP
): MagnetEval {
  let bestSlot: NativeSlotId | null = null
  let bestDist = Infinity

  for (const [slotId, target] of Object.entries(visibleSlots) as [NativeSlotId, PhysicalRect | undefined][]) {
    if (!target) continue
    const d = rectDistanceDip(actual, target, scaleFactor)
    if (d < bestDist) {
      bestDist = d
      bestSlot = slotId
    }
  }

  if (!bestSlot || bestDist > radiusDip) {
    return {
      slot: null,
      kind: null,
      distanceDip: Number.isFinite(bestDist) ? Math.round(bestDist) : 9999,
      withinRadius: false
    }
  }

  return {
    slot: bestSlot,
    kind: bestSlot === draggedSlot ? 'return' : 'swap',
    distanceDip: Math.round(bestDist),
    withinRadius: true
  }
}
