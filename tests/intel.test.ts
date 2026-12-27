import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  createConcurrencyLimiter,
  loadIntelCache,
  parseGitHubTrendingHtml,
  rankAndFilterIntel,
  saveIntelCache
} from '../src/main/intel/fetcher'

describe('intel/fetcher（METR 情报分级降噪 + Trending 解析）', () => {
  it('rankAndFilterIntel 将高相关条目置顶 escalated=true，低相关降噪折叠', () => {
    const items = [
      { id: '1', source: 'hn' as const, title: 'Random gardening tips', url: 'https://a.test', fetchedAt: '2026-12-25' },
      { id: '2', source: 'hf' as const, title: 'Multi-Agent LLM Orchestration with MCP', url: 'https://b.test', fetchedAt: '2026-12-25' },
      { id: '3', source: 'local-insight' as const, title: '脑机与量子空间灵感卡', url: 'file:///c.md', fetchedAt: '2026-12-25' }
    ]
    const ranked = rankAndFilterIntel(items, ['agent', 'llm', 'mcp', '量子', '脑机'], 55, 2)
    expect(ranked[0].escalated).toBe(true)
    expect(ranked[1].escalated).toBe(true)
    expect(ranked[2].id).toBe('1')
    expect(ranked[2].escalated).toBe(false)
  })

  it('parseGitHubTrendingHtml 提取仓库名、语言与今日新增星标', () => {
    const html = `
      <article class="Box-row">
        <h2><a href="/owner/cool-agent">owner / cool-agent</a></h2>
        <p>Fast multi-agent desktop bridge</p>
        <span itemprop="programmingLanguage">TypeScript</span>
        <span>1,234 stars today</span>
      </article>
    `
    const parsed = parseGitHubTrendingHtml(html, '2026-12-25T00:00:00Z')
    expect(parsed).toHaveLength(1)
    expect(parsed[0].item.title).toBe('owner/cool-agent')
    expect(parsed[0].item.summary).toBe('Fast multi-agent desktop bridge')
    expect(parsed[0].item.meta).toContain('TypeScript')
    expect(parsed[0].item.meta).toContain('+1234★')
  })

  it('createConcurrencyLimiter 严格限制峰值并发数且保持全部结果顺序返回', async () => {
    const limit = createConcurrencyLimiter(3)
    let active = 0
    let peak = 0
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        limit(async () => {
          active += 1
          peak = Math.max(peak, active)
          await new Promise((r) => setTimeout(r, 12))
          active -= 1
          return idx * 2
        })
      )
    )
    expect(peak).toBeLessThanOrEqual(3)
    expect(results).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18])
  })

  it('saveIntelCache / loadIntelCache 可持久化并还原分源离线缓存', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-icache-'))
    try {
      saveIntelCache(tmp, {
        updatedAt: '2026-12-26T00:00:00Z',
        sources: {
          hf: [
            {
              id: 'hf:1',
              source: 'hf',
              title: 'Cached Paper',
              url: 'https://huggingface.co/papers/1',
              score: 88,
              escalated: true,
              fetchedAt: '2026-12-26T00:00:00Z'
            }
          ]
        }
      })
      const loaded = loadIntelCache(tmp)
      expect(loaded.sources.hf).toHaveLength(1)
      expect(loaded.sources.hf?.[0].title).toBe('Cached Paper')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
