import type { Rect } from '../../shared/types'

export interface DisplayDescriptor {
  id: number
  bounds: Rect
  workArea: Rect
  scaleFactor: number
  isPrimary: boolean
}

export interface PhysicalRect {
  x: number
  y: number
  w: number
  h: number
}

/** 格位顶部预留给星桥 HUD 标题栏的高度（DIP） */
export const SLOT_HEADER_H = 26

/**
 * 将外壳内容区内的 DIP 格位坐标换算为 Windows 物理屏幕像素坐标。
 * 兼容高分屏缩放（例如 3072×1920 @ 200% -> 1536×960 DIP）以及多显示器不同 DPI。
 */
export function dipSlotToPhysical(
  slot: Rect,
  contentOriginDip: { x: number; y: number },
  scaleFactor: number,
  headerInsetDip = SLOT_HEADER_H
): PhysicalRect {
  const insetTop = Math.min(headerInsetDip, Math.max(0, slot.h - 40))
  const padX = 1
  const padBottom = 1

  const dipX = contentOriginDip.x + slot.x + padX
  const dipY = contentOriginDip.y + slot.y + insetTop
  const dipW = Math.max(80, slot.w - padX * 2)
  const dipH = Math.max(60, slot.h - insetTop - padBottom)

  return {
    x: Math.round(dipX * scaleFactor),
    y: Math.round(dipY * scaleFactor),
    w: Math.round(dipW * scaleFactor),
    h: Math.round(dipH * scaleFactor)
  }
}

/** 根据显示器集合生成唯一签名，用于按「电脑名 + 屏幕组合」记忆布局 */
export function buildDisplaySignature(displays: Pick<DisplayDescriptor, 'workArea' | 'scaleFactor'>[]): string {
  return displays
    .map((d) => `${d.workArea.w}x${d.workArea.h}@${d.scaleFactor}`)
    .join('+')
}
