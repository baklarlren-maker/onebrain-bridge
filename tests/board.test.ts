import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { MessageBoard } from '../src/main/board'

describe('board（METR 共享任务留言板持久化与自治操作）', () => {
  it('支持写入、状态更新、产物结论回写与重启重新加载', () => {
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
      b1.updateEntry(e.id, {
        status: 'review',
        riskLevel: 'L2',
        resolution: '已生成两版候选题',
        artifacts: ['D:\\docs\\ch1.md']
      })

      const b2 = new MessageBoard(tmp)
      const list = b2.list(10)
      expect(list).toHaveLength(1)
      expect(list[0].id).toBe(e.id)
      expect(list[0].status).toBe('review')
      expect(list[0].riskLevel).toBe('L2')
      expect(list[0].resolution).toBe('已生成两版候选题')
      expect(list[0].artifacts).toEqual(['D:\\docs\\ch1.md'])
      expect(list[0].title).toBe('润色第一章开篇')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('120 秒内相同任务自动去重，并支持删除单条与清空已结案', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-board-dedup-'))
    try {
      const b = new MessageBoard(tmp)
      const e1 = b.append({
        from: '星桥',
        to: '反重力 · 总控',
        kind: 'continue',
        text: '读取进度并推进',
        status: 'queued'
      })
      const e2 = b.append({
        from: '星桥',
        to: '反重力 · 总控',
        kind: 'continue',
        text: '读取进度并推进',
        status: 'pasted'
      })
      expect(e2.id).toBe(e1.id)
      expect(b.list(10)).toHaveLength(1)
      expect(b.list(10)[0].status).toBe('pasted')

      const e3 = b.append({
        from: 'Git',
        to: 'GitHub',
        kind: 'system',
        text: '已完成推送',
        status: 'done'
      })
      expect(b.listOpen(10)).toHaveLength(1)
      expect(b.clearDone()).toBe(1)
      expect(b.getById(e3.id)).toBeUndefined()
      expect(b.deleteEntry(e1.id)).toBe(true)
      expect(b.list(10)).toHaveLength(0)

      // 重启验证已删除记录不复活
      const bReload = new MessageBoard(tmp)
      expect(bReload.list(10)).toHaveLength(0)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
