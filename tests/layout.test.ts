import { describe, expect, it } from 'vitest'
import { fitAspectContain } from '../src/main/dock/dwm-portal'
import { buildSlotContextualTicker } from '../src/renderer/src/utils/slotContextualTickers'
import {
  computeLayout,
  DEFAULT_PANO_ROW_WEIGHTS,
  normalizePanoRowWeights,
  pickMode,
  TALL_ROW2_PANO_WEIGHTS
} from '../src/shared/layout'
import {
  defaultThemeForWorld,
  defaultWorldForTheme,
  normalizeThemeId,
  ROW1_SLOTS,
  ROW3_SLOTS,
  UTIL_SLOTS,
  type Rect,
  type SlotId
} from '../src/shared/types'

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

  it('台式 2560×1440 与 3840×2160 全景平铺一次铺开全部 11 个精炼零空置格位且无重叠', () => {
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
      expect(Object.keys(res.slots)).toHaveLength(11)
      expect(res.slots.githubHome).toBeDefined()
      expect(res.slots.antigravity2).toBeUndefined()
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
    expect(Object.keys(focusCode.slots).sort()).toEqual(['command', 'githubHome', 'obsidian'])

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
    // 4K@150% (2560×1392 / 2560×1440 DIP) 全景三排全手风琴主次联动 & 均分平铺双向校验：
    for (const H of [1392, 1440]) {
      const panoAccordion = computeLayout({
        width: 2560,
        height: H,
        mode: 'panorama',
        role: 'single',
        deck: 1,
        preset: 'default',
        focus: null
      })
      expect(Object.keys(panoAccordion.slots)).toHaveLength(11)
      expect(panoAccordion.slots.command!.w - 2).toBeGreaterThanOrEqual(512)
      // 默认三排手风琴主框：第一排豆包(≥920px)、第二排 Obsidian(≥1050px)、第三排雷达(≥980px)
      expect(panoAccordion.slots.doubao!.w).toBeGreaterThanOrEqual(920)
      expect(panoAccordion.slots.doubao!.h - 27).toBeGreaterThanOrEqual(467)
      expect(panoAccordion.slots.obsidian!.w).toBeGreaterThanOrEqual(1050)
      expect(panoAccordion.slots.radar!.w).toBeGreaterThanOrEqual(980)

      // 逐一点击第一排 4 个框、第二排 3 个框、第三排 3 个框：被点击框必放大为主框，其余同排框自动收窄且零重叠！
      for (const r1Pick of ROW1_SLOTS) {
        const l1 = computeLayout({
          width: 2560,
          height: H,
          mode: 'panorama',
          role: 'single',
          deck: 1,
          preset: 'default',
          focus: null,
          row1ViewMode: 'accordion',
          activeRow1Slot: r1Pick
        })
        expect(l1.slots[r1Pick]!.w).toBeGreaterThanOrEqual(920)
        for (const other of ROW1_SLOTS.filter((s) => s !== r1Pick)) {
          expect(l1.slots[other]!.w).toBeLessThan(300)
        }
        assertNonOverlappingWithin(
          [...Object.values(l1.slots), ...Object.values(l1.regions)].filter((x): x is Rect => Boolean(x)),
          2560,
          H
        )
      }

      for (const r2Pick of UTIL_SLOTS) {
        const l2 = computeLayout({
          width: 2560,
          height: H,
          mode: 'panorama',
          role: 'single',
          deck: 1,
          preset: 'default',
          focus: null,
          utilViewMode: 'tabs',
          activeUtilSlot: r2Pick
        })
        expect(l2.slots[r2Pick]!.w).toBeGreaterThanOrEqual(1050)
        for (const other of UTIL_SLOTS.filter((s) => s !== r2Pick)) {
          expect(l2.slots[other]!.w).toBeLessThan(320)
        }
      }

      for (const r3Pick of ROW3_SLOTS) {
        const l3 = computeLayout({
          width: 2560,
          height: H,
          mode: 'panorama',
          role: 'single',
          deck: 1,
          preset: 'default',
          focus: null,
          row3ViewMode: 'accordion',
          activeRow3Slot: r3Pick
        })
        expect(l3.slots[r3Pick]!.w).toBeGreaterThanOrEqual(980)
        for (const other of ROW3_SLOTS.filter((s) => s !== r3Pick)) {
          expect(l3.slots[other]!.w).toBeLessThan(360)
        }
      }

      // 三排同时切至 split 平铺模式时，仍严格满足原生最小宽度底线
      const panoSplitAll = computeLayout({
        width: 2560,
        height: H,
        mode: 'panorama',
        role: 'single',
        deck: 1,
        preset: 'default',
        focus: null,
        row1ViewMode: 'split',
        utilViewMode: 'split',
        row3ViewMode: 'split'
      })
      expect(panoSplitAll.slots.doubao!.w - 2).toBeGreaterThanOrEqual(613)
      expect(panoSplitAll.slots.gemini!.w - 2).toBeGreaterThanOrEqual(387)
      expect(panoSplitAll.slots.feishuMinutes!.w - 2).toBeGreaterThanOrEqual(513)
      expect(panoSplitAll.slots.feishuMinutes!.h - 27).toBeGreaterThanOrEqual(407)
      expect(panoSplitAll.slots.obsidian!.w - 2).toBeGreaterThanOrEqual(540)
      expect(panoSplitAll.slots.trending!.w).toBeGreaterThanOrEqual(620)
      expect(panoSplitAll.slots.radar!.w).toBeGreaterThanOrEqual(640)
      assertNonOverlappingWithin(
        [...Object.values(panoSplitAll.slots), ...Object.values(panoSplitAll.regions)].filter(
          (x): x is Rect => Boolean(x)
        ),
        2560,
        H
      )
    }
  })

  it('v4.9 主题兼容迁移与 11 框独立上下文专属滚动提醒零重复校验', () => {
    expect(normalizeThemeId('holo-blueprint')).toBe('cyber-mech')
    expect(normalizeThemeId('cyber-mech')).toBe('cyber-mech')
    expect(normalizeThemeId('mars-outpost')).toBe('mars-outpost')
    expect(normalizeThemeId('deep-space')).toBe('deep-space')
    expect(defaultWorldForTheme('deep-space')).toBe('cosmos')
    expect(defaultWorldForTheme('cyber-mech')).toBe('cyber-mech')
    expect(defaultWorldForTheme('mars-outpost')).toBe('mars-colony')
    expect(defaultThemeForWorld('cosmos')).toBe('deep-space')
    expect(defaultThemeForWorld('cyber-mech')).toBe('cyber-mech')
    expect(defaultThemeForWorld('mars-colony')).toBe('mars-outpost')

    const panoramaSlots: SlotId[] = [
      'command',
      'doubao',
      'gemini',
      'feishuWiki',
      'githubHome',
      'feishuMinutes',
      'obsidian',
      'githubDesktop',
      'xList',
      'trending',
      'radar'
    ]
    const firstTexts = new Set<string>()
    for (const slot of panoramaSlots) {
      const pills = buildSlotContextualTicker(slot, {
        repos: [
          {
            name: '星桥·OneBrain Bridge',
            path: 'D:/work/onebrain',
            branch: 'main',
            ahead: 1,
            behind: 0,
            changes: 2,
            changedFiles: ['src/main/index.ts', 'src/shared/layout.ts'],
            lastCommit: { hash: '754b2a4', subject: 'feat: desktop 4k upgrade', date: '2026-12-26' }
          }
        ],
        projects: [],
        board: [
          {
            id: 't1',
            ts: '2026-12-26T08:00:00Z',
            from: '指挥官',
            to: '豆包',
            kind: 'dispatch',
            title: '打磨长文提纲',
            text: '打磨长文提纲',
            status: 'running'
          }
        ],
        intel: {
          trending: [
            {
              id: 'tr1',
              source: 'trending',
              title: 'example/super-agent',
              url: 'https://github.com/example/super-agent',
              meta: '+1820★',
              score: 92,
              escalated: true,
              fetchedAt: '2026-12-26T08:00:00Z'
            }
          ],
          radar: [
            {
              id: 'rd1',
              source: 'arxiv',
              title: 'Autonomous Multi-Agent Cockpit Architecture',
              url: 'https://arxiv.org/abs/2612.00001',
              score: 95,
              escalated: true,
              fetchedAt: '2026-12-26T08:00:00Z'
            }
          ],
          errors: {}
        },
        obsidianVaults: [
          {
            name: 'MainVault',
            path: 'D:/vaults/brain',
            recentNotes: [{ name: '2026年度架构复盘.md', relPath: '2026年度架构复盘.md', fullPath: 'D:/vaults/brain/2026年度架构复盘.md', mtimeMs: 1 }]
          }
        ],
        dockMap: {},
        slotRepoBindings: {},
        radarSettings: {
          keywords: ['Agent', 'MCP'],
          escalateThreshold: 55,
          maxEscalated: 6,
          sources: { hackerNews: true, huggingFaceDailyPapers: true, arxiv: true, localInsights: true }
        },
        webUrls: {
          feishuWiki: 'https://example.feishu.cn/wiki/space',
          githubHome: 'https://github.com/example',
          xList: 'https://x.com/i/lists/123'
        },
        bridgePort: 17890
      })
      expect(pills.length).toBeGreaterThan(0)
      firstTexts.add(pills[0].text)
    }
    // 全部 11 个格位的头条滚动内容 100% 互不相同！
    expect(firstTexts.size).toBe(11)
  })
})

describe('v5.1 三排磁性拖拽分隔线与一键二排 ~700px 满血直嵌模式', () => {
  it('TALL_ROW2_PANO_WEIGHTS 在 2560×1392 (4K@150%) 下为二排提供 ≥690×1130 DIP 满血直嵌空间且零重叠', () => {
    const res = computeLayout({
      width: 2560,
      height: 1392,
      mode: 'panorama',
      role: 'single',
      deck: 1,
      preset: 'default',
      focus: null,
      utilViewMode: 'tabs',
      activeUtilSlot: 'githubDesktop',
      panoRowWeights: TALL_ROW2_PANO_WEIGHTS,
      commandWidthFrac: 0.22
    })

    expect(res.regions.colSplitterCmd).toBeDefined()
    expect(res.regions.rowSplitter12).toBeDefined()
    expect(res.regions.rowSplitter23).toBeDefined()
    // GitHub Desktop 最小原生尺寸 972×666 (+26 标题栏 ≈ 692)，满血直嵌无需 popout！
    expect(res.slots.githubDesktop!.w).toBeGreaterThanOrEqual(980)
    expect(res.slots.githubDesktop!.h).toBeGreaterThanOrEqual(690)

    const allRects = [...Object.values(res.slots), ...Object.values(res.regions)].filter(
      (x): x is Rect => Boolean(x)
    )
    assertNonOverlappingWithin(allRects, 2560, 1392)
  })

  it('normalizePanoRowWeights 对极端非法权重自动夹紧至每排保底可读高度', () => {
    const fallback = normalizePanoRowWeights(undefined, 1280)
    expect(fallback).toEqual(DEFAULT_PANO_ROW_WEIGHTS)

    const clamped = normalizePanoRowWeights([0.01, 0.98, 0.01], 1280)
    expect(clamped[0]).toBeGreaterThanOrEqual(0.13)
    expect(clamped[2]).toBeGreaterThanOrEqual(0.13)
    expect(Math.abs(clamped[0] + clamped[1] + clamped[2] - 1)).toBeLessThan(0.001)
  })
})

