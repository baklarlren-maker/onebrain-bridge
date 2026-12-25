import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import { promisify } from 'node:util'
import type { RepoEntry } from '../config'
import type { RepoStatus } from '../../shared/types'

const execFileAsync = promisify(execFile)

export interface ParsedGitPorcelain {
  branch?: string
  ahead: number
  behind: number
  changes: number
}

/** 纯函数：解析 `git status --porcelain=v2 --branch` 输出 */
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

export async function scanRepo(repo: RepoEntry): Promise<RepoStatus> {
  if (!fs.existsSync(repo.path)) {
    return { name: repo.name, path: repo.path, ahead: 0, behind: 0, changes: 0, error: '目录不存在' }
  }

  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', repo.path, 'status', '--porcelain=v2', '--branch'],
      { timeout: 5000, windowsHide: true }
    )
    const parsed = parsePorcelainV2(stdout)

    let lastCommit: RepoStatus['lastCommit']
    try {
      const logRes = await execFileAsync(
        'git',
        ['-C', repo.path, 'log', '-1', '--format=%h%x1f%s%x1f%ci'],
        { timeout: 5000, windowsHide: true }
      )
      const [hash, subject, date] = logRes.stdout.trim().split('\x1f')
      if (hash) lastCommit = { hash, subject: subject ?? '', date: date ?? '' }
    } catch {
      // 新仓库无 commit 时忽略
    }

    return {
      name: repo.name,
      path: repo.path,
      branch: parsed.branch,
      ahead: parsed.ahead,
      behind: parsed.behind,
      changes: parsed.changes,
      lastCommit
    }
  } catch (err) {
    return {
      name: repo.name,
      path: repo.path,
      ahead: 0,
      behind: 0,
      changes: 0,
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
