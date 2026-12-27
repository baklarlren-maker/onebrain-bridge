import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { RepoEntry } from '../config'
import type { GitRepoActionKind, GitRepoActionResult, RepoStatus } from '../../shared/types'

const execFileAsync = promisify(execFile)
const FETCH_STALE_MS = 15 * 60 * 1000
const lastFetchByRepo = new Map<string, number>()

const SENSITIVE_FILE_PATTERNS = [
  /(^|[\\/])config\.local(\.[^\\/]+)?\.json$/i,
  /(^|[\\/])\.starbridge-state([\\/]|$)/i,
  /(^|[\\/])\.env(\.[^\\/]+)?$/i,
  /(^|[\\/])bridge\.json$/i,
  /\.(pem|key|p12|pfx|secret)$/i,
  /(^|[\\/])credentials\.json$/i
]

export interface ParsedGitPorcelain {
  branch?: string
  ahead: number
  behind: number
  changes: number
}

/** 纯函数：解析 `git status --porcelain=v2 --branch` 输出（保持与既有单测 100% 兼容） */
export function parsePorcelainV2(stdout: string): ParsedGitPorcelain {
  let branch: string | undefined
  let ahead = 0
  let behind = 0
  let changes = 0

  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trimEnd()
    if (!line) continue
    if (line.startsWith('# branch.head ')) {
      branch = line.slice('# branch.head '.length).trim()
    } else if (line.startsWith('# branch.ab ')) {
      const m = line.match(/\+(\d+)\s+-(\d+)/)
      if (m) {
        ahead = Number(m[1])
        behind = Number(m[2])
      }
    } else if (
      line.startsWith('1 ') ||
      line.startsWith('2 ') ||
      line.startsWith('u ') ||
      line.startsWith('? ')
    ) {
      changes += 1
    }
  }

  return { branch, ahead, behind, changes }
}

/** 纯函数：从 porcelain=v2 输出提取变更文件相对路径列表 */
export function parsePorcelainV2Files(stdout: string, limit = 12): string[] {
  const files: string[] = []
  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trimEnd()
    if (!line) continue
    if (line.startsWith('? ')) {
      files.push(line.slice(2).trim())
    } else if (line.startsWith('1 ')) {
      // 1 XY sub mH mI mW hH hI path
      const parts = line.split(' ')
      if (parts.length >= 9) files.push(parts.slice(8).join(' '))
    } else if (line.startsWith('2 ')) {
      const tabParts = line.split('\t')
      const head = tabParts[0].split(' ')
      if (head.length >= 10) files.push(head.slice(9).join(' '))
    } else if (line.startsWith('u ')) {
      const parts = line.split(' ')
      if (parts.length >= 11) files.push(parts.slice(10).join(' '))
    }
    if (files.length >= limit) break
  }
  return files
}

/** 纯函数：将 git remote origin URL（HTTPS 或 SSH git@github.com:owner/repo.git）规范化为浏览器可打开的 HTTPS 地址 */
export function normalizeGitRemoteUrl(raw?: string): string | undefined {
  const clean = (raw || '').trim()
  if (!clean) return undefined
  const sshMatch = clean.match(/^git@([^:]+):(.+?)(?:\.git)?$/i)
  if (sshMatch) {
    return `https://${sshMatch[1]}/${sshMatch[2].replace(/^\/+/, '')}`
  }
  const sshUrlMatch = clean.match(/^ssh:\/\/(?:git@)?([^/]+)\/(.+?)(?:\.git)?$/i)
  if (sshUrlMatch) {
    return `https://${sshUrlMatch[1]}/${sshUrlMatch[2]}`
  }
  if (/^https?:\/\//i.test(clean)) {
    return clean.replace(/\.git$/i, '')
  }
  return undefined
}

/** 公开仓零泄露前置检测：拦住本地密钥、租户配置与运行态文件 */
export function detectSensitivePaths(files: string[]): string[] {
  return files.filter((f) => SENSITIVE_FILE_PATTERNS.some((re) => re.test(f)))
}

export async function scanRepo(repo: RepoEntry): Promise<RepoStatus> {
  if (!fs.existsSync(repo.path)) {
    return {
      name: repo.name,
      path: repo.path,
      ahead: 0,
      behind: 0,
      changes: 0,
      changedFiles: [],
      error: '目录不存在'
    }
  }

  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', repo.path, '-c', 'core.quotePath=false', 'status', '--porcelain=v2', '--branch'],
      { timeout: 5000, windowsHide: true }
    )
    const parsed = parsePorcelainV2(stdout)
    const changedFiles = parsePorcelainV2Files(stdout, 12)

    let lastCommit: RepoStatus['lastCommit']
    let remoteUrl: string | undefined
    try {
      const [logRes, remoteRes] = await Promise.all([
        execFileAsync('git', ['-C', repo.path, 'log', '-1', '--format=%h%x1f%s%x1f%ci'], {
          timeout: 5000,
          windowsHide: true
        }).catch(() => ({ stdout: '' })),
        execFileAsync('git', ['-C', repo.path, 'remote', 'get-url', 'origin'], {
          timeout: 3000,
          windowsHide: true
        }).catch(() => ({ stdout: '' }))
      ])
      const [hash, subject, date] = logRes.stdout.trim().split('\x1f')
      if (hash) lastCommit = { hash, subject: subject ?? '', date: date ?? '' }
      remoteUrl = normalizeGitRemoteUrl(remoteRes.stdout)
    } catch {
      // 新仓库无 commit 或无远端时忽略
    }

    const normKey = path.resolve(repo.path).toLowerCase()
    let lastFetchMs = lastFetchByRepo.get(normKey) ?? 0
    if (!lastFetchMs) {
      try {
        const fetchHead = path.join(repo.path, '.git', 'FETCH_HEAD')
        if (fs.existsSync(fetchHead)) {
          lastFetchMs = fs.statSync(fetchHead).mtimeMs
        }
      } catch {
        // ignore
      }
    }
    const needsFetch = lastFetchMs === 0 || Date.now() - lastFetchMs > FETCH_STALE_MS

    return {
      name: repo.name,
      path: repo.path,
      remoteUrl,
      branch: parsed.branch,
      ahead: parsed.ahead,
      behind: parsed.behind,
      changes: parsed.changes,
      changedFiles,
      lastFetchedAt: lastFetchMs > 0 ? new Date(lastFetchMs).toISOString() : undefined,
      needsFetch,
      lastCommit
    }
  } catch (err) {
    return {
      name: repo.name,
      path: repo.path,
      ahead: 0,
      behind: 0,
      changes: 0,
      changedFiles: [],
      error: err instanceof Error ? err.message.split('\n')[0] : '读取失败'
    }
  }
}

export async function scanAllRepos(repos: RepoEntry[]): Promise<RepoStatus[]> {
  return Promise.all(repos.map(scanRepo))
}

export function openRepoInGitHubDesktop(repoPath: string, githubDesktopExe: string): boolean {
  if (!githubDesktopExe || !fs.existsSync(githubDesktopExe)) return false
  try {
    const child = spawn(githubDesktopExe, [repoPath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    })
    child.unref()
    return true
  } catch {
    return false
  }
}

/** 受控安全 Git 执行器：仅接收已登记在白名单 repos 内的仓库路径，用户二次点击确认后执行 */
export async function executeGitRepoAction(
  repo: RepoEntry,
  action: GitRepoActionKind,
  opts: { message?: string; githubDesktopExe?: string } = {}
): Promise<GitRepoActionResult> {
  if (!fs.existsSync(repo.path)) {
    return { ok: false, action, repoPath: repo.path, detail: '仓库目录不存在' }
  }

  if (action === 'open-desktop') {
    const ok = openRepoInGitHubDesktop(repo.path, opts.githubDesktopExe ?? '')
    return {
      ok,
      action,
      repoPath: repo.path,
      detail: ok ? `已在 GitHub Desktop 打开【${repo.name}】` : '未找到 GitHub Desktop 可执行文件'
    }
  }

  try {
    if (action === 'fetch') {
      await execFileAsync('git', ['-C', repo.path, 'fetch', '--prune'], {
        timeout: 20_000,
        windowsHide: true
      })
      lastFetchByRepo.set(path.resolve(repo.path).toLowerCase(), Date.now())
      return { ok: true, action, repoPath: repo.path, detail: `↻ 【${repo.name}】已完成远端 Fetch 检测` }
    }

    if (action === 'pull') {
      const status = await scanRepo(repo)
      if (status.changes > 0) {
        return {
          ok: false,
          action,
          repoPath: repo.path,
          detail: `【${repo.name}】存在 ${status.changes} 处未提交改动，请先 Commit 或在 GitHub Desktop 中暂存后再 Pull`
        }
      }
      const { stdout } = await execFileAsync('git', ['-C', repo.path, 'pull', '--ff-only'], {
        timeout: 25_000,
        windowsHide: true
      })
      lastFetchByRepo.set(path.resolve(repo.path).toLowerCase(), Date.now())
      const summary = stdout.trim().split(/\r?\n/).pop() || '已同步最新远端提交'
      return { ok: true, action, repoPath: repo.path, detail: `⬇ 【${repo.name}】Pull 成功：${summary}` }
    }

    if (action === 'commit') {
      const msg = (opts.message ?? '').replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 140)
      if (!msg) {
        return { ok: false, action, repoPath: repo.path, detail: '请输入清晰的 Commit 提交说明后再确认' }
      }
      const { stdout: rawStatus } = await execFileAsync(
        'git',
        ['-C', repo.path, '-c', 'core.quotePath=false', 'status', '--porcelain=v2', '--branch'],
        { timeout: 6000, windowsHide: true }
      )
      const allFiles = parsePorcelainV2Files(rawStatus, 500)
      if (allFiles.length === 0) {
        return { ok: false, action, repoPath: repo.path, detail: `【${repo.name}】当前工作区干净，无需提交` }
      }
      const blocked = detectSensitivePaths(allFiles)
      if (blocked.length > 0) {
        return {
          ok: false,
          action,
          repoPath: repo.path,
          blockedFiles: blocked,
          detail: `🛡 零泄露护栏拦截到敏感文件（${blocked.slice(0, 3).join(', ')}），请先在 GitHub Desktop 核对 .gitignore`
        }
      }
      await execFileAsync('git', ['-C', repo.path, 'add', '-A'], { timeout: 12_000, windowsHide: true })
      await execFileAsync('git', ['-C', repo.path, 'commit', '-m', msg], {
        timeout: 15_000,
        windowsHide: true
      })
      return { ok: true, action, repoPath: repo.path, detail: `📝 【${repo.name}】Commit 成功：${msg}` }
    }

    if (action === 'push') {
      await execFileAsync('git', ['-C', repo.path, 'push'], {
        timeout: 25_000,
        windowsHide: true
      })
      return { ok: true, action, repoPath: repo.path, detail: `⬆ 【${repo.name}】已安全 Push 至远端仓库` }
    }

    return { ok: false, action, repoPath: repo.path, detail: '未知 Git 操作' }
  } catch (err) {
    const rawMsg =
      err && typeof err === 'object' && 'stderr' in err && typeof err.stderr === 'string' && err.stderr.trim()
        ? err.stderr.trim().split(/\r?\n/)[0]
        : err instanceof Error
          ? err.message.split('\n')[0]
          : '执行失败'
    return { ok: false, action, repoPath: repo.path, detail: `【${repo.name}】${action} 失败：${rawMsg}` }
  }
}
