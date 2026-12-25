import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readJsonSafe, writeJsonAtomic } from './persistence'
import type {
  CompanionStyle,
  DeckId,
  FocusToolSlotId,
  LayoutMode,
  NativeSlotId,
  PresetId,
  StageLayoutPref,
  UtilLayoutPref,
  UtilSlotId
} from '../shared/types'

export interface AppEntry {
  label: string
  exe: string
  args?: string[]
  processNames: string[]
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
  theme: 'deep-space' | 'holo-blueprint' | 'mars-outpost'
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
  utilViewMode?: UtilLayoutPref
  activeUtilSlot?: UtilSlotId
  sidebarCollapsed?: boolean
  pillPos?: { x: number; y: number }
  slotRepoBindings?: Partial<Record<NativeSlotId, string[]>>
  theme?: UiConfig['theme']
  fxTier?: UiConfig['fxTier']
  companionStyle?: CompanionStyle
  sound?: boolean
  xListUrl?: string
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

export function loadConfig(rootDir: string, hostname = os.hostname()): LoadedConfig {
  const examplePath = path.join(rootDir, 'config.example.json')
  const base = JSON.parse(fs.readFileSync(examplePath, 'utf-8')) as BridgeConfig
  const { filePath, isExampleFallback } = resolveConfigFile(rootDir, hostname)
  let merged = base
  if (!isExampleFallback) {
    const safe = readJsonSafe<Partial<BridgeConfig>>(filePath, {})
    merged = deepMerge(base, safe.value)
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
    })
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
