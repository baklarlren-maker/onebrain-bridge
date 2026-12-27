import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { saveLocalRepos, saveLocalWebUrls } from '../src/main/config'
import { loadRadarManifest, readRadarSettings, saveRadarSettings } from '../src/main/intel/fetcher'
import { buildObsidianFileUri, discoverObsidianVaults, saveIntelNoteToVault } from '../src/main/obsidian'

describe('settings（雷达本地覆盖 / 子项目顺序持久化 / Obsidian 多库自动发现）', () => {
  it('saveRadarSettings 写入本地覆盖文件并自动合并到 loadRadarManifest', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-radar-'))
    try {
      fs.writeFileSync(
        path.join(tmp, 'radar.sources.json'),
        JSON.stringify({
          keywords: ['agent'],
          escalateThreshold: 55,
          maxEscalated: 6,
          sources: { hackerNews: { enabled: true, limit: 8 } }
        })
      )
      saveRadarSettings(tmp, {
        keywords: ['量子', '多智能体', '量子'],
        escalateThreshold: 70,
        maxEscalated: 4,
        sources: { hackerNews: false, huggingFaceDailyPapers: true, arxiv: true, localInsights: true }
      })
      const m = loadRadarManifest(tmp)
      expect(m.keywords).toEqual(['量子', '多智能体'])
      expect(m.escalateThreshold).toBe(70)
      expect(m.maxEscalated).toBe(4)
      expect(m.sources.hackerNews?.enabled).toBe(false)
      expect(readRadarSettings(tmp).sources.huggingFaceDailyPapers).toBe(true)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('saveLocalRepos 将自身根目录规范为 "." 并保留顺序', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-repos-'))
    try {
      saveLocalRepos(
        tmp,
        [
          { name: '星桥', path: tmp },
          { name: '公开资料示例仓', path: 'D:\\demo\\public' }
        ],
        'TEST-HOST'
      )
      const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'config.local.json'), 'utf-8'))
      expect(saved.repos).toEqual([
        { name: '星桥', path: '.' },
        { name: '公开资料示例仓', path: 'D:\\demo\\public' }
      ])
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('discoverObsidianVaults 自动合并并去重中英文库路径', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-obs-'))
    try {
      fs.mkdirSync(path.join(tmp, 'obsidian'), { recursive: true })
      fs.writeFileSync(
        path.join(tmp, 'obsidian', 'obsidian.json'),
        JSON.stringify({
          vaults: {
            v1: { path: 'D:\\OneBrain' },
            v2: { path: 'D:\\demo\\notes' }
          }
        })
      )
      const vaults = discoverObsidianVaults(['D:\\OneBrain', 'D:\\demo\\studio-vault'], tmp)
      expect(vaults.map((v) => v.name)).toEqual(['OneBrain', 'studio-vault', 'notes'])
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('saveLocalWebUrls 原子持久化全套网页与妙记 URL，saveIntelNoteToVault 生成标准 Frontmatter 与 obsidian:// 直达链接', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-web-obs-'))
    try {
      saveLocalWebUrls(
        tmp,
        {
          feishuWiki: 'https://example.feishu.cn/wiki',
          githubHome: 'https://github.com/trending',
          xList: 'https://x.com/i/lists/12345',
          minutesUrl: 'https://example.feishu.cn/minutes/home'
        },
        'TEST-HOST'
      )
      const savedCfg = JSON.parse(fs.readFileSync(path.join(tmp, 'config.local.json'), 'utf-8'))
      expect(savedCfg.web.xList).toBe('https://x.com/i/lists/12345')
      expect(savedCfg.apps.feishu.minutesUrl).toBe('https://example.feishu.cn/minutes/home')

      const vaultDir = path.join(tmp, 'ResearchVault')
      fs.mkdirSync(path.join(vaultDir, '00-Inbox'), { recursive: true })
      const noteRes = saveIntelNoteToVault(vaultDir, {
        title: 'owner/star-engine: 12-Scale Wormhole Visualizer',
        url: 'https://github.com/owner/star-engine',
        source: 'GH Trending',
        summary: 'Zero-WebGL Canvas 2D space engine',
        score: 92
      })
      expect(noteRes.ok).toBe(true)
      expect(noteRes.inboxFolder).toBe('00-Inbox')
      expect(noteRes.obsidianUri).toBe(buildObsidianFileUri('ResearchVault', noteRes.relPath!))
      const md = fs.readFileSync(noteRes.notePath!, 'utf-8')
      expect(md).toContain('url: "https://github.com/owner/star-engine"')
      expect(md).toContain('Zero-WebGL Canvas 2D space engine')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
