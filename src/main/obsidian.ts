import fs from 'node:fs'
import path from 'node:path'
import type { ObsidianVaultInfo } from '../shared/types'

/**
 * 自动读取本机 Obsidian 注册的全部 Vault，并与配置项合并去重（支持中文目录名）。
 */
export function discoverObsidianVaults(
  configuredPaths: string[] = [],
  appDataDir = process.env.APPDATA || ''
): ObsidianVaultInfo[] {
  const seen = new Set<string>()
  const out: ObsidianVaultInfo[] = []

  const add = (rawPath: string): void => {
    const clean = rawPath.trim()
    if (!clean) return
    const key = clean.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push({ name: path.basename(clean) || clean, path: clean })
  }

  for (const p of configuredPaths) add(p)

  if (appDataDir) {
    const obsJson = path.join(appDataDir, 'obsidian', 'obsidian.json')
    if (fs.existsSync(obsJson)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(obsJson, 'utf-8')) as {
          vaults?: Record<string, { path?: string }>
        }
        for (const v of Object.values(parsed.vaults ?? {})) {
          if (v?.path) add(v.path)
        }
      } catch {
        // ignore invalid obsidian.json
      }
    }
  }

  return out
}
