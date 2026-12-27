import { describe, expect, it } from 'vitest'
import {
  COSMIC_BODIES,
  COSMIC_MAX_S,
  COSMIC_MIN_S,
  COSMIC_PORTALS,
  COSMIC_SPEED_STEPS,
  DECK_COSMIC_TARGETS,
  LOCAL_GROUP_GALAXIES,
  REAL_NEARBY_STARS,
  THEME_OBSERVATORY_DEFAULT,
  applyEinsteinLensing,
  clampScale,
  computeTimeDilation,
  formatPhysicalSpan,
  getNearestPortal,
  layerWeight,
  proj3,
  sToLogMeters
} from '../src/renderer/src/components/cosmic/cosmicData'
import { GAIA_DR3_STARS } from '../src/renderer/src/components/cosmic/gaiaStars'

describe('cosmicData（12 级全尺度深空宇宙、黑洞引力透镜与 Gaia DR3 真实星表）', () => {
  it('12 级宇宙尺度从近地极光 (~1500 km) 到 930 亿光年纤维网严格单调递增且单位准确', () => {
    expect(COSMIC_PORTALS.length).toBe(12)
    let prev = -Infinity
    for (const p of COSMIC_PORTALS) {
      const logM = sToLogMeters(p.s)
      expect(logM).toBeGreaterThan(prev)
      prev = logM
      const fmt = formatPhysicalSpan(p.s)
      expect(fmt.spanText.length).toBeGreaterThan(2)
      expect(fmt.meta).toContain('光行')
    }
    expect(formatPhysicalSpan(0.08).spanText).toContain('公里')
    expect(formatPhysicalSpan(0.55).spanText).toContain('万公里')
    expect(formatPhysicalSpan(2.65).spanText).toContain('AU')
    expect(formatPhysicalSpan(6.10).spanText).toContain('光年')
    expect(formatPhysicalSpan(7.90).spanText).toContain('万光年')
    expect(formatPhysicalSpan(9.42).spanText).toContain('亿光年')
    expect(formatPhysicalSpan(10.10).spanText).toContain('930 亿光年')
  })

  it('ESA Gaia DR3 3,500 颗真实邻域恒星与防重叠优先级地标完整有效', () => {
    expect(GAIA_DR3_STARS.length).toBe(3500)
    const sample = GAIA_DR3_STARS[0]
    expect(Number.isFinite(sample[0])).toBe(true)
    expect(Number.isFinite(sample[1])).toBe(true)
    expect(Number.isFinite(sample[2])).toBe(true)
    expect(sample[4]).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(REAL_NEARBY_STARS.length).toBeGreaterThanOrEqual(14)
    expect(LOCAL_GROUP_GALAXIES.length).toBeGreaterThanOrEqual(8)
  })

  it('广义相对论爱因斯坦环引力透镜偏折与史瓦西时间膨胀纯函数符合物理规律', () => {
    // 落入黑洞阴影核心应被遮挡
    const inside = applyEinsteinLensing(502, 300, 500, 300, 40, 68)
    expect(inside.occluded).toBe(true)

    // 位于爱因斯坦环附近应向外径向偏折且增亮放大率 > 1
    const ring = applyEinsteinLensing(555, 300, 500, 300, 40, 68)
    expect(ring.occluded).toBe(false)
    expect(ring.x).toBeGreaterThan(555)
    expect(ring.magnification).toBeGreaterThan(1.0)

    // 远离黑洞处保持原坐标无畸变
    const far = applyEinsteinLensing(1200, 300, 500, 300, 40, 68)
    expect(far.x).toBe(1200)
    expect(far.magnification).toBe(1)

    // 越接近事件视界，本征时间膨胀系数越小
    expect(computeTimeDilation(40, 40)).toBeCloseTo(0.08, 3)
    expect(computeTimeDilation(80, 40)).toBeLessThan(computeTimeDilation(200, 40))
    expect(computeTimeDilation(10000, 40)).toBeGreaterThan(0.99)
  })

  it('layerWeight 在梯形区间外为 0、平台期为 1、过渡区平滑单调', () => {
    expect(layerWeight(0.5, 1, 2, 3, 4)).toBe(0)
    expect(layerWeight(4.5, 1, 2, 3, 4)).toBe(0)
    expect(layerWeight(2.5, 1, 2, 3, 4)).toBe(1)
    expect(layerWeight(1.5, 1, 2, 3, 4)).toBeCloseTo(0.5, 4)
    expect(layerWeight(3.5, 1, 2, 3, 4)).toBeCloseTo(0.5, 4)
  })

  it('clampScale / getNearestPortal / 甲板锚点与全新科幻曲速星舰 SF-01 百科条目就绪', () => {
    expect(clampScale(-10)).toBe(COSMIC_MIN_S)
    expect(clampScale(999)).toBe(COSMIC_MAX_S)
    expect(clampScale(Number.NaN)).toBe(0.55)

    expect(getNearestPortal(0.08).id).toBe('leo-aurora')
    expect(getNearestPortal(0.55).id).toBe('earth-moon')
    expect(getNearestPortal(7.05).id).toBe('black-hole')
    expect(getNearestPortal(7.90).id).toBe('milky-way')
    expect(getNearestPortal(10.10).id).toBe('cosmic-web')

    expect(DECK_COSMIC_TARGETS[1].s).toBeLessThan(1)
    expect(DECK_COSMIC_TARGETS[3].s).toBeGreaterThan(7.0)
    expect(THEME_OBSERVATORY_DEFAULT['mars-outpost'].body).toBe('mars')

    expect([...COSMIC_SPEED_STEPS]).toEqual([0, 1, 2, 3, 4, 5])
    expect(COSMIC_BODIES.carrier.name).toContain('曲速星舰')
    expect(COSMIC_BODIES.carrier.name).not.toContain('航空母舰')
    expect(COSMIC_BODIES.blackhole).toBeDefined()
    expect(COSMIC_BODIES.cosmicweb).toBeDefined()
  })

  it('proj3 在极端坐标下绝不返回 NaN 或 Infinity', () => {
    const pt = proj3(100, -50, 200, 300, 1.2, 0.8, 2560, 1392)
    expect(Number.isFinite(pt.x)).toBe(true)
    expect(Number.isFinite(pt.y)).toBe(true)
    expect(Number.isFinite(pt.f)).toBe(true)
    expect(pt.f).toBeGreaterThan(0)
  })
})
