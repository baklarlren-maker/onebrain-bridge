import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { BoardEntry } from '../shared/types'

/**
 * 舰桥共享任务留言板（METR Shared Message Board 启发）
 * 以 append-only JSONL 落盘到 .starbridge-state/board.jsonl（不入库），记录所有跨引擎派单、项目推进与系统事件。
 */
export class MessageBoard {
  private filePath: string
  private entries: BoardEntry[] = []
  private maxEntries: number

  constructor(rootDir: string, maxEntries = 80) {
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
          if (item?.id) byId.set(item.id, item)
        } catch {
          // 跳过损坏行
        }
      }
      this.entries = [...byId.values()].slice(-this.maxEntries)
    } catch {
      this.entries = []
    }
  }

  list(limit = 30): BoardEntry[] {
    return this.entries.slice(-limit).reverse()
  }

  append(input: Omit<BoardEntry, 'id' | 'ts'> & { id?: string; ts?: string }): BoardEntry {
    const entry: BoardEntry = {
      id: input.id ?? crypto.randomBytes(4).toString('hex'),
      ts: input.ts ?? new Date().toISOString(),
      from: input.from,
      to: input.to,
      kind: input.kind,
      text: input.text,
      status: input.status,
      link: input.link
    }
    this.entries.push(entry)
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(-this.maxEntries)
    }
    this.persistLine(entry)
    return entry
  }

  updateStatus(id: string, status: BoardEntry['status']): BoardEntry | null {
    const found = this.entries.find((e) => e.id === id)
    if (!found) return null
    found.status = status
    this.persistLine(found)
    return found
  }

  private persistLine(entry: BoardEntry): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      fs.appendFileSync(this.filePath, `${JSON.stringify(entry)}\n`, 'utf-8')
    } catch {
      // 忽略落盘错误避免中断主流程
    }
  }
}
