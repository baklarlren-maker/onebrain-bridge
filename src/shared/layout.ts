// 星桥 · 约束感知响应式布局引擎（纯函数，DIP 坐标，原点 = 外壳内容区左上角）
import {
  AI_STAGE_SLOTS,
  FOCUS_TOOL_SLOTS,
  ROW1_SLOTS,
  ROW3_SLOTS,
  UTIL_SLOTS,
  type DeckId,
  type LayoutInput,
  type LayoutMode,
  type LayoutResult,
  type NativeSlotId,
  type PresetId,
  type Rect,
  type SlotId
} from './types'

export const GAP = 6
export const TICKER_H = 34
export const STATUS_H = 40
export const DEFAULT_PANO_ROW_WEIGHTS: [number, number, number] = [0.402, 0.338, 0.26]
export const TALL_ROW2_PANO_WEIGHTS: [number, number, number] = [0.242, 0.548, 0.21]
export const DEFAULT_PANO_CMD_FRAC = 0.235

/** 归一化并安全夹紧全景三排纵向比例，确保每排保底 ≥ minRowDip (168 DIP) */
export function normalizePanoRowWeights(
  raw?: [number, number, number] | null,
  stageHeight = 1300
): [number, number, number] {
  if (!raw || !Array.isArray(raw) || raw.length !== 3 || raw.some((v) => !Number.isFinite(v) || v <= 0)) {
    return [...DEFAULT_PANO_ROW_WEIGHTS]
  }
  const usable = Math.max(540, stageHeight - GAP * 2)
  const minFrac = Math.min(0.24, 168 / usable)
  const sum = raw[0] + raw[1] + raw[2]
  const vals = [raw[0] / sum, raw[1] / sum, raw[2] / sum]
  for (let pass = 0; pass < 3; pass++) {
    let deficit = 0
    let freeSum = 0
    for (let i = 0; i < 3; i++) {
      if (vals[i] < minFrac) {
        deficit += minFrac - vals[i]
        vals[i] = minFrac
      } else if (vals[i] > minFrac) {
        freeSum += vals[i] - minFrac
      }
    }
    if (deficit <= 1e-6 || freeSum <= 1e-6) break
    for (let i = 0; i < 3; i++) {
      if (vals[i] > minFrac) {
        const slack = vals[i] - minFrac
        vals[i] -= deficit * (slack / freeSum)
      }
    }
  }
  const w0 = Number(vals[0].toFixed(4))
  const w1 = Number(vals[1].toFixed(4))
  const w2 = Number(Math.max(minFrac, 1 - w0 - w1).toFixed(4))
  return [w0, w1, w2]
}

/** 实测 Windows 原生应用最小宽高底线（DIP），用于约束感知响应式平铺与 DWM 实时缩放判定 */
export const NATIVE_MIN_DIP: Partial<Record<NativeSlotId, { w: number; h: number }>> = {
  command: { w: 512, h: 407 },
  doubao: { w: 613, h: 467 },
  gemini: { w: 387, h: 491 },
  obsidian: { w: 212, h: 157 },
  githubDesktop: { w: 972, h: 666 },
  feishuMinutes: { w: 513, h: 407 }
}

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
    const w = i === fractions.length - 1 ? area.x + area.w - x : Math.round((usable * f) / total)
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
    const h = i === fractions.length - 1 ? area.y + area.h - y : Math.round((usable * f) / total)
    out.push(r(area.x, y, area.w, h))
    y += h + gap
  })
  return out
}

/** 甲板内容（手提「舰桥 + 甲板」模式） */
export const DECK_SLOTS: Record<DeckId, SlotId[]> = {
  1: ['doubao', 'gemini', 'obsidian', 'githubDesktop', 'feishuMinutes'],
  2: ['feishuWiki', 'obsidian', 'githubDesktop', 'githubHome'],
  3: ['xList', 'trending', 'radar'],
  4: ['feishuMinutes']
}

/** 双屏主屏默认格位 */
const DUAL_PRIMARY_SLOTS: SlotId[] = ['doubao', 'gemini', 'antigravity2']

/** 预设覆盖舞台内容（default = 按甲板 / 全景铺开） */
export const PRESET_SLOTS: Record<Exclude<PresetId, 'default'>, SlotId[]> = {
  'focus-code': ['githubHome', 'obsidian'],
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
  if (ids.length === 3 && stage.w < 960) {
    const [top, bottom] = splitRows(stage, [0.58, 0.42])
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
  const [projects, mini, guide] = splitRows(side, [0.43, 0.25, 0.32])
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
    stageViewMode = 'focus',
    activeStageSlot,
    activeFocusTool = 'doubao',
    row1ViewMode = 'accordion',
    activeRow1Slot = 'doubao',
    utilViewMode = 'tabs',
    activeUtilSlot = 'obsidian',
    row3ViewMode = 'accordion',
    activeRow3Slot = 'radar',
    sidebarCollapsed = false,
    panoRowWeights,
    commandWidthFrac
  } = input
  const regions: LayoutResult['regions'] = {}
  const slots: Partial<Record<SlotId, Rect>> = {}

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
    const onPrimary = new Set<SlotId>(preset === 'default' ? DUAL_PRIMARY_SLOTS : PRESET_SLOTS[preset])
    const [r1, r2, r3] = splitRows(stage, [0.45, 0.35, 0.2])
    const [wiki, obs, ghd] = splitCols(r1, [1, 1, 1])
    const [minutes, ghHome] = splitCols(r2, [0.55, 0.45])
    const [x, trend, radar] = splitCols(r3, [1, 1, 1.4])
    const all: Partial<Record<SlotId, Rect>> = {
      feishuWiki: wiki,
      obsidian: obs,
      githubDesktop: ghd,
      feishuMinutes: minutes,
      githubHome: ghHome,
      xList: x,
      trending: trend,
      radar
    }
    for (const [id, rect] of Object.entries(all) as [SlotId, Rect][]) {
      if (!onPrimary.has(id)) slots[id] = rect
    }
    return applyFocus({ slots, regions }, focus, stage)
  }

  // ---------- 主屏：约束感知宽度分配（右侧栏支持自动/手动收折成磁吸边轨） ----------
  const isDeck1 = mode === 'deck' && preset === 'default' && deck === 1
  // 小屏(宽 < 1760) 在甲板①的「双AI并排」或「宽窗焦点流显示 GitHub Desktop(972px)」时，自动收折右侧栏为 14px 磁吸边轨，
  // 从而腾出 1004×778 DIP 主阅读区：豆包/Gemini/Obsidian/飞书/GitHub Desktop 全部 1:1 满血原生无缩略图无邮票窗！
  const autoFoldRail =
    isDeck1 &&
    W < 1760 &&
    (stageViewMode === 'split' || (stageViewMode === 'focus' && activeFocusTool === 'githubDesktop'))
  const collapsed = mode !== 'dual' && (sidebarCollapsed || autoFoldRail)

  let command: Rect
  let stage: Rect

  if (collapsed && W <= 1600) {
    // 精密贴边微间距：保证 1536px 笔记本下 反重力(512) + 豆包(613) + Gemini(387) + 边轨(14) 零溢出共存
    const padL = 1
    const colGap = 3
    const railW = 14
    const availForApps = W - padL - colGap - 2 - railW
    const cmdW = Math.max(512, Math.min(Math.round(availForApps * 0.34), availForApps - 1003))
    command = r(padL, body.y, Math.max(240, cmdW), body.h)
    const stageX = command.x + command.w + colGap
    const stageW = Math.max(200, W - stageX - 2 - railW)
    stage = r(stageX, body.y, stageW, body.h)
    regions.sidebarRail = r(W - railW, body.y, railW, body.h)
  } else {
    const clampedPanoCmdFrac =
      typeof commandWidthFrac === 'number' && Number.isFinite(commandWidthFrac)
        ? Math.max(0.18, Math.min(0.36, commandWidthFrac))
        : DEFAULT_PANO_CMD_FRAC
    const commandFrac = mode === 'panorama' ? clampedPanoCmdFrac : mode === 'dual' ? 0.4 : 0.34
    const sideW =
      mode === 'dual'
        ? 0
        : collapsed
          ? 18
          : mode === 'panorama'
            ? Math.min(340, Math.max(256, Math.round(W * 0.106)))
            : Math.min(238, Math.max(204, Math.round(W * 0.145)))
    const rawCmdW = Math.round(body.w * commandFrac)
    const commandW = W >= 1200 ? Math.max(512, rawCmdW) : rawCmdW
    command = r(body.x, body.y, commandW, body.h)
    const stageX = body.x + commandW + GAP
    const stageW = Math.max(180, body.x + body.w - stageX - (sideW ? sideW + GAP : 0))
    stage = r(stageX, body.y, stageW, body.h)
    if (sideW) {
      const sideRect = r(stage.x + stage.w + GAP, body.y, sideW, body.h)
      if (collapsed) regions.sidebarRail = sideRect
      else Object.assign(regions, sidebarRegions(sideRect))
    }
  }
  slots.command = command

  // ---------- 主舞台编排 ----------
  if (isDeck1) {
    // 方案 α（默认）：Niri/Komorebi 启发「宽窗可读焦点流」—— 右侧整块满血主阅读大窗 + 底部 44px 极简工具快切带，彻底消灭 330×274 邮票窗
    if (stageViewMode === 'focus') {
      const stripH = 44
      const stripGap = 4
      const mainH = Math.max(260, stage.h - stripH - stripGap)
      const pickedTool = FOCUS_TOOL_SLOTS.includes(activeFocusTool) ? activeFocusTool : 'doubao'
      slots[pickedTool] = r(stage.x, stage.y, stage.w, mainH)
      regions.focusDockStrip = r(stage.x, stage.y + mainH + stripGap, stage.w, stripH)
      return applyFocus({ slots, regions }, focus, stage, command)
    }

    // 方案 β / 上下双区架构：
    // 上区 = AI 引擎舱（豆包 / Gemini，保底高度 ≥ 520 DIP 满足 Gemini 491 + 标题栏 26 零纵向溢出）
    // 下区 = 三合一自适应工具舱（Obsidian · GitHub Desktop · 会议转写，支持单窗与三并排自适应）
    const minTopH = Math.min(Math.max(240, stage.h - 210), 520)
    const topH = Math.max(minTopH, Math.round(stage.h * 0.63))
    const aiArea = r(stage.x, stage.y, stage.w, topH)
    const utilY = stage.y + topH + GAP
    const utilArea = r(stage.x, utilY, stage.w, Math.max(120, stage.y + stage.h - utilY))

    if (stageViewMode === 'split') {
      const innerGap = stage.w <= 1020 ? 3 : GAP
      const usable = aiArea.w - innerGap
      // 按实测 OS 最小宽 613 : 387 约束感知分配，避免 50/50 把豆包硬塞进 380px 导致越界遮挡
      const doubaoW =
        usable >= 1000
          ? Math.max(613, Math.min(usable - 387, Math.round(usable * 0.613)))
          : Math.round(usable * 0.613)
      const geminiW = usable - doubaoW
      slots.doubao = r(aiArea.x, aiArea.y, doubaoW, aiArea.h)
      slots.gemini = r(aiArea.x + doubaoW + innerGap, aiArea.y, geminiW, aiArea.h)
    } else {
      const pickedAi =
        activeStageSlot?.[1] && AI_STAGE_SLOTS.includes(activeStageSlot[1] as NativeSlotId)
          ? activeStageSlot[1]!
          : 'doubao'
      slots[pickedAi] = aiArea
    }

    if (utilViewMode === 'split') {
      const cols = splitCols(utilArea, [1, 1, 1], GAP)
      UTIL_SLOTS.forEach((uid, i) => {
        slots[uid] = cols[i]
      })
    } else {
      const pickedUtil = UTIL_SLOTS.includes(activeUtilSlot) ? activeUtilSlot : 'obsidian'
      slots[pickedUtil] = utilArea
    }

    return applyFocus({ slots, regions }, focus, stage, command)
  }

  let stageIds: SlotId[] | null = null
  if (preset !== 'default') stageIds = PRESET_SLOTS[preset]
  else if (mode === 'deck') stageIds = DECK_SLOTS[deck]
  else if (mode === 'dual') stageIds = DUAL_PRIMARY_SLOTS

  if (stageIds) {
    const useSingleTabStage =
      mode === 'deck' &&
      preset === 'default' &&
      stageViewMode !== 'split' &&
      stage.w < 1050 &&
      deck === 2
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
    // 全景满血融合平铺（4K@150% 2560 DIP / 4K 原生）：
    // 三排统一支持「手风琴主次点击放大联动」、「磁性分隔线自由拖拽调高/调宽」与「一键二排 690px 满血直嵌免弹起」
    const rowWeights = normalizePanoRowWeights(panoRowWeights, stage.h)
    const [r1, r2, r3] = splitRows(stage, rowWeights)
    regions.colSplitterCmd = r(command.x + command.w, body.y, GAP, body.h)
    regions.rowSplitter12 = r(stage.x, r1.y + r1.h, stage.w, GAP)
    regions.rowSplitter23 = r(stage.x, r2.y + r2.h, stage.w, GAP)

    let r1Map: Partial<Record<SlotId, Rect>>
    if (row1ViewMode === 'split') {
      const [doubao, gemini, wiki, ghHome] = splitCols(r1, [0.375, 0.238, 0.2, 0.187])
      r1Map = { doubao, gemini, feishuWiki: wiki, githubHome: ghHome }
    } else {
      const picked1 = ROW1_SLOTS.includes(activeRow1Slot) ? activeRow1Slot : 'doubao'
      const others1 = ROW1_SLOTS.filter((s) => s !== picked1)
      const [main1, s1a, s1b, s1c] = splitCols(r1, [0.565, 0.145, 0.145, 0.145])
      r1Map = {
        [picked1]: main1,
        [others1[0]]: s1a,
        [others1[1]]: s1b,
        [others1[2]]: s1c
      }
    }

    let r2Map: Partial<Record<SlotId, Rect>>
    if (utilViewMode === 'split') {
      const [minutes, obs, ghd] = splitCols(r2, [0.32, 0.335, 0.345])
      r2Map = { feishuMinutes: minutes, obsidian: obs, githubDesktop: ghd }
    } else {
      const pickedUtil = UTIL_SLOTS.includes(activeUtilSlot) ? activeUtilSlot : 'obsidian'
      const others = UTIL_SLOTS.filter((u) => u !== pickedUtil)
      const [mainUtil, sideA, sideB] = splitCols(r2, [0.652, 0.174, 0.174])
      r2Map = {
        [pickedUtil]: mainUtil,
        [others[0]]: sideA,
        [others[1]]: sideB
      }
    }

    let r3Map: Partial<Record<SlotId, Rect>>
    if (row3ViewMode === 'split') {
      const [x, trend, radar] = splitCols(r3, [0.21, 0.39, 0.4])
      r3Map = { xList: x, trending: trend, radar }
    } else {
      const picked3 = ROW3_SLOTS.includes(activeRow3Slot) ? activeRow3Slot : 'radar'
      const others3 = ROW3_SLOTS.filter((s) => s !== picked3)
      const [main3, s3a, s3b] = splitCols(r3, [0.6, 0.2, 0.2])
      r3Map = {
        [picked3]: main3,
        [others3[0]]: s3a,
        [others3[1]]: s3b
      }
    }

    Object.assign(slots, {
      ...r1Map,
      ...r2Map,
      ...r3Map
    })
  }

  return applyFocus({ slots, regions }, focus, stage, command)
}

/** 双击放大聚焦：被聚焦格位占满舞台（总控被聚焦时占满 总控 + 舞台） */
function applyFocus(res: LayoutResult, focus: SlotId | null, stage: Rect, command?: Rect): LayoutResult {
  if (!focus || !res.slots[focus]) return res
  const slots: Partial<Record<SlotId, Rect>> = {}
  const regions: LayoutResult['regions'] = { ...res.regions }
  delete regions.rowSplitter12
  delete regions.rowSplitter23
  if (focus === 'command' && command) {
    delete regions.colSplitterCmd
    slots.command = r(command.x, command.y, stage.x + stage.w - command.x, command.h)
  } else {
    if (command && res.slots.command) slots.command = res.slots.command
    slots[focus] = stage
  }
  return { slots, regions }
}
