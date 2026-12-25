import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  BOARD_NEXT_STATUS,
  type BoardEntry,
  type BoardRiskLevel,
  type BoardStatus
} from '../shared/types'

const DEDUP_WINDOW_MS = 120_000

function stripCtrl(s: string): string {
  return s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
}

export function deriveBoardTitle(text: string, fallback = '舰桥任务'): string {
  const firstLine = stripCtrl(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean)
  if (!firstLine) return fallback
  const cleaned = firstLine.replace(/^【([^】]+)】\s*/, '$1 · ').replace(/\s+/g, ' ').trim()
  return cleaned.length > 36 ? `${cleaned.slice(0, 35)}…` : cleaned
}

/**
 * METR 启发 · 舰桥共享任务留言板（5 态状态机 + 120s 防刷屏去重 + 删除/清空 + 产物与结论回写）
 * 生命周期：queued(待派发) -> pasted(待确认) -> running(执行中) -> review(待验收) -> done(已结案)
 */
export class MessageBoard {
  private filePath: string
  private entries: BoardEntry[] = []
  private maxEntries: number
  private persistedLines = 0
  public corruptedLinesSkipped = 0

  constructor(rootDir: string, maxEntries = 100) {
    this.filePath = path.join(rootDir, '.starbridge-state', 'board.jsonl')
    this.maxEntries = maxEntries
    this.load()
  }

  private load(): void {
    if (!fs.existsSync(this.filePath)) return
    try {
      const lines = fs.readFileSync(this.filePath, 'utf-8').split(/\r?\n/).filter(Boolean)
      const byId = new Map<string, BoardEntry>()
      for (const line of lines) {
        try {
          const item = JSON.parse(line) as BoardEntry & { _deleted?: boolean }
          if (item?.id && item._deleted) {
            byId.delete(item.id)
          } else if (item?.id && typeof item.text === 'string') {
            if (!item.title) item.title = deriveBoardTitle(item.text, `${item.from} → ${item.to}`)
            byId.set(item.id, item)
          } else {
            this.corruptedLinesSkipped += 1
          }
        } catch {
          this.corruptedLinesSkipped += 1
        }
      }
      this.entries = [...byId.values()].slice(-this.maxEntries)
      this.persistedLines = lines.length
      if (this.corruptedLinesSkipped > 0 || this.persistedLines > this.maxEntries * 3) {
        this.compactAtomic()
      }
    } catch {
      this.entries = []
    }
  }

  list(limit = 40): BoardEntry[] {
    return this.entries.slice(-limit).reverse()
  }

  listOpen(limit = 40): BoardEntry[] {
    return this.entries
      .filter((e) => e.status !== 'done')
      .slice(-limit)
      .reverse()
  }

  getById(id: string): BoardEntry | undefined {
    return this.entries.find((e) => e.id === id)
  }

  append(input: Omit<BoardEntry, 'id' | 'ts'> & { id?: string; ts?: string }): BoardEntry {
    const cleanText = stripCtrl(String(input.text ?? '')).slice(0, 600)
    const from = stripCtrl(String(input.from || '舰桥')).slice(0, 48)
    const to = stripCtrl(String(input.to || '全体')).slice(0, 48)
    const nowIso = input.ts ?? new Date().toISOString()
    const nowMs = Date.parse(nowIso) || Date.now()

    // 120 秒内相同来源/目标/正文的未结案任务自动去重更新，彻底避免连点堆垃圾
    if (!input.id) {
      const dup = [...this.entries]
        .reverse()
        .find(
          (e) =>
            e.status !== 'done' &&
            e.from === from &&
            e.to === to &&
            e.text === cleanText &&
            Math.abs(nowMs - (Date.parse(e.ts) || 0)) <= DEDUP_WINDOW_MS
        )
      if (dup) {
        dup.ts = nowIso
        dup.status = input.status
        if (input.resolution) dup.resolution = stripCtrl(input.resolution).slice(0, 240)
        if (input.riskLevel) dup.riskLevel = input.riskLevel
        this.persistLine(dup)
        return dup
      }
    }

    const entry: BoardEntry = {
      id: input.id ?? crypto.randomBytes(4).toString('hex'),
      ts: nowIso,
      from,
      to,
      ensembleId: input.ensembleId,
      kind: input.kind,
      title: input.title ? stripCtrl(input.title).slice(0, 48) : deriveBoardTitle(cleanText, `${from} → ${to}`),
      text: cleanText,
      status: input.status,
      riskLevel: input.riskLevel,
      resolution: input.resolution ? stripCtrl(input.resolution).slice(0, 240) : undefined,
      artifacts: input.artifacts?.filter(Boolean).slice(0, 6),
      link: input.link
    }
    this.entries.push(entry)
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(-this.maxEntries)
    }
    this.persistLine(entry)
    return entry
  }

  updateStatus(id: string, status: BoardStatus): BoardEntry | null {
    return this.updateEntry(id, { status })
  }

  updateEntry(
    id: string,
    patch: {
      status?: BoardStatus
      resolution?: string
      artifacts?: string[]
      riskLevel?: BoardRiskLevel
    }
  ): BoardEntry | null {
    const found = this.entries.find((e) => e.id === id)
    if (!found) return null
    if (patch.status) found.status = patch.status
    if (typeof patch.resolution === 'string') {
      found.resolution = stripCtrl(patch.resolution).trim().slice(0, 240) || undefined
    }
    if (patch.riskLevel) found.riskLevel = patch.riskLevel
    if (Array.isArray(patch.artifacts)) {
      const merged = [...(found.artifacts ?? [])]
      for (const a of patch.artifacts) {
        const clean = stripCtrl(String(a ?? '')).trim()
        if (clean && !merged.includes(clean)) merged.push(clean)
      }
      found.artifacts = merged.slice(0, 6)
    }
    this.persistLine(found)
    return found
  }

  advanceStatus(id: string): BoardEntry | null {
    const found = this.entries.find((e) => e.id === id)
    if (!found) return null
    const next = BOARD_NEXT_STATUS[found.status] ?? 'done'
    found.status = next
    this.persistLine(found)
    return found
  }

  attachArtifact(id: string, artifactPath: string): BoardEntry | null {
    const found = this.entries.find((e) => e.id === id)
    if (!found || !artifactPath.trim()) return null
    return this.updateEntry(id, { artifacts: [artifactPath.trim()] })
  }

  deleteEntry(id: string): boolean {
    const idx = this.entries.findIndex((e) => e.id === id)
    if (idx < 0) return false
    this.entries.splice(idx, 1)
    this.compactAtomic()
    return true
  }

  clearDone(): number {
    const before = this.entries.length
    this.entries = this.entries.filter((e) => e.status !== 'done')
    const removed = before - this.entries.length
    if (removed > 0) this.compactAtomic()
    return removed
  }

  private persistLine(entry: BoardEntry): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      fs.appendFileSync(this.filePath, `${JSON.stringify(entry)}\n`, 'utf-8')
      this.persistedLines += 1
      if (this.persistedLines > this.maxEntries * 3) {
        this.compactAtomic()
      }
    } catch {
      // 忽略落盘错误避免中断主流程
    }
  }

  private compactAtomic(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      const payload =
        this.entries.map((e) => JSON.stringify(e)).join('\n') + (this.entries.length ? '\n' : '')
      const tmp = `${this.filePath}.tmp.${process.pid}.${Date.now()}`
      fs.writeFileSync(tmp, payload, 'utf-8')
      try {
        fs.renameSync(tmp, this.filePath)
      } catch {
        fs.writeFileSync(this.filePath, payload, 'utf-8')
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
      }
      this.persistedLines = this.entries.length
    } catch {
      // ignore compact failure
    }
  }
}
