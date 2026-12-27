import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ingestDocumentToObsidianWithDocling,
  parseSrtToMarkdown,
  synthesizeHeuristicCommitMessage
} from '../src/main/localAiTools'

describe('v5.1 RTX 5070 Ti 本地 AI 工具链核心纯函数与安全护栏', () => {
  it('parseSrtToMarkdown 能将 SRT 字幕块精准转换为带时间戳的清晰 Markdown 列表', () => {
    const sampleSrt = [
      '1',
      '00:00:01,200 --> 00:00:05,800',
      '欢迎来到星桥统一工作台架构评审会。',
      '',
      '2',
      '00:01:12,050 --> 00:01:19,400',
      '今天重点验收 RTX 5070 Ti 本地无限语音转写与 Docling 入库。'
    ].join('\n')

    const res = parseSrtToMarkdown(sampleSrt)
    expect(res.markdown).toContain('[00:01 → 00:05]')
    expect(res.markdown).toContain('欢迎来到星桥统一工作台架构评审会。')
    expect(res.markdown).toContain('[01:12 → 01:19]')
    expect(res.text).toContain('今天重点验收 RTX 5070 Ti 本地无限语音转写与 Docling 入库。')
  })

  it('synthesizeHeuristicCommitMessage 能根据变更文件域 0ms 生成规范 Conventional Commit', () => {
    const cosmicCommit = synthesizeHeuristicCommitMessage([
      'src/renderer/src/components/cosmic/MechAvatarStage3D.tsx',
      'src/renderer/src/components/CosmicHudOverlay.tsx'
    ])
    expect(cosmicCommit.message).toMatch(/^feat\(worlds\): /)
    expect(cosmicCommit.message).toContain('三世界交互与3D舞台存档')

    const docsOnly = synthesizeHeuristicCommitMessage([
      'docs/manual.md',
      'README.md'
    ])
    expect(docsOnly.message.startsWith('docs(')).toBe(true)

    const testsOnly = synthesizeHeuristicCommitMessage([
      'tests/local-ai.test.ts',
      'tests/layout.test.ts'
    ])
    expect(testsOnly.message.startsWith('test(')).toBe(true)
  })

  it('ingestDocumentToObsidianWithDocling 支持直接将 .md/.txt 高保真归档入指定 Obsidian 库并拦截非法后缀', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-docling-test-'))
    try {
      const vaultDir = path.join(tmpRoot, 'MainKnowledgeVault')
      fs.mkdirSync(vaultDir, { recursive: true })

      const srcMd = path.join(tmpRoot, 'SpaceX_Starship_Note.md')
      fs.writeFileSync(
        srcMd,
        '# Starship ISRU Architecture\n\nCO2 + 4H2 -> CH4 + 2H2O\n',
        'utf8'
      )

      const okRes = await ingestDocumentToObsidianWithDocling(srcMd, vaultDir)
      expect(okRes.ok).toBe(true)
      expect(okRes.notePath).toBeDefined()
      expect(fs.existsSync(okRes.notePath!)).toBe(true)
      const savedContent = fs.readFileSync(okRes.notePath!, 'utf8')
      expect(savedContent).toContain('Starship ISRU Architecture')
      expect(savedContent).toContain('CO2 + 4H2 -> CH4 + 2H2O')

      const badFile = path.join(tmpRoot, 'malicious.exe')
      fs.writeFileSync(badFile, 'MZ', 'utf8')
      const blocked = await ingestDocumentToObsidianWithDocling(badFile, vaultDir)
      expect(blocked.ok).toBe(false)
      expect(blocked.detail).toContain('不支持')
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })
})
