import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { BOARD_NEXT_STATUS, type BoardEntry, type BoardStatus } from '../shared/types'

/**
 * METR 启发 · 舰桥共享任务留言板（5 态状态机 + 产物挂载 + 损坏行自愈）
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
          const item = JSON.parse(line) as BoardEntry
          if (item?.id && typeof item.text === 'string') {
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

  getById(id: string): BoardEntry | undefined {
    return this.entries.find((e) => e.id === id)
  }

  append(input: Omit<BoardEntry, 'id' | 'ts'> & { id?: string; ts?: string }): BoardEntry {
    // 剥离 NUL 与不可见控制字符（保留换行与制表），防止板载日志污染
    const stripCtrl = (s: string): string => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    const cleanText = stripCtrl(String(input.text ?? '')).slice(0, 600)
    const entry: BoardEntry = {
      id: input.id ?? crypto.randomBytes(4).toString('hex'),
      ts: input.ts ?? new Date().toISOString(),
      from: stripCtrl(String(input.from || '舰桥')).slice(0, 48),
      to: stripCtrl(String(input.to || '全体')).slice(0, 48),
      ensembleId: input.ensembleId,
      kind: input.kind,
      text: cleanText,
      status: input.status,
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
    const found = this.entries.find((e) => e.id === id)
    if (!found) return null
    found.status = status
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
    const existing = found.artifacts ?? []
    if (!existing.includes(artifactPath.trim())) {
      found.artifacts = [...existing, artifactPath.trim()].slice(0, 6)
      this.persistLine(found)
    }
    return found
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
      const payload = this.entries.map((e) => JSON.stringify(e)).join('\n') + (this.entries.length ? '\n' : '')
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
