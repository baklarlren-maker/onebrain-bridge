import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  applyWorkEventToProgress,
  createDefaultWorldProgress,
  loadWorldProgress,
  persistMarsFacilityUpgrade,
  recordWorkFlywheelEvent
} from '../src/main/worldProgress'

describe('v5.1 三大世界永久存档与现实工作驱动飞轮 (worldProgress)', () => {
  it('Git 提交、任务板结案、Obsidian 沉淀与本地 Whisper/Docling 入库自动转化为三大世界永久增益', () => {
    let state = createDefaultWorldProgress()

    state = applyWorkEventToProgress(state, { kind: 'git-commit', title: 'onebrain-bridge (feat: v5.1)' }).next
    expect(state.gitCommitsCount).toBe(1)
    expect(state.marsPropellantBonusTons).toBe(120)
    expect(state.marsColonistsBonus).toBe(600)

    state = applyWorkEventToProgress(state, { kind: 'task-done', title: '完成真 3D 舞台联调' }).next
    expect(state.tasksCompletedCount).toBe(1)
    expect(state.mechSyncBonusPct).toBe(1.5)
    expect(state.mechBonusCores).toBe(3)

    state = applyWorkEventToProgress(state, { kind: 'obsidian-note', title: '马斯克五步工程法笔记' }).next
    state = applyWorkEventToProgress(state, { kind: 'whisper-transcribe', title: '周会录音逐字稿' }).next
    state = applyWorkEventToProgress(state, { kind: 'docling-ingest', title: 'DeepSeek_R1_Paper' }).next
    expect(state.obsidianNotesSavedCount).toBe(3)
    expect(state.transcriptionsCount).toBe(1)
    expect(state.doclingIngestsCount).toBe(1)
    expect(state.cosmosNamedBeacons).toHaveLength(3)
    expect(state.cosmosNamedBeacons[0].title).toBe('DeepSeek_R1_Paper')
    expect(state.recentWorkEvents.length).toBe(5)
  })

  it('支持磁盘原子持久化 (.starbridge-state/world-save.json) 与火星设施等级永久保存', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-world-save-'))
    try {
      recordWorkFlywheelEvent(tmpDir, { kind: 'git-commit', title: 'repo-alpha' })
      recordWorkFlywheelEvent(tmpDir, { kind: 'task-done', title: '工单 #101' })
      const afterFac = persistMarsFacilityUpgrade(tmpDir, 'starbase-tower', 4)
      expect(afterFac.marsFacilityLevels['starbase-tower']).toBe(4)

      const reloaded = loadWorldProgress(tmpDir)
      expect(reloaded.gitCommitsCount).toBe(1)
      expect(reloaded.tasksCompletedCount).toBe(1)
      expect(reloaded.marsFacilityLevels['starbase-tower']).toBe(4)
      expect(reloaded.marsPropellantBonusTons).toBe(120)
      expect(reloaded.mechBonusCores).toBe(3)
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
