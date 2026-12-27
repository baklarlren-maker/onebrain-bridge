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

/** 生成可在 Obsidian 客户端内直接定位打开某篇笔记的 obsidian:// 协议链接（避免用系统记事本打开） */
export function buildObsidianFileUri(vaultName: string, relPath: string): string {
  const cleanRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\.md$/i, '')
  return `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(cleanRel)}`
}

/** 清理文件名非法字符，保证跨 Windows/macOS 安全落盘 */
export function sanitizeObsidianNoteTitle(raw: string): string {
  const cleaned = (raw || '情报摘录')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-+/g, '-')
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .slice(0, 68)
  return cleaned || '情报摘录'
}

/**
 * 将前沿情报一键沉淀进用户显式选定的 Obsidian 知识库收件箱：
 * - 若目标库已有 `00-Inbox/` 目录则优先写入 `00-Inbox/`，否则写入 `StarBridge-Inbox/`；
 * - 自动附带 YAML Frontmatter（来源、原文链接、评分、采集时间）并返回 `obsidian://open` 直达 URI。
 */
export function saveIntelNoteToVault(
  vaultPath: string,
  item: {
    title: string
    url: string
    source: string
    summary?: string
    meta?: string
    score?: number
  }
): {
  ok: boolean
  notePath?: string
  relPath?: string
  obsidianUri?: string
  inboxFolder?: string
  detail: string
} {
  if (!vaultPath || !fs.existsSync(vaultPath)) {
    return { ok: false, detail: '目标 Obsidian 知识库目录不存在' }
  }
  const vaultName = path.basename(vaultPath) || vaultPath
  const inboxZero = path.join(vaultPath, '00-Inbox')
  const inboxFolder = fs.existsSync(inboxZero) ? '00-Inbox' : 'StarBridge-Inbox'
  const targetDir = path.join(vaultPath, inboxFolder)
  fs.mkdirSync(targetDir, { recursive: true })

  const now = new Date()
  const dateTag = now.toISOString().slice(0, 10)
  const safeTitle = sanitizeObsidianNoteTitle(item.title)
  const fileName = `${dateTag}_${safeTitle}.md`
  const fullPath = path.join(targetDir, fileName)
  const relPath = path.relative(vaultPath, fullPath)

  const yamlTitle = item.title.replace(/"/g, '\\"')
  const lines = [
    '---',
    `title: "${yamlTitle}"`,
    `source: "${item.source}"`,
    `url: "${item.url}"`,
    ...(item.meta ? [`meta: "${item.meta.replace(/"/g, '\\"')}"`] : []),
    ...(typeof item.score === 'number' ? [`score: ${item.score}`] : []),
    `saved_at: "${now.toISOString()}"`,
    'tags:',
    '  - starbridge',
    '  - intel-radar',
    '---',
    '',
    `# ${item.title}`,
    '',
    `- **情报来源**：${item.meta || item.source}`,
    `- **原文链接**：[${item.url}](${item.url})`,
    `- **收藏时间**：${now.toLocaleString('zh-CN', { hour12: false })}`,
    '',
    '## 核心摘要',
    '',
    item.summary?.trim() || '（暂无原始摘要，点击上方原文链接查看完整仓库或论文内容）',
    '',
    '## 研究与落地笔记',
    '',
    '- '
  ]

  fs.writeFileSync(fullPath, lines.join('\n'), 'utf-8')
  const obsidianUri = buildObsidianFileUri(vaultName, relPath)
  return {
    ok: true,
    notePath: fullPath,
    relPath,
    obsidianUri,
    inboxFolder,
    detail: `已存入「${vaultName}/${inboxFolder}」`
  }
}
