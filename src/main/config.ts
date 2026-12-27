import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readJsonSafe, writeJsonAtomic } from './persistence'
import {
  normalizeThemeId,
  type CompanionStyle,
  type DeckId,
  type FocusToolSlotId,
  type LayoutMode,
  type LegacyThemeId,
  type NativeSlotId,
  type ObservatoryWorld,
  type PresetId,
  type Row1SlotId,
  type Row3SlotId,
  type RowLayoutPref,
  type StageLayoutPref,
  type ThemeId,
  type TintShieldLevel,
  type UtilLayoutPref,
  type UtilSlotId
} from '../shared/types'

export interface AppEntry {
  label: string
  exe: string
  args?: string[]
  processNames: string[]
  titleIncludes?: string[]
  slot: NativeSlotId
  windowIndex?: number
  autoLaunch: boolean
  minutesUrl?: string
  vaults?: string[]
}

export interface VpnConfig {
  enabled: boolean
  exe: string
  configDir: string
  controller: string
  group: string
  prefer: string[]
  testUrl: string
  timeoutMs: number
}

export interface WebConfig {
  feishuWiki: string
  githubHome: string
  xList: string
}

export interface RepoEntry {
  name: string
  path: string
}

export interface UiConfig {
  modeOverride: 'auto' | LayoutMode
  panoramaMinWidth: number
  defaultDeck: DeckId
  defaultPreset: PresetId
  theme: ThemeId
  fxTier: 'auto' | 'high' | 'mid' | 'low'
  sound: boolean
}

export interface BridgeConfig {
  tagline: string
  apps: Record<string, AppEntry>
  vpn: VpnConfig
  web: WebConfig
  repos: RepoEntry[]
  ui: UiConfig
}

export interface LoadedConfig {
  config: BridgeConfig
  configPath: string
  machine: string
  isExampleFallback: boolean
}

export interface PersistedLayoutPrefs {
  deck?: DeckId
  preset?: PresetId
  modeOverride?: 'auto' | LayoutMode
  stageViewMode?: StageLayoutPref
  activeFocusTool?: FocusToolSlotId
  row1ViewMode?: RowLayoutPref
  activeRow1Slot?: Row1SlotId
  utilViewMode?: UtilLayoutPref
  activeUtilSlot?: UtilSlotId
  row3ViewMode?: RowLayoutPref
  activeRow3Slot?: Row3SlotId
  sidebarCollapsed?: boolean
  pillPos?: { x: number; y: number }
  slotRepoBindings?: Partial<Record<NativeSlotId, string[]>>
  theme?: LegacyThemeId
  observatoryWorld?: ObservatoryWorld
  tintShield?: TintShieldLevel
  tintShieldExplicit?: boolean
  fxTier?: UiConfig['fxTier']
  companionStyle?: CompanionStyle
  sound?: boolean
  xListUrl?: string
  panoRowWeights?: [number, number, number]
  commandWidthFrac?: number
}

export function expandEnvVars(value: string, env: NodeJS.ProcessEnv = process.env): string {
  return value.replace(/%([^%]+)%/g, (match, name: string) => {
    const found = env[name] ?? env[name.toUpperCase()]
    return found !== undefined ? found : match
  })
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function deepMerge<T>(base: T, override: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return (override === undefined ? base : override) as T
  }
  const out: Record<string, unknown> = { ...base }
  for (const [k, v] of Object.entries(override)) {
    if (v === undefined) continue
    if (isPlainObject(out[k]) && isPlainObject(v)) {
      out[k] = deepMerge(out[k], v)
    } else {
      out[k] = v
    }
  }
  return out as T
}

export function resolveConfigFile(rootDir: string, hostname = os.hostname()): {
  filePath: string
  isExampleFallback: boolean
} {
  const hostPath = path.join(rootDir, `config.local.${hostname}.json`)
  if (fs.existsSync(hostPath)) return { filePath: hostPath, isExampleFallback: false }

  const localPath = path.join(rootDir, 'config.local.json')
  if (fs.existsSync(localPath)) return { filePath: localPath, isExampleFallback: false }

  return { filePath: path.join(rootDir, 'config.example.json'), isExampleFallback: true }
}

export function loadConfig(
  rootDir: string,
  hostname = os.hostname(),
  overrideFilePath?: string
): LoadedConfig {
  const examplePath = path.join(rootDir, 'config.example.json')
  const base = JSON.parse(fs.readFileSync(examplePath, 'utf-8')) as BridgeConfig
  const resolved =
    overrideFilePath && fs.existsSync(overrideFilePath)
      ? { filePath: path.resolve(overrideFilePath), isExampleFallback: false }
      : resolveConfigFile(rootDir, hostname)
  const { filePath, isExampleFallback } = resolved
  let merged = base
  if (!isExampleFallback) {
    const safe = readJsonSafe<Partial<BridgeConfig>>(filePath, {})
    merged = overrideFilePath ? ({ ...base, ...safe.value, apps: safe.value.apps ?? base.apps } as BridgeConfig) : deepMerge(base, safe.value)
  }

  // 展开环境变量路径
  const apps: Record<string, AppEntry> = {}
  for (const [k, entry] of Object.entries(merged.apps)) {
    apps[k] = {
      ...entry,
      exe: expandEnvVars(entry.exe),
      vaults: entry.vaults?.map((v) => expandEnvVars(v))
    }
  }
  const config: BridgeConfig = {
    ...merged,
    apps,
    vpn: {
      ...merged.vpn,
      exe: expandEnvVars(merged.vpn.exe),
      configDir: expandEnvVars(merged.vpn.configDir)
    },
    repos: merged.repos.map((r) => {
      const expanded = expandEnvVars(r.path)
      return { ...r, path: expanded === '.' ? rootDir : path.isAbsolute(expanded) ? expanded : path.resolve(rootDir, expanded) }
    }),
    ui: {
      ...merged.ui,
      theme: normalizeThemeId(merged.ui?.theme)
    }
  }

  return { config, configPath: filePath, machine: hostname, isExampleFallback }
}

function stateFilePath(rootDir: string, hostname: string): string {
  return path.join(rootDir, '.starbridge-state', `layout.${hostname}.json`)
}

export function loadDisplayPrefs(
  rootDir: string,
  displaySig: string,
  hostname = os.hostname()
): PersistedLayoutPrefs | null {
  const file = stateFilePath(rootDir, hostname)
  const safe = readJsonSafe<Record<string, PersistedLayoutPrefs>>(file, {})
  return safe.value[displaySig] ?? null
}

export function saveDisplayPrefs(
  rootDir: string,
  displaySig: string,
  prefs: PersistedLayoutPrefs,
  hostname = os.hostname()
): void {
  const file = stateFilePath(rootDir, hostname)
  const safe = readJsonSafe<Record<string, PersistedLayoutPrefs>>(file, {})
  const all = { ...safe.value, [displaySig]: { ...safe.value[displaySig], ...prefs } }
  writeJsonAtomic(file, all)
}

/** 将调整后的项目仓库列表原子写回本机 config.local.<电脑名>.json（不改动公开模板） */
export function saveLocalRepos(
  rootDir: string,
  repos: RepoEntry[],
  hostname = os.hostname()
): void {
  const hostPath = path.join(rootDir, `config.local.${hostname}.json`)
  const target = fs.existsSync(hostPath) ? hostPath : path.join(rootDir, 'config.local.json')
  const safe = readJsonSafe<Record<string, unknown>>(target, {})
  const cur: Record<string, unknown> = { ...safe.value }
  const normalized = repos.map((r) => ({
    name: r.name,
    path: path.resolve(r.path).toLowerCase() === path.resolve(rootDir).toLowerCase() ? '.' : r.path
  }))
  cur.repos = normalized
  writeJsonAtomic(target, cur)
}

/** 将全套嵌入式网页与飞书妙记 URL 原子写回本机 config.local.<电脑名>.json（绝不改动公开模板） */
export function saveLocalWebUrls(
  rootDir: string,
  urls: { feishuWiki: string; githubHome: string; xList: string; minutesUrl?: string },
  hostname = os.hostname()
): void {
  const hostPath = path.join(rootDir, `config.local.${hostname}.json`)
  const target = fs.existsSync(hostPath) ? hostPath : path.join(rootDir, 'config.local.json')
  const safe = readJsonSafe<Record<string, unknown>>(target, {})
  const cur: Record<string, unknown> = { ...safe.value }
  const prevWeb = isPlainObject(cur.web) ? cur.web : {}
  cur.web = {
    ...prevWeb,
    feishuWiki: urls.feishuWiki,
    githubHome: urls.githubHome,
    xList: urls.xList
  }
  if (urls.minutesUrl !== undefined) {
    const prevApps = isPlainObject(cur.apps) ? { ...cur.apps } : {}
    const prevFeishu = isPlainObject(prevApps.feishu) ? { ...prevApps.feishu } : {}
    prevFeishu.minutesUrl = urls.minutesUrl
    prevApps.feishu = prevFeishu
    cur.apps = prevApps
  }
  writeJsonAtomic(target, cur)
}

/** 将可视化选择的外部软件或独立代理 .exe 路径原子写回本机 config.local.<电脑名>.json（零触碰公开模板） */
export function saveLocalAppExe(
  rootDir: string,
  appId: string,
  exePath: string,
  hostname = os.hostname()
): void {
  const hostPath = path.join(rootDir, `config.local.${hostname}.json`)
  const target = fs.existsSync(hostPath) ? hostPath : path.join(rootDir, 'config.local.json')
  const safe = readJsonSafe<Record<string, unknown>>(target, {})
  const cur: Record<string, unknown> = { ...safe.value }

  if (appId === 'vpn') {
    const prevVpn = isPlainObject(cur.vpn) ? { ...cur.vpn } : {}
    prevVpn.exe = exePath
    cur.vpn = prevVpn
  } else {
    const prevApps = isPlainObject(cur.apps) ? { ...cur.apps } : {}
    const prevEntry = isPlainObject(prevApps[appId]) ? { ...(prevApps[appId] as Record<string, unknown>) } : {}
    prevEntry.exe = exePath
    prevApps[appId] = prevEntry
    if (appId === 'antigravity') {
      const prevAg2 = isPlainObject(prevApps.antigravity2)
        ? { ...(prevApps.antigravity2 as Record<string, unknown>) }
        : {}
      prevAg2.exe = exePath
      prevApps.antigravity2 = prevAg2
    }
    cur.apps = prevApps
  }

  writeJsonAtomic(target, cur)
}
