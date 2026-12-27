import crypto from 'node:crypto'
import path from 'node:path'
import { readJsonSafe, writeJsonAtomic } from './persistence'
import type { WorldNamedBeacon, WorldProgressSave } from '../shared/types'

export type WorkFlywheelEventKind =
  | 'git-commit'
  | 'task-done'
  | 'obsidian-note'
  | 'whisper-transcribe'
  | 'docling-ingest'

export function createDefaultWorldProgress(): WorldProgressSave {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    gitCommitsCount: 0,
    tasksCompletedCount: 0,
    obsidianNotesSavedCount: 0,
    transcriptionsCount: 0,
    doclingIngestsCount: 0,
    marsColonistsBonus: 0,
    marsPropellantBonusTons: 0,
    marsFacilityLevels: {},
    mechSyncBonusPct: 0,
    mechBonusCores: 0,
    cosmosNamedBeacons: [],
    recentWorkEvents: []
  }
}

function worldSaveFilePath(rootDir: string): string {
  return path.join(rootDir, '.starbridge-state', 'world-save.json')
}

export function loadWorldProgress(rootDir: string): WorldProgressSave {
  const defaults = createDefaultWorldProgress()
  const safe = readJsonSafe<Partial<WorldProgressSave>>(worldSaveFilePath(rootDir), {})
  const v = safe.value
  return {
    ...defaults,
    ...v,
    version: 1,
    marsFacilityLevels:
      v.marsFacilityLevels && typeof v.marsFacilityLevels === 'object' ? { ...v.marsFacilityLevels } : {},
    cosmosNamedBeacons: Array.isArray(v.cosmosNamedBeacons) ? v.cosmosNamedBeacons.slice(0, 24) : [],
    recentWorkEvents: Array.isArray(v.recentWorkEvents) ? v.recentWorkEvents.slice(0, 20) : []
  }
}

export function saveWorldProgress(rootDir: string, next: WorldProgressSave): WorldProgressSave {
  const normalized: WorldProgressSave = {
    ...next,
    version: 1,
    updatedAt: new Date().toISOString(),
    cosmosNamedBeacons: (next.cosmosNamedBeacons ?? []).slice(0, 24),
    recentWorkEvents: (next.recentWorkEvents ?? []).slice(0, 20)
  }
  writeJsonAtomic(worldSaveFilePath(rootDir), normalized)
  return normalized
}

/**
 * 纯函数：将真实工作成果（Git 提交 / 工单结案 / Obsidian 笔记沉淀 / 本地 AI 转写与提纯）映射为三大世界的永久成长加成。
 */
export function applyWorkEventToProgress(
  cur: WorldProgressSave,
  event: { kind: WorkFlywheelEventKind; title: string; vaultName?: string }
): { next: WorldProgressSave; rewardSummary: string } {
  const nowIso = new Date().toISOString()
  const id = crypto.randomBytes(4).toString('hex')
  const cleanTitle = (event.title || '星桥实绩').trim().slice(0, 42)

  if (event.kind === 'git-commit') {
    const reward = '火星基地 +120t 甲烷推进剂 · +600 先锋移民'
    const next: WorldProgressSave = {
      ...cur,
      updatedAt: nowIso,
      gitCommitsCount: cur.gitCommitsCount + 1,
      marsPropellantBonusTons: cur.marsPropellantBonusTons + 120,
      marsColonistsBonus: cur.marsColonistsBonus + 600,
      recentWorkEvents: [
        { id, ts: nowIso, kind: 'git' as const, label: `Git 同步：${cleanTitle}`, reward },
        ...cur.recentWorkEvents
      ].slice(0, 20)
    }
    return { next, rewardSummary: `🚀 ${reward}` }
  }

  if (event.kind === 'task-done') {
    const nextSync = Math.min(30, Number((cur.mechSyncBonusPct + 1.5).toFixed(1)))
    const reward = '女AI分身同步率 +1.5% · +3 机甲量子晶核'
    const next: WorldProgressSave = {
      ...cur,
      updatedAt: nowIso,
      tasksCompletedCount: cur.tasksCompletedCount + 1,
      mechSyncBonusPct: nextSync,
      mechBonusCores: cur.mechBonusCores + 3,
      recentWorkEvents: [
        { id, ts: nowIso, kind: 'task' as const, label: `结案工单：${cleanTitle}`, reward },
        ...cur.recentWorkEvents
      ].slice(0, 20)
    }
    return { next, rewardSummary: `🤖 ${reward}` }
  }

  // obsidian-note | whisper-transcribe | docling-ingest
  const vaultName = (event.vaultName || '主知识库').trim()
  const beacon: WorldNamedBeacon = {
    id,
    title: cleanTitle.slice(0, 22),
    vaultName,
    createdAt: nowIso
  }
  const dedupBeacons = [
    beacon,
    ...cur.cosmosNamedBeacons.filter((b) => b.title !== beacon.title)
  ].slice(0, 24)

  const isWhisper = event.kind === 'whisper-transcribe'
  const isDocling = event.kind === 'docling-ingest'
  const reward = isWhisper
    ? `深空点亮语音恒星「${beacon.title}」· +2 机甲晶核`
    : isDocling
      ? `深空点亮文献恒星「${beacon.title}」· 火星 +300 科研移民`
      : `深空永久点亮恒星信标「${beacon.title}」· 火星 +200 移民`

  const next: WorldProgressSave = {
    ...cur,
    updatedAt: nowIso,
    obsidianNotesSavedCount: cur.obsidianNotesSavedCount + 1,
    transcriptionsCount: cur.transcriptionsCount + (isWhisper ? 1 : 0),
    doclingIngestsCount: cur.doclingIngestsCount + (isDocling ? 1 : 0),
    marsColonistsBonus: cur.marsColonistsBonus + (isDocling ? 300 : 200),
    mechBonusCores: cur.mechBonusCores + (isWhisper ? 2 : 1),
    cosmosNamedBeacons: dedupBeacons,
    recentWorkEvents: [
      {
        id,
        ts: nowIso,
        kind: (isWhisper || isDocling ? 'ai' : 'note') as 'ai' | 'note',
        label: `${isWhisper ? 'Whisper转写' : isDocling ? 'Docling入库' : '知识沉淀'}：${cleanTitle}`,
        reward
      },
      ...cur.recentWorkEvents
    ].slice(0, 20)
  }

  return { next, rewardSummary: `🌌 ${reward}` }
}

export function recordWorkFlywheelEvent(
  rootDir: string,
  event: { kind: WorkFlywheelEventKind; title: string; vaultName?: string }
): { progress: WorldProgressSave; rewardSummary: string } {
  const cur = loadWorldProgress(rootDir)
  const { next, rewardSummary } = applyWorkEventToProgress(cur, event)
  const saved = saveWorldProgress(rootDir, next)
  return { progress: saved, rewardSummary }
}

export function persistMarsFacilityUpgrade(
  rootDir: string,
  facilityId: string,
  level: number
): WorldProgressSave {
  const cur = loadWorldProgress(rootDir)
  const cleanId = String(facilityId || '').trim().slice(0, 40)
  if (!cleanId || !Number.isFinite(level)) return cur
  const clamped = Math.max(1, Math.min(5, Math.round(level)))
  return saveWorldProgress(rootDir, {
    ...cur,
    marsFacilityLevels: {
      ...cur.marsFacilityLevels,
      [cleanId]: clamped
    }
  })
}
