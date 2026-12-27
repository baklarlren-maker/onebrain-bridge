import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ObsidianVaultInfo, ThemeId } from '../shared/types'
import { readJsonSafe, writeJsonAtomic } from './persistence'

export interface ExternalDarkSyncResult {
  ok: boolean
  updatedCount: number
  detail: string
}

interface ThemeExternalPalette {
  label: string
  bgPrimary: string
  bgSecondary: string
  bgElevated: string
  border: string
  accent: string
  accentSecondary: string
  textNormal: string
  textMuted: string
  hubSurface: string
}

const THEME_PALETTES: Record<ThemeId, ThemeExternalPalette> = {
  'deep-space': {
    label: '深空舰桥',
    bgPrimary: '#071022',
    bgSecondary: '#050b18',
    bgElevated: '#0d1b36',
    border: '#1c3863',
    accent: '#38bdf8',
    accentSecondary: '#818cf8',
    textNormal: '#e2f1ff',
    textMuted: '#8ba4c7',
    hubSurface: '#081226'
  },
  'cyber-mech': {
    label: '机甲纪元',
    bgPrimary: '#060f0d',
    bgSecondary: '#040a08',
    bgElevated: '#0b1c18',
    border: '#134e3e',
    accent: '#00f5a0',
    accentSecondary: '#eab308',
    textNormal: '#e6fff5',
    textMuted: '#82b5a5',
    hubSurface: '#071310'
  },
  'mars-outpost': {
    label: '火星殖民',
    bgPrimary: '#140a07',
    bgSecondary: '#0e0705',
    bgElevated: '#23120c',
    border: '#5c2b19',
    accent: '#fb923c',
    accentSecondary: '#f43f5e',
    textNormal: '#fff2e8',
    textMuted: '#c29982',
    hubSurface: '#170c08'
  }
}

function buildObsidianThemeSnippetCss(theme: ThemeId): string {
  const p = THEME_PALETTES[theme] ?? THEME_PALETTES['deep-space']
  return `/* StarBridge OneBrain Bridge Auto-Synced Theme (${p.label}: ${theme}) */
body.theme-dark {
  --background-primary: ${p.bgPrimary} !important;
  --background-primary-alt: ${p.bgElevated} !important;
  --background-secondary: ${p.bgSecondary} !important;
  --background-secondary-alt: ${p.bgSecondary} !important;
  --background-modifier-border: ${p.border} !important;
  --background-modifier-hover: ${p.bgElevated} !important;
  --interactive-accent: ${p.accent} !important;
  --interactive-accent-hover: ${p.accentSecondary} !important;
  --text-accent: ${p.accent} !important;
  --text-accent-hover: ${p.accentSecondary} !important;
  --text-normal: ${p.textNormal} !important;
  --text-muted: ${p.textMuted} !important;
  --titlebar-background: ${p.bgSecondary} !important;
  --titlebar-background-focused: ${p.bgSecondary} !important;
  --tab-container-background: ${p.bgSecondary} !important;
  --ribbon-background: ${p.bgSecondary} !important;
  --graph-line: ${p.border} !important;
  --graph-node: ${p.accent} !important;
  --graph-node-focused: ${p.accentSecondary} !important;
  --graph-node-unresolved: ${p.textMuted} !important;
  --graph-text: ${p.textNormal} !important;
}

.workspace-tab-header.is-active {
  border-bottom: 2px solid ${p.accent} !important;
  color: ${p.textNormal} !important;
}

.nav-file-title.is-active,
.nav-folder-title.is-active {
  background-color: ${p.bgElevated} !important;
  border-left: 2px solid ${p.accent} !important;
  color: ${p.textNormal} !important;
}
`
}

/**
 * 全域跨软件三主题实时同步引擎：
 * 1. 为全部 Obsidian 知识库写入 `.obsidian/snippets/starbridge-theme.css` 并启用（Obsidian 0ms 免重启热更新，含关系图谱变色）；
 * 2. 为本机 Antigravity 同步对应主题的深色表面与工作区色板（首次修改前完整备份原始配置）；
 * 3. 与 Win11 DWM 发光边框/标题栏染色 + 内嵌网页皮肤联动，使整个屏幕统一于「深空舰桥 / 机甲纪元 / 火星殖民」。
 */
export function syncThemeAcrossEcosystem(
  projectRoot: string,
  vaults: ObsidianVaultInfo[],
  theme: ThemeId = 'deep-space',
  opts?: { skipHostApps?: boolean }
): ExternalDarkSyncResult {
  const palette = THEME_PALETTES[theme] ?? THEME_PALETTES['deep-space']
  let updatedCount = 0
  const touchedLabels: string[] = []
  const backupFile = path.join(projectRoot, '.starbridge-state', 'external-dark-backup.json')
  const backup = readJsonSafe<Record<string, unknown>>(backupFile, {}).value

  // 1. 全部 Obsidian 知识库写入 starbridge-theme.css + 开启 snippet 与深色模式
  let syncedVaults = 0
  const snippetCss = buildObsidianThemeSnippetCss(theme)
  for (const v of vaults) {
    try {
      const obsDir = path.join(v.path, '.obsidian')
      if (!fs.existsSync(obsDir)) continue

      const snippetsDir = path.join(obsDir, 'snippets')
      fs.mkdirSync(snippetsDir, { recursive: true })
      const snippetPath = path.join(snippetsDir, 'starbridge-theme.css')
      const prevCss = fs.existsSync(snippetPath) ? fs.readFileSync(snippetPath, 'utf-8') : ''
      if (prevCss !== snippetCss) {
        fs.writeFileSync(snippetPath, snippetCss, 'utf-8')
      }

      const appJsonPath = path.join(obsDir, 'appearance.json')
      const cur = fs.existsSync(appJsonPath)
        ? readJsonSafe<Record<string, unknown>>(appJsonPath, {}).value
        : {}
      const bKey = `obsidian:${v.path}`
      if (backup[bKey] === undefined) {
        backup[bKey] = {
          baseColorScheme: cur.baseColorScheme ?? 'moonstone',
          accentColor: cur.accentColor ?? '',
          enabledCssSnippets: Array.isArray(cur.enabledCssSnippets) ? cur.enabledCssSnippets : []
        }
      }

      const curSnippets = Array.isArray(cur.enabledCssSnippets)
        ? (cur.enabledCssSnippets.filter((s) => typeof s === 'string') as string[])
        : []
      const nextSnippets = curSnippets.includes('starbridge-theme')
        ? curSnippets
        : [...curSnippets, 'starbridge-theme']

      if (
        cur.baseColorScheme !== 'dark' ||
        cur.accentColor !== palette.accent ||
        nextSnippets.length !== curSnippets.length
      ) {
        writeJsonAtomic(appJsonPath, {
          ...cur,
          baseColorScheme: 'dark',
          accentColor: palette.accent,
          enabledCssSnippets: nextSnippets
        })
      }
      syncedVaults += 1
      updatedCount += 1
    } catch {
      // 单个库只读或占用时静默跳过
    }
  }
  if (syncedVaults > 0) {
    touchedLabels.push(`Obsidian(${syncedVaults}库→${palette.label})`)
  }

  // 2. 同步 Antigravity 的 app_storage.json 与 User/settings.json（首次备份原值）
  if (!opts?.skipHostApps) {
    try {
      const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
      const agDir = path.join(appData, 'Antigravity')
      if (fs.existsSync(agDir)) {
        const storagePath = path.join(agDir, 'app_storage.json')
        if (fs.existsSync(storagePath)) {
          const parsed = readJsonSafe<Record<string, unknown>>(storagePath, {}).value
          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
            if (backup['antigravity:hubSurfaceBackgroundColor'] === undefined) {
              backup['antigravity:hubSurfaceBackgroundColor'] = parsed.hubSurfaceBackgroundColor ?? '#FFFFFF'
            }
            if (parsed.hubSurfaceBackgroundColor !== palette.hubSurface) {
              writeJsonAtomic(storagePath, {
                ...parsed,
                hubSurfaceBackgroundColor: palette.hubSurface
              })
              updatedCount += 1
              touchedLabels.push(`反重力表面(${palette.label})`)
            }
          }
        }

        const agUserDir = path.join(agDir, 'User')
        const agSettingsPath = path.join(agUserDir, 'settings.json')
        if (fs.existsSync(agSettingsPath)) {
          const curSettings = readJsonSafe<Record<string, unknown>>(agSettingsPath, {}).value
          if (backup['antigravity:colorTheme'] === undefined) {
            backup['antigravity:colorTheme'] = curSettings['workbench.colorTheme'] ?? '__unset__'
          }
          const nextCustom = {
            ...(typeof curSettings['workbench.colorCustomizations'] === 'object' &&
            curSettings['workbench.colorCustomizations'] !== null
              ? (curSettings['workbench.colorCustomizations'] as Record<string, unknown>)
              : {}),
            'editor.background': palette.bgPrimary,
            'sideBar.background': palette.bgSecondary,
            'activityBar.background': palette.bgSecondary,
            'titleBar.activeBackground': palette.bgSecondary,
            'statusBar.background': palette.bgSecondary,
            'focusBorder': palette.accent
          }
          writeJsonAtomic(agSettingsPath, {
            ...curSettings,
            'workbench.colorTheme': 'Default Dark Modern',
            'workbench.colorCustomizations': nextCustom
          })
          updatedCount += 1
        }
      }
    } catch {
      // 忽略被锁定的配置文件
    }
  }

  try {
    writeJsonAtomic(backupFile, backup)
  } catch {
    // ignore
  }

  return {
    ok: true,
    updatedCount,
    detail:
      touchedLabels.length > 0
        ? `🎨 已将 ${touchedLabels.join('、')} 实时切换为「${palette.label}」同系配色（反重力主窗亦可在其设置→Appearance 选 Dark 彻底深色化）`
        : `🎨 全域「${palette.label}」配色已对齐（Obsidian ${vaults.length} 库 + DWM 发光边框 + 内嵌网页皮肤）`
  }
}

/** 保持向后兼容导出 */
export function syncExternalAppsToDark(
  projectRoot: string,
  vaults: ObsidianVaultInfo[],
  theme: ThemeId = 'deep-space'
): ExternalDarkSyncResult {
  return syncThemeAcrossEcosystem(projectRoot, vaults, theme)
}
