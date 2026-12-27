import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildChineseKnowledgeCard,
  checkCognitiveScheduleDue,
  generateThreeDayCuriosityArticle,
  generateWeeklyDeepArticle,
  submitCognitiveReflection
} from '../src/main/intel/cognitiveEngine'
import type { IntelItem } from '../src/shared/types'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'starbridge-cognitive-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('v5.2 Cognitive Memory, 7d/3d Scheduler & Chinese Knowledge Cards', () => {
  it('checks 7-day weekly and 3-day curiosity schedule windows accurately', () => {
    const now = Date.parse('2026-12-26T12:00:00Z')
    const emptyDue = checkCognitiveScheduleDue(
      { weeklyArticles: [], curiosityArticles: [] },
      now
    )
    expect(emptyDue.weeklyDue).toBe(true)
    expect(emptyDue.curiosityDue).toBe(true)

    const fakeArt = {} as never
    const notYetDue = checkCognitiveScheduleDue(
      {
        lastWeeklyAt: '2026-12-23T12:00:00Z',
        lastCuriosityAt: '2026-12-25T12:00:00Z',
        weeklyArticles: [fakeArt],
        curiosityArticles: [fakeArt]
      },
      now
    )
    expect(notYetDue.weeklyDue).toBe(false)
    expect(notYetDue.curiosityDue).toBe(false)

    const curiosityOnlyDue = checkCognitiveScheduleDue(
      {
        lastWeeklyAt: '2026-12-22T12:00:00Z',
        lastCuriosityAt: '2026-12-23T11:59:00Z',
        weeklyArticles: [fakeArt],
        curiosityArticles: [fakeArt]
      },
      now
    )
    expect(curiosityOnlyDue.weeklyDue).toBe(false)
    expect(curiosityOnlyDue.curiosityDue).toBe(true)
  })

  it('deduplicates weekly & curiosity topics via persistent memory, verifies real URLs, and updates difficulty on reflection', async () => {
    const root = makeTempDir()
    const w1 = await generateWeeklyDeepArticle(root)
    const w2 = await generateWeeklyDeepArticle(root)
    expect(w1.topicKey).not.toBe(w2.topicKey)
    expect(w1.openQuestions).toHaveLength(3)
    expect(w1.shareOneLiner.length).toBeGreaterThan(10)
    expect(w1.executiveSummary.length).toBeGreaterThanOrEqual(2)
    expect(w1.references.length).toBeGreaterThan(0)
    for (const ref of w1.references) {
      expect(ref.url).toMatch(/^https:\/\//)
    }

    const c1 = await generateThreeDayCuriosityArticle(root)
    const c2 = await generateThreeDayCuriosityArticle(root)
    expect(c1.topicKey).not.toBe(c2.topicKey)
    expect(c1.references[0].url).toMatch(/^https:\/\//)

    const refl = await submitCognitiveReflection(
      root,
      w1.id,
      w1.openQuestions[0].id,
      '我准备在每次做技术选型前主动列出三个证伪指标来打破先验确认偏误。'
    )
    expect(refl.ok).toBe(true)
    expect(refl.feedbackZh.length).toBeGreaterThan(10)
    expect(refl.nextDifficulty).toBeGreaterThanOrEqual(2)
  })

  it('converts English GitHub Trending items into structured Chinese Knowledge Cards with star metrics', () => {
    const rawTrending: IntelItem = {
      id: 'gh:acme/agent-swarm',
      source: 'trending',
      title: 'acme/agent-swarm',
      url: 'https://github.com/acme/agent-swarm',
      summary: 'Autonomous multi-agent harness for desktop GUI computer-use and code review.',
      meta: 'TypeScript · ★ 18,420 · +1,260 ★ today',
      score: 94,
      escalated: true,
      fetchedAt: '2026-12-26T10:00:00Z'
    }
    const card = buildChineseKnowledgeCard(rawTrending, 'trending')
    expect(card.starsTotal).toBe(18420)
    expect(card.starsDeltaZh).toContain('+1,260')
    expect(card.language).toBe('TypeScript')
    expect(card.zhTitle).toMatch(/[\u4e00-\u9fa5]/)
    expect(card.whatItDoesZh).toContain('核心用途：')
    expect(card.keyModulesZh.length).toBeGreaterThan(0)
    expect(card.references[0].url).toBe('https://github.com/acme/agent-swarm')
  })
})
