import { describe, expect, it } from 'vitest'
import { parseGitHubTrendingHtml, rankAndFilterIntel } from '../src/main/intel/fetcher'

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
})
