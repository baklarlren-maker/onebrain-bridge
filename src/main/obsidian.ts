import fs from 'node:fs'
import path from 'node:path'
import type { ObsidianNoteBrief, ObsidianVaultInfo } from '../shared/types'

const SKIP_DIRS = new Set(['.obsidian', '.git', '.trash', 'node_modules', '.stfolder'])

/** 轻量读取指定 Obsidian 库最近修改的 N 篇 Markdown 笔记（用于小框关键内容直达预览） */
export function getRecentVaultNotes(vaultPath: string, limit = 5): ObsidianNoteBrief[] {
  if (!vaultPath || !fs.existsSync(vaultPath)) return []
  const notes: ObsidianNoteBrief[] = []

  const walk = (dir: string, depth: number): void => {
    if (depth > 3 || notes.length > 200) return
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const ent of entries) {
      if (ent.name.startsWith('.') && ent.isDirectory()) continue
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) walk(path.join(dir, ent.name), depth + 1)
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
        const fullPath = path.join(dir, ent.name)
        try {
          const st = fs.statSync(fullPath)
          notes.push({
            name: ent.name.replace(/\.md$/i, ''),
            relPath: path.relative(vaultPath, fullPath),
            fullPath,
            mtimeMs: st.mtimeMs
          })
        } catch {
          // ignore unreadable file
        }
      }
    }
  }

  walk(vaultPath, 0)
  return notes.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit)
}

/**
 * 自动读取本机 Obsidian 注册的全部 Vault，并与配置项合并去重（支持中文目录名与最近笔记摘要）。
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
    out.push({
      name: path.basename(clean) || clean,
      path: clean,
      recentNotes: getRecentVaultNotes(clean, 5)
    })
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
