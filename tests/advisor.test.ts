import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  diagnoseGitRepoInPlainChinese,
  diagnoseObsidianIngestInPlainChinese,
  executeBatchGuidedGitOptions,
  executeGuidedGitOption,
  executeGuidedObsidianIngest,
  explainFileInPlainChinese,
  isSoftwareConfigPath
} from '../src/main/advisor'
import type { ObsidianVaultInfo } from '../src/shared/types'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'starbridge-advisor-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('v5.3 Plain-Chinese 1+2 Git & Universal Obsidian Ingest Decision Advisor', () => {
  it('classifies core content vs software config paths and translates file meanings into plain Chinese', () => {
    expect(isSoftwareConfigPath('.obsidian/appearance.json')).toBe(true)
    expect(isSoftwareConfigPath('02_知识/主动推理.md')).toBe(false)

    const obsApp = explainFileInPlainChinese('.obsidian\\app.json', 'M')
    expect(obsApp.statusZh).toBe('修改内容')
    expect(obsApp.group).toBe('config')
    expect(obsApp.meaningZh).toContain('Obsidian 编辑器')

    const docxFile = explainFileInPlainChinese('wiki/00_终极总控大典.docx', 'M')
    expect(docxFile.group).toBe('core')
    expect(docxFile.meaningZh).toContain('Word 正式排版文档')

    const mdChapter = explainFileInPlainChinese('03_项目/第三章_星舰起航.md', '?')
    expect(mdChapter.statusZh).toBe('新增文件')
    expect(mdChapter.group).toBe('core')
    expect(mdChapter.meaningZh).toContain('第三章_星舰起航')
  })

  it('diagnoses mixed core + .obsidian changes, offers commit-core-only-push, and supports skip-now / batch execution', async () => {
    const repoDir = makeTempDir()
    execFileSync('git', ['init', '-b', 'main'], { cwd: repoDir })
    execFileSync('git', ['config', 'user.email', 'test@starbridge.local'], { cwd: repoDir })
    execFileSync('git', ['config', 'user.name', 'StarBridge Test'], { cwd: repoDir })

    fs.writeFileSync(path.join(repoDir, 'README.md'), '# Init\n', 'utf-8')
    execFileSync('git', ['add', '.'], { cwd: repoDir })
    execFileSync('git', ['commit', '-m', 'chore: init'], { cwd: repoDir })

    // Create 1 core note + 1 .obsidian config change
    fs.mkdirSync(path.join(repoDir, '.obsidian'), { recursive: true })
    fs.mkdirSync(path.join(repoDir, '02_知识'), { recursive: true })
    fs.writeFileSync(path.join(repoDir, '.obsidian', 'appearance.json'), '{"baseColorScheme":"dark"}', 'utf-8')
    fs.writeFileSync(path.join(repoDir, '02_知识', '新洞察.md'), '# 新洞察\n', 'utf-8')

    const diag = await diagnoseGitRepoInPlainChinese(repoDir, '第二大脑测试仓')
    expect(diag.coreCount).toBe(1)
    expect(diag.configCount).toBe(1)
    expect(diag.categorySummaryZh).toContain('核心正文/代码 1 项')
    expect(diag.categorySummaryZh).toContain('软件外观/插件配置 1 项')
    expect(diag.options.some((o) => o.id === 'commit-core-only-push')).toBe(true)

    const skipRes = await executeGuidedGitOption(repoDir, 'skip-now')
    expect(skipRes.ok).toBe(true)

    const batchRes = await executeBatchGuidedGitOptions(
      [{ name: '第二大脑测试仓', path: repoDir }],
      [{ repoPath: repoDir, optionId: 'commit-only', customCommitZh: 'docs: 保存知识笔记与主题配置' }]
    )
    expect(batchRes.ok).toBe(true)
    expect(batchRes.succeededCount).toBe(1)

    const afterDiag = await diagnoseGitRepoInPlainChinese(repoDir, '第二大脑测试仓')
    expect(afterDiag.changesCount).toBe(0)
  })

  it('recommends best Chinese vault subfolder, detects Git repo linkage, creates structured note, and detects duplicates', () => {
    const root = makeTempDir()
    const mainVaultDir = path.join(root, '第二大脑')
    const novelVaultDir = path.join(root, '写小说专库')
    fs.mkdirSync(path.join(mainVaultDir, '02_知识'), { recursive: true })
    fs.mkdirSync(path.join(mainVaultDir, '01_收集箱'), { recursive: true })
    fs.mkdirSync(path.join(novelVaultDir, '02_知识'), { recursive: true })

    const vaults: ObsidianVaultInfo[] = [
      { name: '第二大脑', path: mainVaultDir, recentNotes: [] },
      { name: '写小说专库', path: novelVaultDir, recentNotes: [] }
    ]
    const gitRepos = [{ name: '第二大脑 (Obsidian 主库)', path: mainVaultDir }]

    // 1) Novel-related item routes automatically to 写小说专库
    const novelDiag = diagnoseObsidianIngestInPlainChinese(
      {
        title: '科幻世界观与人物叙事冲突结构设计',
        url: 'https://example.org/narrative-design',
        summary: '长篇小说剧情节奏与世界观设定方法'
      },
      vaults,
      undefined,
      gitRepos
    )
    expect(novelDiag.recommendedVaultName).toBe('写小说专库')
    expect(novelDiag.recommendedFolder).toBe('02_知识')
    expect(novelDiag.canAutoGitSync).toBe(false)

    // 2) Tech/cognitive item routes to 第二大脑 / 02_知识 and detects Git repo linkage
    const techItem = {
      title: '自由能原理与多智能体主动推理架构',
      url: 'https://www.nature.com/articles/nrn2787',
      summary: '大脑与 Agent 最小化预测误差的统一数学框架'
    }
    const diag1 = diagnoseObsidianIngestInPlainChinese(techItem, vaults, undefined, gitRepos)
    expect(diag1.recommendedVaultName).toBe('第二大脑')
    expect(diag1.recommendedFolder).toBe('02_知识')
    expect(diag1.canAutoGitSync).toBe(true)
    expect(diag1.matchedGitRepoName).toBe('第二大脑 (Obsidian 主库)')
    expect(diag1.contentSummaryZh.length).toBeGreaterThan(10)

    const exec1 = executeGuidedObsidianIngest(
      {
        optionId: 'save-recommended-structured',
        vaultPath: diag1.recommendedVaultPath,
        title: techItem.title,
        url: techItem.url,
        source: '每周破界深度长文',
        markdownBody: '## 核心要点\n- 主动推理降低变分自由能',
        tags: diag1.suggestedTags
      },
      vaults
    )
    expect(exec1.ok).toBe(true)
    expect(exec1.notePath && fs.existsSync(exec1.notePath)).toBe(true)

    // 3) Re-diagnosing the same item detects duplicate and recommends append-existing
    const diag2 = diagnoseObsidianIngestInPlainChinese(techItem, vaults, undefined, gitRepos)
    expect(diag2.duplicateFound).toBe(true)
    expect(diag2.options.find((o) => o.recommended)?.id).toBe('append-existing')
  })
})
