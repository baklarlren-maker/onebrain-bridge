import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { MessageBoard } from '../src/main/board'

describe('board（METR 共享任务留言板持久化）', () => {
  it('支持写入、状态更新与重启重新加载', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-board-'))
    try {
      const b1 = new MessageBoard(tmp)
      const e = b1.append({
        from: '反重力总控',
        to: '豆包',
        kind: 'dispatch',
        text: '润色第一章开篇',
        status: 'queued'
      })
      b1.updateStatus(e.id, 'pasted')

      const b2 = new MessageBoard(tmp)
      const list = b2.list(10)
      expect(list).toHaveLength(1)
      expect(list[0].id).toBe(e.id)
      expect(list[0].status).toBe('pasted')
      expect(list[0].text).toBe('润色第一章开篇')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
