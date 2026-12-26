import { describe, expect, it } from 'vitest'
import { fitAspectContain } from '../src/main/dock/dwm-portal'
import { computeLayout, pickMode } from '../src/shared/layout'
import type { Rect } from '../src/shared/types'

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function assertNonOverlappingWithin(rects: Rect[], W: number, H: number): void {
  for (const r of rects) {
    expect(r.w).toBeGreaterThan(0)
    expect(r.h).toBeGreaterThan(0)
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.y).toBeGreaterThanOrEqual(0)
    expect(r.x + r.w).toBeLessThanOrEqual(W)
    expect(r.y + r.h).toBeLessThanOrEqual(H)
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      expect(overlaps(rects[i], rects[j])).toBe(false)
    }
  }
}

describe('pickMode（分辨率自适应三档判定）', () => {
  it('手提 1536×960 -> deck（舰桥+甲板）', () => {
    expect(pickMode([{ width: 1536, height: 960 }])).toBe('deck')
  })

  it('台式 2560×1440 -> panorama（全景平铺）', () => {
    expect(pickMode([{ width: 2560, height: 1440 }])).toBe('panorama')
  })

  it('台式 3840×2160 -> panorama（全景平铺）', () => {
    expect(pickMode([{ width: 3840, height: 2160 }])).toBe('panorama')
  })

  it('双屏组合 -> dual（双屏分布）', () => {
    expect(
      pickMode([
        { width: 1536, height: 960 },
        { width: 2560, height: 1440 }
      ])
    ).toBe('dual')
  })

  it('支持显式覆盖模式', () => {
    expect(pickMode([{ width: 1536, height: 960 }], 2560, 'panorama')).toBe('panorama')
  })
})

describe('computeLayout（网格计算与零重叠校验）', () => {
  it('手提 1536×960 甲板 1~4 均无重叠且都在屏幕内', () => {
    for (const deck of [1, 2, 3, 4] as const) {
      const res = computeLayout({
        width: 1536,
        height: 960,
        mode: 'deck',
        role: 'single',
        deck,
        preset: 'default',
        focus: null
      })
      expect(res.slots.command).toBeDefined()
      expect(res.regions.ticker).toBeDefined()
      expect(res.regions.status).toBeDefined()
      expect(res.regions.sidebarProjects).toBeDefined()
      const allRects = [
        ...Object.values(res.slots),
        ...Object.values(res.regions)
      ].filter((x): x is Rect => Boolean(x))
      assertNonOverlappingWithin(allRects, 1536, 960)
    }
  })

  it('台式 2560×1440 与 3840×2160 全景平铺一次铺开全部 12 格位且无重叠', () => {
    for (const [W, H] of [
      [2560, 1440],
      [3840, 2160]
    ]) {
      const res = computeLayout({
        width: W,
        height: H,
        mode: 'panorama',
        role: 'single',
        deck: 1,
        preset: 'default',
        focus: null
      })
      expect(Object.keys(res.slots)).toHaveLength(12)
      const allRects = [
        ...Object.values(res.slots),
        ...Object.values(res.regions)
      ].filter((x): x is Rect => Boolean(x))
      assertNonOverlappingWithin(allRects, W, H)
    }
  })

  it('双屏组合（主屏 1536×960 + 副屏 2560×1440）覆盖全部 12 格位且主副屏零重复', () => {
    const primary = computeLayout({
      width: 1536,
      height: 960,
      mode: 'dual',
      role: 'primary',
      deck: 1,
      preset: 'default',
      focus: null
    })
    const secondary = computeLayout({
      width: 2560,
      height: 1440,
      mode: 'dual',
      role: 'secondary',
      deck: 1,
      preset: 'default',
      focus: null
    })
    const pKeys = Object.keys(primary.slots)
    const sKeys = Object.keys(secondary.slots)
    const union = new Set([...pKeys, ...sKeys])
    expect(union.size).toBe(12)
    expect(pKeys.length + sKeys.length).toBe(12)
  })

  it('双击放大聚焦与预设模式生效；小屏甲板①单窗大格与豆包+Gemini零溢出并排+下方三合一工具舱均通过约束验证', () => {
    const tabbed = computeLayout({
      width: 1536,
      height: 912,
      mode: 'deck',
      role: 'single',
      deck: 1,
      preset: 'default',
      focus: null,
      stageViewMode: 'tabs',
      activeStageSlot: { 1: 'doubao' },
      utilViewMode: 'tabs',
      activeUtilSlot: 'obsidian'
    })
    expect(Object.keys(tabbed.slots).sort()).toEqual(['command', 'doubao', 'obsidian'])
    expect(tabbed.slots.doubao!.w).toBeGreaterThanOrEqual(720)
    expect(tabbed.slots.doubao!.h).toBeGreaterThanOrEqual(518)

    // 1536x912 切豆包+Gemini并排 + 下方三并排：自动收折右侧边轨，三窗零溢出且无任何重叠！
    const splitAll = computeLayout({
      width: 1536,
      height: 912,
      mode: 'deck',
      role: 'single',
      deck: 1,
      preset: 'default',
      focus: null,
      stageViewMode: 'split',
      utilViewMode: 'split'
    })
    expect(splitAll.regions.sidebarRail).toBeDefined()
    expect(splitAll.slots.command!.w).toBeGreaterThanOrEqual(512)
    expect(splitAll.slots.doubao!.w).toBeGreaterThanOrEqual(613)
    expect(splitAll.slots.gemini!.w).toBeGreaterThanOrEqual(387)
    expect(splitAll.slots.doubao!.h).toBeGreaterThanOrEqual(518)
    expect(splitAll.slots.gemini!.h).toBeGreaterThanOrEqual(518)
    expect(splitAll.slots.obsidian).toBeDefined()
    expect(splitAll.slots.githubDesktop).toBeDefined()
    expect(splitAll.slots.feishuMinutes).toBeDefined()
    assertNonOverlappingWithin(
      [...Object.values(splitAll.slots), ...Object.values(splitAll.regions)].filter((x): x is Rect => Boolean(x)),
      1536,
      912
    )

    // DWM 等比缩放视口数学校验：972x666 原生窗放入 660x540 物理盒保持纵横比零变形
    const fitted = fitAspectContain(972, 666, { x: 100, y: 200, w: 660, h: 540 })
    expect(fitted.left).toBeGreaterThanOrEqual(100)
    expect(fitted.right).toBeLessThanOrEqual(760)
    expect(fitted.top).toBeGreaterThanOrEqual(200)
    expect(fitted.bottom).toBeLessThanOrEqual(740)
    const ratioDiff = Math.abs((fitted.right - fitted.left) / (fitted.bottom - fitted.top) - 972 / 666)
    expect(ratioDiff).toBeLessThan(0.03)

    const zoomed = computeLayout({
      width: 1536,
      height: 960,
      mode: 'deck',
      role: 'single',
      deck: 1,
      preset: 'default',
      focus: 'doubao'
    })
    expect(Object.keys(zoomed.slots).sort()).toEqual(['command', 'doubao'])

    const focusCode = computeLayout({
      width: 1536,
      height: 960,
      mode: 'deck',
      role: 'single',
      deck: 1,
      preset: 'focus-code',
      focus: null
    })
    expect(Object.keys(focusCode.slots).sort()).toEqual(['antigravity2', 'command', 'obsidian'])

    // 方案 α（宽窗可读焦点流）：1536×912 下切到 GitHub Desktop 自动收折边轨，直接给到 ≥972×666 1:1 满血原生大窗！
    const focusStreamGhd = computeLayout({
      width: 1536,
      height: 912,
      mode: 'deck',
      role: 'single',
      deck: 1,
      preset: 'default',
      focus: null,
      stageViewMode: 'focus',
      activeFocusTool: 'githubDesktop'
    })
    expect(focusStreamGhd.regions.sidebarRail).toBeDefined()
    expect(focusStreamGhd.regions.focusDockStrip).toBeDefined()
    expect(focusStreamGhd.slots.githubDesktop!.w).toBeGreaterThanOrEqual(972)
    expect(focusStreamGhd.slots.githubDesktop!.h).toBeGreaterThanOrEqual(700)
    assertNonOverlappingWithin(
      [...Object.values(focusStreamGhd.slots), ...Object.values(focusStreamGhd.regions)].filter(
        (x): x is Rect => Boolean(x)
      ),
      1536,
      912
    )
    // 4K@150% (2560×1392 / 2560×1440 DIP) 1+2 全景满血融合校验：
    // 12 格同屏总览下，反重力、豆包、Gemini、飞书妙记、Obsidian 五大核心原生窗净可用空间全部直达 1:1 原生满血底线！
    for (const H of [1392, 1440]) {
      const pano2560 = computeLayout({
        width: 2560,
        height: H,
        mode: 'panorama',
        role: 'single',
        deck: 1,
        preset: 'default',
        focus: null
      })
      expect(Object.keys(pano2560.slots)).toHaveLength(12)
      expect(pano2560.slots.command!.w - 2).toBeGreaterThanOrEqual(512)
      expect(pano2560.slots.command!.h - 27).toBeGreaterThanOrEqual(407)
      expect(pano2560.slots.doubao!.w - 2).toBeGreaterThanOrEqual(613)
      expect(pano2560.slots.doubao!.h - 27).toBeGreaterThanOrEqual(467)
      expect(pano2560.slots.gemini!.w - 2).toBeGreaterThanOrEqual(387)
      expect(pano2560.slots.gemini!.h - 27).toBeGreaterThanOrEqual(491)
      expect(pano2560.slots.feishuMinutes!.w - 2).toBeGreaterThanOrEqual(513)
      expect(pano2560.slots.feishuMinutes!.h - 27).toBeGreaterThanOrEqual(407)
      expect(pano2560.slots.obsidian!.w - 2).toBeGreaterThanOrEqual(540)
      expect(pano2560.slots.obsidian!.h - 27).toBeGreaterThanOrEqual(240)
      assertNonOverlappingWithin(
        [...Object.values(pano2560.slots), ...Object.values(pano2560.regions)].filter(
          (x): x is Rect => Boolean(x)
        ),
        2560,
        H
      )
    }
  })
})
