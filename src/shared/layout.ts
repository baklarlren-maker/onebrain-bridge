// 星桥 · 布局引擎（纯函数，DIP 坐标，原点 = 外壳内容区左上角）
import type { DeckId, LayoutInput, LayoutMode, LayoutResult, PresetId, Rect, SlotId } from './types'

export const GAP = 8
export const TICKER_H = 34
export const STATUS_H = 40

const r = (x: number, y: number, w: number, h: number): Rect => ({
  x: Math.round(x),
  y: Math.round(y),
  w: Math.max(0, Math.round(w)),
  h: Math.max(0, Math.round(h))
})

/** 按比例把一个矩形横向切分 */
export function splitCols(area: Rect, fractions: number[], gap = GAP): Rect[] {
  const total = fractions.reduce((a, b) => a + b, 0)
  const usable = area.w - gap * (fractions.length - 1)
  const out: Rect[] = []
  let x = area.x
  fractions.forEach((f, i) => {
    const w = i === fractions.length - 1 ? area.x + area.w - x : (usable * f) / total
    out.push(r(x, area.y, w, area.h))
    x += w + gap
  })
  return out
}

/** 按比例把一个矩形纵向切分 */
export function splitRows(area: Rect, fractions: number[], gap = GAP): Rect[] {
  const total = fractions.reduce((a, b) => a + b, 0)
  const usable = area.h - gap * (fractions.length - 1)
  const out: Rect[] = []
  let y = area.y
  fractions.forEach((f, i) => {
    const h = i === fractions.length - 1 ? area.y + area.h - y : (usable * f) / total
    out.push(r(area.x, y, area.w, h))
    y += h + gap
  })
  return out
}

/** 甲板内容（手提「舰桥 + 甲板」模式） */
export const DECK_SLOTS: Record<DeckId, SlotId[]> = {
  1: ['doubao', 'gemini', 'antigravity2'],
  2: ['feishuWiki', 'obsidian', 'githubDesktop', 'githubHome'],
  3: ['xList', 'trending', 'radar'],
  4: ['feishuMinutes']
}

/** 预设覆盖舞台内容（default = 按甲板 / 全景铺开） */
export const PRESET_SLOTS: Record<Exclude<PresetId, 'default'>, SlotId[]> = {
  'focus-code': ['antigravity2', 'obsidian'],
  meeting: ['feishuMinutes']
}

function layoutStageSlots(stage: Rect, ids: SlotId[]): Partial<Record<SlotId, Rect>> {
  const out: Partial<Record<SlotId, Rect>> = {}
  if (ids.length === 0) return out
  if (ids.length === 4) {
    const [top, bottom] = splitRows(stage, [1, 1])
    const [a, b] = splitCols(top, [1, 1])
    const [c, d] = splitCols(bottom, [1, 1])
    ;[a, b, c, d].forEach((rect, i) => (out[ids[i]] = rect))
    return out
  }
  // 小屏舞台（宽 < 960 DIP）排 3 格时改为「上 2 + 下 1」，避免 3 条竖栏过窄超出原生应用最小宽度
  if (ids.length === 3 && stage.w < 960) {
    const [top, bottom] = splitRows(stage, [0.56, 0.44])
    const [a, b] = splitCols(top, [1, 1])
    out[ids[0]] = a
    out[ids[1]] = b
    out[ids[2]] = bottom
    return out
  }
  splitCols(stage, ids.map(() => 1)).forEach((rect, i) => (out[ids[i]] = rect))
  return out
}

function sidebarRegions(side: Rect): LayoutResult['regions'] {
  const [projects, mini, guide] = splitRows(side, [0.46, 0.2, 0.34])
  return { sidebarProjects: projects, sidebarMini: mini, sidebarGuide: guide }
}

/** 依据屏幕情况决定布局档位 */
export function pickMode(
  displays: { width: number; height: number }[],
  panoramaMinWidth = 2560,
  override: 'auto' | LayoutMode = 'auto'
): LayoutMode {
  if (override !== 'auto') return override
  if (displays.length >= 2) return 'dual'
  const primary = displays[0]
  if (primary && primary.width >= panoramaMinWidth) return 'panorama'
  return 'deck'
}

export function computeLayout(input: LayoutInput): LayoutResult {
  const {
    width: W,
    height: H,
    mode,
    role,
    deck,
    preset,
    focus,
    stageViewMode = 'tabs',
    activeStageSlot
  } = input
  const regions: LayoutResult['regions'] = {}
  let slots: Partial<Record<SlotId, Rect>> = {}

  const hasTicker = role !== 'secondary'
  const hasStatus = role !== 'secondary'
  if (hasTicker) regions.ticker = r(0, 0, W, TICKER_H)
  if (hasStatus) regions.status = r(0, H - STATUS_H, W, STATUS_H)
  const top = hasTicker ? TICKER_H + GAP : GAP
  const bottom = hasStatus ? H - STATUS_H - GAP : H - GAP
  const body = r(GAP, top, W - GAP * 2, bottom - top)

  // ---------- 副屏（双屏模式） ----------
  if (mode === 'dual' && role === 'secondary') {
    const sideW = Math.min(360, Math.max(240, W * 0.14))
    const [stage, side] = splitCols(body, [body.w - sideW - GAP, sideW])
    Object.assign(regions, sidebarRegions(side))
    // 副屏始终铺开知识/代码/妙记/情报；预设只作用于主屏舞台，被主屏占用的格位在副屏让出
    const onPrimary = new Set<SlotId>(preset === 'default' ? DECK_SLOTS[1] : PRESET_SLOTS[preset])
    const [r1, r2, r3] = splitRows(stage, [0.45, 0.35, 0.2])
    const [wiki, obs, ghd] = splitCols(r1, [1, 1, 1])
    const [minutes, ghHome] = splitCols(r2, [0.55, 0.45])
    const [x, trend, radar] = splitCols(r3, [1, 1, 1.4])
    const all: Partial<Record<SlotId, Rect>> = {
      feishuWiki: wiki, obsidian: obs, githubDesktop: ghd, feishuMinutes: minutes,
      githubHome: ghHome, xList: x, trending: trend, radar
    }
    for (const [id, rect] of Object.entries(all) as [SlotId, Rect][]) if (!onPrimary.has(id)) slots[id] = rect
    return applyFocus({ slots, regions }, focus, stage)
  }

  // ---------- 主屏：左侧总控 ----------
  const commandFrac = mode === 'panorama' ? 0.26 : mode === 'dual' ? 0.4 : 0.34
  const sideW =
    mode === 'dual'
      ? 0
      : mode === 'panorama'
        ? Math.min(360, Math.max(260, W * 0.12))
        : Math.min(240, Math.max(206, W * 0.145))
  const commandW = body.w * commandFrac
  const command = r(body.x, body.y, commandW, body.h)
  const stageX = body.x + commandW + GAP
  const stageW = body.x + body.w - stageX - (sideW ? sideW + GAP : 0)
  const stage = r(stageX, body.y, stageW, body.h)
  if (sideW) Object.assign(regions, sidebarRegions(r(stage.x + stage.w + GAP, body.y, sideW, body.h)))
  slots.command = command

  let stageIds: SlotId[] | null = null
  if (preset !== 'default') stageIds = PRESET_SLOTS[preset]
  else if (mode === 'deck') stageIds = DECK_SLOTS[deck]
  else if (mode === 'dual') stageIds = DECK_SLOTS[1]

  if (stageIds) {
    // 小屏舞台（宽 < 1050 DIP，如 1536×960 手提）的甲板 ①/② 包含原生重型应用（豆包最小宽 613px）：
    // tabs 模式下主舞台给当前选中的应用完整 770px×822px 大窗（零溢出、零重叠），顶部一键切标签！
    const useSingleTabStage =
      mode === 'deck' &&
      preset === 'default' &&
      stageViewMode === 'tabs' &&
      stage.w < 1050 &&
      (deck === 1 || deck === 2)
    if (useSingleTabStage) {
      const picked =
        activeStageSlot?.[deck] && stageIds.includes(activeStageSlot[deck]!)
          ? activeStageSlot[deck]!
          : stageIds[0]
      slots[picked] = stage
    } else {
      Object.assign(slots, layoutStageSlots(stage, stageIds))
    }
  } else {
    // 全景平铺：所有模块一屏可见
    const [r1, r2, r3] = splitRows(stage, [0.4, 0.35, 0.25])
    const [doubao, gemini, ag2, wiki, ghHome] = splitCols(r1, [1, 1, 1, 1, 1])
    const [minutes, obs, ghd] = splitCols(r2, [0.4, 0.3, 0.3])
    const [x, trend, radar] = splitCols(r3, [0.25, 0.25, 0.5])
    Object.assign(slots, {
      doubao, gemini, antigravity2: ag2, feishuWiki: wiki, githubHome: ghHome,
      feishuMinutes: minutes, obsidian: obs, githubDesktop: ghd,
      xList: x, trending: trend, radar
    })
  }

  return applyFocus({ slots, regions }, focus, stage, command)
}

/** 双击放大聚焦：被聚焦格位占满舞台（总控被聚焦时占满 总控 + 舞台） */
function applyFocus(res: LayoutResult, focus: SlotId | null, stage: Rect, command?: Rect): LayoutResult {
  if (!focus || !res.slots[focus]) return res
  const slots: Partial<Record<SlotId, Rect>> = {}
  if (focus === 'command' && command) {
    slots.command = r(command.x, command.y, stage.x + stage.w - command.x, command.h)
  } else {
    if (command && res.slots.command) slots.command = res.slots.command
    slots[focus] = stage
  }
  return { slots, regions: res.regions }
}
