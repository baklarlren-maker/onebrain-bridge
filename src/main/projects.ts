import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { RepoEntry } from './config'
import { normalizeGitRemoteUrl, parsePorcelainV2 } from './git/status'
import type { ProjectCardData } from '../shared/types'

const execFileAsync = promisify(execFile)

function countMdFiles(dir: string): number {
  if (!fs.existsSync(dir)) return 0
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.md') && d.name.toLowerCase() !== 'readme.md')
      .length
  } catch {
    return 0
  }
}

function extractStageSummary(repoPath: string): { summary?: string; inboxCount?: number } {
  // 1. 长篇写作 / 知识库结构：读 00-Inbox 数量 + README 路线图段落
  const inboxDir = path.join(repoPath, '00-Inbox')
  const hasNovelStructure = fs.existsSync(inboxDir) || fs.existsSync(path.join(repoPath, '02-Manuscript'))
  if (hasNovelStructure) {
    const inboxCount = countMdFiles(inboxDir)
    let summary = '世界观与分卷连载推进中'
    const readme = path.join(repoPath, 'README.md')
    if (fs.existsSync(readme)) {
      try {
        const text = fs.readFileSync(readme, 'utf-8')
        const m = text.match(/(?:路线图|当前阶段|第一卷|五阶|星级)[^\n]{0,80}/)
        if (m) summary = m[0].replace(/[#*`|>]/g, '').trim()
      } catch {
        // ignore
      }
    }
    return { summary, inboxCount }
  }

  // 2. 内容生产工坊结构（含 log.md / _index.md / inbox）
  const logFile = path.join(repoPath, 'log.md')
  const ipInbox = path.join(repoPath, 'inbox')
  if (fs.existsSync(logFile) || fs.existsSync(path.join(repoPath, '_index.md'))) {
    const inboxCount = fs.existsSync(ipInbox) ? countMdFiles(ipInbox) : undefined
    let summary = '全链路内容生产工作区'
    if (fs.existsSync(logFile)) {
      try {
        const lines = fs
          .readFileSync(logFile, 'utf-8')
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 4 && !l.startsWith('---'))
        const latest = lines.find((l) => /^##\s|\d{4}-\d{2}-\d{2}|^-/.test(l)) ?? lines[0]
        if (latest) summary = latest.replace(/^[#\-*>\s]+/, '').slice(0, 72)
      } catch {
        // ignore
      }
    }
    return { summary, inboxCount }
  }

  // 3. 星桥 · OneBrain Bridge：读 package.json 版本与阶段状态
  const pkgPath = path.join(repoPath, 'package.json')
  if (fs.existsSync(pkgPath) && fs.existsSync(path.join(repoPath, 'config.example.json'))) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string }
      return { summary: `v${pkg.version ?? '0.1.0'} · v4 跨格磁吸与 METR 编队运行中` }
    } catch {
      return { summary: 'v4 全链路已就绪' }
    }
  }

  // 4. 通用仓库：读 README 首标题
  const readmePath = path.join(repoPath, 'README.md')
  if (fs.existsSync(readmePath)) {
    try {
      const firstHeading = fs
        .readFileSync(readmePath, 'utf-8')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.startsWith('# '))
      if (firstHeading) return { summary: firstHeading.replace(/^#\s+/, '').slice(0, 48) }
    } catch {
      // ignore
    }
  }

  return {}
}

export async function scanProjectCard(repo: RepoEntry, _idx: number): Promise<ProjectCardData> {
  const normPath = path.resolve(repo.path).toLowerCase()
  const id = `proj-${crypto.createHash('sha1').update(normPath).digest('hex').slice(0, 8)}`
  const hasObsidianVault = fs.existsSync(path.join(repo.path, '.obsidian'))
  const vaultName = hasObsidianVault ? path.basename(repo.path) : undefined
  const continuePrompt = `请读取【${repo.name}】（路径：${repo.path}）的最新提交、工作区状态和进度文件，用 3 条要点总结当前进展，并立即给出下一步可执行方案准备推进。`

  if (!fs.existsSync(repo.path)) {
    return {
      id,
      name: repo.name,
      repoPath: repo.path,
      vaultName,
      ahead: 0,
      behind: 0,
      changes: 0,
      commits: [],
      continuePrompt,
      error: '目录不存在'
    }
  }

  try {
    const [statusRes, logRes, remoteRes] = await Promise.all([
      execFileAsync('git', ['-C', repo.path, 'status', '--porcelain=v2', '--branch'], {
        timeout: 5000,
        windowsHide: true
      }),
      execFileAsync('git', ['-C', repo.path, 'log', '-5', '--format=%h%x1f%s%x1f%cr'], {
        timeout: 5000,
        windowsHide: true
      }).catch(() => ({ stdout: '' })),
      execFileAsync('git', ['-C', repo.path, 'remote', 'get-url', 'origin'], {
        timeout: 3000,
        windowsHide: true
      }).catch(() => ({ stdout: '' }))
    ])

    const parsed = parsePorcelainV2(statusRes.stdout)
    const remoteUrl = normalizeGitRemoteUrl(remoteRes.stdout)
    const commits = logRes.stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [hash, subject, date] = line.split('\x1f')
        return { hash: hash ?? '', subject: subject ?? '', date: date ?? '' }
      })

    const extra = extractStageSummary(repo.path)
    return {
      id,
      name: repo.name,
      repoPath: repo.path,
      remoteUrl,
      vaultName,
      branch: parsed.branch,
      ahead: parsed.ahead,
      behind: parsed.behind,
      changes: parsed.changes,
      commits,
      lastActive: commits[0]?.date,
      stageSummary: extra.summary,
      inboxCount: extra.inboxCount,
      continuePrompt
    }
  } catch (err) {
    return {
      id,
      name: repo.name,
      repoPath: repo.path,
      vaultName,
      ahead: 0,
      behind: 0,
      changes: 0,
      commits: [],
      continuePrompt,
      error: err instanceof Error ? err.message.split('\n')[0] : '读取失败'
    }
  }
}

export async function scanAllProjectCards(repos: RepoEntry[]): Promise<ProjectCardData[]> {
  return Promise.all(repos.map((r, i) => scanProjectCard(r, i)))
}
