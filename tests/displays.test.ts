import { describe, expect, it } from 'vitest'
import { buildDisplaySignature, dipSlotToPhysical, SLOT_HEADER_H } from '../src/main/dock/displays'

describe('displays（DIP 到物理像素换算 & 显示器签名）', () => {
  it('手提 200% 缩放：逻辑坐标精确乘以 2 并扣除顶部 HUD 标题栏', () => {
    const phys = dipSlotToPhysical(
      { x: 100, y: 50, w: 500, h: 400 },
      { x: 0, y: 0 },
      2
    )
    expect(phys).toEqual({
      x: (100 + 1) * 2,
      y: (50 + SLOT_HEADER_H) * 2,
      w: (500 - 2) * 2,
      h: (400 - SLOT_HEADER_H - 1) * 2
    })
  })

  it('多屏偏移 + 125% 缩放正确换算', () => {
    const phys = dipSlotToPhysical(
      { x: 8, y: 40, w: 800, h: 600 },
      { x: 1536, y: 0 },
      1.25
    )
    expect(phys.x).toBe(Math.round((1536 + 9) * 1.25))
    expect(phys.y).toBe(Math.round((40 + SLOT_HEADER_H) * 1.25))
    expect(phys.w).toBe(Math.round(798 * 1.25))
    expect(phys.h).toBe(Math.round((600 - SLOT_HEADER_H - 1) * 1.25))
  })

  it('buildDisplaySignature 生成稳定标识', () => {
    expect(
      buildDisplaySignature([
        { workArea: { x: 0, y: 0, w: 1536, h: 960 }, scaleFactor: 2 },
        { workArea: { x: 1536, y: 0, w: 2560, h: 1440 }, scaleFactor: 1 }
      ])
    ).toBe('1536x960@2+2560x1440@1')
  })
})
