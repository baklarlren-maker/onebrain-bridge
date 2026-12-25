// 星桥 · 共享类型（主进程 / 渲染层 / 测试共用）

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** 原生窗口格位 */
export type NativeSlotId =
  | 'command' // 反重力主窗口 = 总控
  | 'antigravity2' // 反重力第二窗口
  | 'doubao'
  | 'gemini'
  | 'obsidian'
  | 'githubDesktop'
  | 'feishuMinutes' // 飞书桌面原生窗口（妙记）

/** 网页 / HUD 格位（P2 接入内容，P1 为占位） */
export type WebSlotId = 'feishuWiki' | 'githubHome' | 'xList' | 'trending' | 'radar'

export type SlotId = NativeSlotId | WebSlotId

export type RegionId = 'ticker' | 'status' | 'sidebarProjects' | 'sidebarMini' | 'sidebarGuide'

export type LayoutMode = 'deck' | 'panorama' | 'dual'
export type ShellRole = 'single' | 'primary' | 'secondary'
export type DeckId = 1 | 2 | 3 | 4
export type PresetId = 'default' | 'focus-code' | 'meeting'

export interface LayoutInput {
  width: number
  height: number
  mode: LayoutMode
  role: ShellRole
  deck: DeckId
  preset: PresetId
  focus: SlotId | null
}

export interface LayoutResult {
  slots: Partial<Record<SlotId, Rect>>
  regions: Partial<Record<RegionId, Rect>>
}

export const NATIVE_SLOTS: NativeSlotId[] = [
  'command',
  'antigravity2',
  'doubao',
  'gemini',
  'obsidian',
  'githubDesktop',
  'feishuMinutes'
]

export const SLOT_LABELS: Record<SlotId, string> = {
  command: '反重力 · 总控',
  antigravity2: '反重力 · 窗口 2',
  doubao: '豆包',
  gemini: 'Gemini',
  obsidian: 'Obsidian',
  githubDesktop: 'GitHub Desktop',
  feishuMinutes: '飞书妙记 · 实时转写',
  feishuWiki: '飞书知识库',
  githubHome: 'GitHub 主页',
  xList: 'X 关注列表',
  trending: 'GitHub 飙升仓库',
  radar: '前沿科技雷达'
}

export const DECK_LABELS: Record<DeckId, string> = {
  1: 'AI 指挥',
  2: '知识与代码',
  3: '情报雷达',
  4: '会议转写'
}

export const PRESET_LABELS: Record<PresetId, string> = {
  default: '全景',
  'focus-code': '专注写代码',
  meeting: '会议转写'
}

export type BootStatus = 'pending' | 'running' | 'ok' | 'warn' | 'fail'

export interface BootItem {
  id: string
  label: string
  status: BootStatus
  detail?: string
}

export type DockStatus = 'docked' | 'missing' | 'overflow' | 'hidden'

export interface DockInfo {
  status: DockStatus
  title?: string
  detail?: string
}

export interface VpnState {
  status: 'unknown' | 'connecting' | 'ok' | 'fail'
  node?: string
  delay?: number
  detail?: string
}

export interface RepoStatus {
  name: string
  path: string
  branch?: string
  ahead: number
  behind: number
  changes: number
  lastCommit?: { hash: string; subject: string; date: string }
  error?: string
}

export interface ShellState {
  mode: LayoutMode
  role: ShellRole
  deck: DeckId
  preset: PresetId
  focus: SlotId | null
  layout: LayoutResult
  boot: BootItem[]
  booted: boolean
  dock: Partial<Record<NativeSlotId, DockInfo>>
  vpn: VpnState
  repos: RepoStatus[]
  tagline: string
  machine: string
}
