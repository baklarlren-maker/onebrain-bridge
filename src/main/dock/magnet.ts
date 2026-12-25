// 磁力近距回吸判定（纯函数，便于单元测试）
import type { NativeSlotId } from '../../shared/types'
import type { PhysicalRect } from './displays'

export const DEFAULT_MAGNET_RADIUS_DIP = 120

export interface MagnetEval {
  slot: NativeSlotId | null
  distanceDip: number
  withinRadius: boolean
}

/** 计算窗口视觉矩形与目标格位物理矩形之间的最小视觉距离（取左上角与中心点较小值，单位 DIP） */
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

/** 判断窗口是否已被拖离原格位（超过 22 DIP 视为拖离） */
export function isDraggedAway(
  actual: PhysicalRect,
  target: PhysicalRect,
  scaleFactor: number,
  thresholdDip = 22
): boolean {
  const s = Math.max(1, scaleFactor)
  return Math.hypot(actual.x - target.x, actual.y - target.y) / s > thresholdDip
}

/** 判断窗口拖动结束时是否落入归属格位的磁吸捕获半径 */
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
    distanceDip: Math.round(distanceDip),
    withinRadius
  }
}
