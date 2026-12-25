import { describe, expect, it } from 'vitest'
import { parsePorcelainV2 } from '../src/main/git/status'

describe('git/status（git status --porcelain=v2 解析）', () => {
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
})
