import { describe, expect, it } from 'vitest'
import {
  detectSensitivePaths,
  normalizeGitRemoteUrl,
  parsePorcelainV2,
  parsePorcelainV2Files
} from '../src/main/git/status'

describe('git/status（git status --porcelain=v2 解析与零泄露护栏）', () => {
  it('解析分支名、ahead/behind 与各类未提交变更', () => {
    const sample = [
      '# branch.oid 1234567890abcdef',
      '# branch.head main',
      '# branch.upstream origin/main',
      '# branch.ab +3 -1',
      '1 .M N... 100644 100644 100644 aaa bbb src/a.ts',
      '2 R. N... 100644 100644 100644 aaa bbb R100 src/new.ts\tsrc/old.ts',
      '? untracked.md',
      ''
    ].join('\n')

    expect(parsePorcelainV2(sample)).toEqual({
      branch: 'main',
      ahead: 3,
      behind: 1,
      changes: 3
    })
    expect(parsePorcelainV2Files(sample)).toEqual(['src/a.ts', 'src/new.ts', 'untracked.md'])
  })

  it('干净仓库返回全 0', () => {
    const sample = '# branch.head main\n# branch.ab +0 -0\n'
    expect(parsePorcelainV2(sample)).toEqual({
      branch: 'main',
      ahead: 0,
      behind: 0,
      changes: 0
    })
  })

  it('公开仓敏感文件检测准确拦截 config.local / .env / .starbridge-state / 私钥', () => {
    const files = [
      'src/main/index.ts',
      'config.local.DESKTOP-123.json',
      '.starbridge-state/board.jsonl',
      '.env.local',
      'certs/private.key'
    ]
    const blocked = detectSensitivePaths(files)
    expect(blocked).toEqual([
      'config.local.DESKTOP-123.json',
      '.starbridge-state/board.jsonl',
      '.env.local',
      'certs/private.key'
    ])
  })

  it('normalizeGitRemoteUrl 将 SSH 与 HTTPS git 远端统一转换为可直开网页 URL', () => {
    expect(normalizeGitRemoteUrl('git@github.com:owner/repo.git')).toBe('https://github.com/owner/repo')
    expect(normalizeGitRemoteUrl('https://github.com/owner/repo.git\n')).toBe('https://github.com/owner/repo')
    expect(normalizeGitRemoteUrl('ssh://git@github.com/owner/repo.git')).toBe('https://github.com/owner/repo')
    expect(normalizeGitRemoteUrl('')).toBeUndefined()
  })
})
