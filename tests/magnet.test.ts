import { describe, expect, it } from 'vitest'
import { evaluateMagnetSnap, isDraggedAway, rectDistanceDip } from '../src/main/dock/magnet'

describe('dock/magnet（近距磁吸回弹 + 远距自由脱壳）', () => {
  const home = { x: 1120, y: 136, w: 1500, h: 1600 } // 200% 缩放物理坐标

  it('拖动距离在 120 DIP 内 -> 触发磁吸捕获', () => {
    const near = { x: 1120 + 140, y: 136 + 80, w: 1500, h: 1600 } // 约 80 DIP
    const ev = evaluateMagnetSnap('doubao', near, home, 2, 120)
    expect(ev.withinRadius).toBe(true)
    expect(ev.slot).toBe('doubao')
    expect(ev.distanceDip).toBeLessThanOrEqual(120)
  })

  it('拖动距离超出 120 DIP -> 不吸回，转为自由窗口', () => {
    const far = { x: 1120 + 400, y: 136 + 260, w: 1500, h: 1600 } // 约 238 DIP
    const ev = evaluateMagnetSnap('doubao', far, home, 2, 120)
    expect(ev.withinRadius).toBe(false)
    expect(ev.slot).toBeNull()
  })

  it('isDraggedAway 正确区分微抖动与主动拖离', () => {
    expect(isDraggedAway({ ...home, x: home.x + 8 }, home, 2, 20)).toBe(false)
    expect(isDraggedAway({ ...home, x: home.x + 90 }, home, 2, 20)).toBe(true)
    expect(rectDistanceDip(home, home, 2)).toBe(0)
  })
})
