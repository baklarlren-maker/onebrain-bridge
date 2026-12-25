import fs from 'node:fs'
import path from 'node:path'
import type { EnsembleDef } from '../shared/types'

const FALLBACK_ENSEMBLES: EnsembleDef[] = [
  {
    id: 'command',
    name: '反重力 · 总控编队',
    shortLabel: '反重力总控',
    role: 'main',
    description: 'Main Ensemble · 总控调度引擎',
    targetSlot: 'command',
    deck: 1,
    action: 'dispatch'
  },
  {
    id: 'shared-transcript',
    name: '逐字稿提炼',
    shortLabel: '逐字稿提炼',
    role: 'shared',
    description: 'Transcript Explainer',
    targetSlot: 'feishuMinutes',
    deck: 4,
    action: 'minutes'
  },
  {
    id: 'shared-ranking',
    name: '情报价值排序',
    shortLabel: '情报评级',
    role: 'shared',
    description: 'Case Ranking',
    targetSlot: 'command',
    deck: 3,
    action: 'radar'
  },
  {
    id: 'shared-grader',
    name: '质检与去 AI 味',
    shortLabel: 'M8 审稿质检',
    role: 'shared',
    description: 'Grader & Humanizer',
    targetSlot: 'gemini',
    deck: 1,
    action: 'm8-review'
  },
  {
    id: 'shared-git',
    name: 'Git 同步与零泄露核验',
    shortLabel: 'Git 同步',
    role: 'shared',
    description: 'Git Publisher',
    targetSlot: 'command',
    deck: 2,
    action: 'git-check'
  }
]

export function loadEnsembles(rootDir: string): EnsembleDef[] {
  const local = path.join(rootDir, '.starbridge-state', 'ensembles.local.json')
  const example = path.join(rootDir, 'ensembles.example.json')
  for (const file of [local, example]) {
    if (!fs.existsSync(file)) continue
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8')) as EnsembleDef[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    } catch {
      // fallback to next file
    }
  }
  return FALLBACK_ENSEMBLES
}
