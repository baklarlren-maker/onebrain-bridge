import { describe, expect, it } from 'vitest'
import {
  COSMIC_BODIES,
  COSMIC_MAX_S,
  COSMIC_MIN_S,
  COSMIC_PORTALS,
  COSMIC_SPEED_STEPS,
  DECK_COSMIC_TARGETS,
  THEME_OBSERVATORY_DEFAULT,
  clampScale,
  formatPhysicalSpan,
  getNearestPortal,
  layerWeight,
  proj3,
  sToLogMeters
} from '../src/renderer/src/components/cosmic/cosmicData'

describe('cosmicData（6 级深空宇宙尺度与 3D 透视投影纯函数）', () => {
  it('6 级尺度物理跨度 log10(米) 严格单调递增且格式化合理', () => {
    let prev = -Infinity
    for (const p of COSMIC_PORTALS) {
      const logM = sToLogMeters(p.s)
      expect(logM).toBeGreaterThan(prev)
      prev = logM
      const fmt = formatPhysicalSpan(p.s)
      expect(fmt.spanText.length).toBeGreaterThan(2)
      expect(fmt.meta).toContain('光行')
    }
    expect(formatPhysicalSpan(0.45).spanText).toContain('万公里')
    expect(formatPhysicalSpan(2.65).spanText).toContain('AU')
    expect(formatPhysicalSpan(5.85).spanText).toContain('万光年')
  })

  it('layerWeight 在梯形区间外为 0、平台期为 1、过渡区平滑单调', () => {
    expect(layerWeight(0.5, 1, 2, 3, 4)).toBe(0)
    expect(layerWeight(4.5, 1, 2, 3, 4)).toBe(0)
    expect(layerWeight(2.5, 1, 2, 3, 4)).toBe(1)
    const midUp = layerWeight(1.5, 1, 2, 3, 4)
    expect(midUp).toBeCloseTo(0.5, 4)
    expect(layerWeight(3.5, 1, 2, 3, 4)).toBeCloseTo(0.5, 4)
  })

  it('clampScale / getNearestPortal / 甲板与火星主题默认锚点覆盖完整', () => {
    expect(clampScale(-10)).toBe(COSMIC_MIN_S)
    expect(clampScale(999)).toBe(COSMIC_MAX_S)
    expect(clampScale(Number.NaN)).toBe(0.45)

    expect(getNearestPortal(0.45).id).toBe('earth-moon')
    expect(getNearestPortal(5.85).id).toBe('milky-way')
    expect(DECK_COSMIC_TARGETS[1].s).toBeLessThan(1)
    expect(DECK_COSMIC_TARGETS[3].s).toBeGreaterThan(5.2)
    expect(THEME_OBSERVATORY_DEFAULT['mars-outpost'].body).toBe('mars')
  })

  it('proj3 在极端坐标下绝不返回 NaN 或 Infinity', () => {
    const pt = proj3(100, -50, 200, 300, 1.2, 0.8, 1536, 912)
    expect(Number.isFinite(pt.x)).toBe(true)
    expect(Number.isFinite(pt.y)).toBe(true)
    expect(Number.isFinite(pt.f)).toBe(true)
    expect(pt.f).toBeGreaterThan(0)
  })

  it('v4.5 完整 1×~5× 倍速档位与星桥号航母 CVN-01 百科条目就绪', () => {
    expect([...COSMIC_SPEED_STEPS]).toEqual([0, 1, 2, 3, 4, 5])
    expect(COSMIC_BODIES.carrier).toBeDefined()
    expect(COSMIC_BODIES.carrier.name).toContain('航空母舰')
    expect(COSMIC_BODIES.carrier.kv.length).toBeGreaterThanOrEqual(4)
  })
})
