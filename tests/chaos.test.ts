import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { MessageBoard } from '../src/main/board'
import { loadDisplayPrefs, loadConfig } from '../src/main/config'
import { LocalBridgeServer } from '../src/main/dispatch/bridge'
import { buildDisplaySignature } from '../src/main/dock/displays'
import { evaluateCrossSlotMagnet } from '../src/main/dock/magnet'
import { loadEnsembles } from '../src/main/ensembles'
import { loadRadarManifest, rankAndFilterIntel, sanitizeHttpUrl } from '../src/main/intel/fetcher'
import { readJsonSafe, writeJsonAtomic } from '../src/main/persistence'
import { computeLayout, pickMode } from '../src/shared/layout'
import { applySteQuickFix, lintStePrompt } from '../src/shared/ste'
import type { DeckId, NativeSlotId, PresetId } from '../src/shared/types'

/**
 * M7 破坏性混沌与极端边界压力自测集：
 * 主动用损坏 JSON/JSONL、600+ 字符怪异/XSS 输入、极端分辨率与多屏 DPI、20 次连环跨格磁吸互换、
 * 以及公开仓敏感泄露扫描去尝试搞坏星桥，验证系统 100% 不崩溃、自愈回退且无脏数据。
 */
describe('M7 破坏性混沌与极端边界压力自测', () => {
  it('1. 损坏/截断/空 JSON 文件自动隔离为 .corrupt 并安全回退，绝不崩溃', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-chaos-json-'))
    try {
      const target = path.join(tmp, 'prefs.json')
      fs.writeFileSync(target, '{"deck": 2, "broken": [1, 2, ', 'utf-8')

      const res = readJsonSafe(target, { deck: 1 })
      expect(res.recoveredFromCorruption).toBe(true)
      expect(res.value.deck).toBe(1)
      expect(res.backupPath && fs.existsSync(res.backupPath)).toBe(true)

      // 空文件场景
      const emptyFile = path.join(tmp, 'empty.json')
      fs.writeFileSync(emptyFile, '   \n\t  ', 'utf-8')
      const res2 = readJsonSafe(emptyFile, { ok: true })
      expect(res2.recoveredFromCorruption).toBe(true)
      expect(res2.value.ok).toBe(true)

      // 原子写后再读回一致
      const atomicFile = path.join(tmp, 'nested', 'state.json')
      writeJsonAtomic(atomicFile, { companionStyle: 'astronaut', count: 42 })
      const res3 = readJsonSafe(atomicFile, { companionStyle: 'off', count: 0 })
      expect(res3.recoveredFromCorruption).toBe(false)
      expect(res3.value).toEqual({ companionStyle: 'astronaut', count: 42 })
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('2. 损坏混合垃圾行的 board.jsonl 与 radar.local.json 自愈恢复且保留有效数据', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-chaos-files-'))
    try {
      const stateDir = path.join(tmp, '.starbridge-state')
      fs.mkdirSync(stateDir, { recursive: true })

      const validEntry = JSON.stringify({
        id: 'abc123',
        ts: '2026-12-25T00:00:00.000Z',
        from: '总控',
        to: '豆包',
        kind: 'dispatch',
        text: '有效任务',
        status: 'queued'
      })
      fs.writeFileSync(
        path.join(stateDir, 'board.jsonl'),
        [validEntry, '{corrupted json line', '\u0000binary-garbage\u0007', 'not-even-json', ''].join('\n'),
        'utf-8'
      )

      const board = new MessageBoard(tmp)
      expect(board.corruptedLinesSkipped).toBe(3)
      expect(board.list(10)).toHaveLength(1)
      expect(board.getById('abc123')?.text).toBe('有效任务')

      // 完整 5 状态机流转 + 产物去重
      expect(board.advanceStatus('abc123')?.status).toBe('pasted')
      expect(board.advanceStatus('abc123')?.status).toBe('running')
      expect(board.advanceStatus('abc123')?.status).toBe('review')
      expect(board.advanceStatus('abc123')?.status).toBe('done')
      expect(board.advanceStatus('abc123')?.status).toBe('done') // 终态幂等

      board.attachArtifact('abc123', 'D:/tmp/report.md')
      board.attachArtifact('abc123', 'D:/tmp/report.md') // 去重
      expect(board.getById('abc123')?.artifacts).toEqual(['D:/tmp/report.md'])

      // 损坏的 radar.local.json + 损坏的 ensembles.example.json + 损坏的 prefs
      fs.writeFileSync(path.join(stateDir, 'radar.local.json'), '{bad', 'utf-8')
      const manifest = loadRadarManifest(tmp)
      expect(manifest.keywords.length).toBeGreaterThan(0)

      fs.writeFileSync(path.join(tmp, 'ensembles.example.json'), '<<<corrupt>>>', 'utf-8')
      const ens = loadEnsembles(tmp)
      expect(ens.some((e) => e.role === 'shared')).toBe(true)

      // 真实文件名 layout.TESTHOST.json 损坏隔离校验
      const badLayoutPath = path.join(stateDir, 'layout.TESTHOST.json')
      fs.writeFileSync(badLayoutPath, '{{{', 'utf-8')
      expect(loadDisplayPrefs(tmp, 'sig1', 'TESTHOST')).toBeNull()
      const stateFiles = fs.readdirSync(stateDir)
      expect(stateFiles.some((f) => f.startsWith('layout.TESTHOST.json.corrupt.'))).toBe(true)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('3. 600+ 字符怪异/XSS/表情/空字节输入对 STE 引擎与任务板不崩溃、不回溯爆炸且截断安全', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-chaos-str-'))
    try {
      const evil =
        `<script>alert('xss')</script> 🚀👨‍🚀\u0000 帮我优化一下 高端大气 尽量准确 ` +
        '测试超长文本'.repeat(200)

      const t0 = Date.now()
      const hits = lintStePrompt(evil)
      const elapsed = Date.now() - t0
      expect(elapsed).toBeLessThan(200)
      expect(hits.length).toBeGreaterThanOrEqual(3)

      let fixed = evil
      for (const h of hits) fixed = applySteQuickFix(fixed, h)
      expect(fixed).not.toContain('帮我优化一下')
      expect(fixed).not.toContain('高端大气')

      const board = new MessageBoard(tmp)
      const saved = board.append({
        from: 'chaos',
        to: 'doubao',
        kind: 'dispatch',
        text: evil,
        status: 'queued'
      })
      expect(saved.text.length).toBeLessThanOrEqual(600)
      expect(lintStePrompt('')).toEqual([])
      expect(lintStePrompt(null as unknown as string)).toEqual([])
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('4. 极端分辨率（800x600 / 1024x640 / 1536x912 / 3840x2160 / 5120x1440）与 3 屏混杂 DPI 布局零 NaN 零负值', () => {
    const resolutions = [
      { w: 800, h: 600 },
      { w: 1024, h: 640 },
      { w: 1536, h: 912 },
      { w: 2560, h: 1400 },
      { w: 3840, h: 2160 },
      { w: 5120, h: 1440 }
    ]

    for (const r of resolutions) {
      const mode = pickMode([{ width: r.w, height: r.h }], 2560, 'auto')
      for (const deck of [1, 2, 3, 4] as DeckId[]) {
        for (const preset of ['default', 'focus-code', 'meeting'] as PresetId[]) {
          const layout = computeLayout({
            width: r.w,
            height: r.h,
            mode,
            role: 'single',
            deck,
            preset,
            focus: null,
            stageViewMode: 'tabs'
          })
          for (const rect of [...Object.values(layout.slots), ...Object.values(layout.regions)]) {
            if (!rect) continue
            expect(Number.isFinite(rect.x)).toBe(true)
            expect(Number.isFinite(rect.y)).toBe(true)
            expect(Number.isFinite(rect.w)).toBe(true)
            expect(Number.isFinite(rect.h)).toBe(true)
            expect(rect.w).toBeGreaterThan(0)
            expect(rect.h).toBeGreaterThan(0)
          }
        }
      }
    }

    // 3 屏异构 DPI（200% + 100% + 125%）签名稳定
    const sig = buildDisplaySignature([
      { workArea: { x: 0, y: 0, w: 1536, h: 912 }, scaleFactor: 2 },
      { workArea: { x: 1536, y: 0, w: 2560, h: 1400 }, scaleFactor: 1 },
      { workArea: { x: -1920, y: 0, w: 1920, h: 1040 }, scaleFactor: 1.25 }
    ])
    expect(sig.split('+')).toHaveLength(3)
    expect(pickMode([{ width: 1536, height: 912 }, { width: 2560, height: 1400 }], 2560, 'auto')).toBe('dual')
  })

  it('5. 20 次高频跨格位磁吸归位/互换/脱壳压测与异常 DPI(0/-1) 防护', () => {
    const slotA = { x: 0, y: 100, w: 1000, h: 1200 }
    const slotB = { x: 1100, y: 100, w: 1000, h: 1200 }
    const slotC = { x: 2200, y: 100, w: 1000, h: 1200 }
    const visibleSlots: Partial<Record<NativeSlotId, typeof slotA>> = {
      command: slotA,
      doubao: slotB,
      gemini: slotC
    }

    for (let i = 0; i < 20; i++) {
      // 贴近自家格位 -> return
      const nearHome = evaluateCrossSlotMagnet(
        'doubao',
        { ...slotB, x: slotB.x + (i % 5) * 18, y: slotB.y + 20 },
        visibleSlots,
        2,
        110
      )
      expect(nearHome.kind).toBe('return')
      expect(nearHome.slot).toBe('doubao')

      // 拖到邻格 50 DIP 内 -> swap
      const nearOther = evaluateCrossSlotMagnet(
        'doubao',
        { ...slotC, x: slotC.x - 40, y: slotC.y + 30 },
        visibleSlots,
        2,
        110
      )
      expect(nearOther.kind).toBe('swap')
      expect(nearOther.slot).toBe('gemini')

      // 拖到极远 -> null (自由脱壳)
      const far = evaluateCrossSlotMagnet(
        'doubao',
        { x: 4500, y: 2400, w: 1000, h: 1200 },
        visibleSlots,
        2,
        110
      )
      expect(far.kind).toBeNull()
      expect(far.slot).toBeNull()
    }

    // 异常 scaleFactor=0 不得产生 NaN/Infinity
    const zeroScale = evaluateCrossSlotMagnet('doubao', slotB, { doubao: slotB }, 0, 110)
    expect(Number.isFinite(zeroScale.distanceDip)).toBe(true)
  })

  it('6. 断网/空情报排序不编造假数据；恶意 URL 拦截；公开模板与文档零私密泄露', () => {
    const ranked = rankAndFilterIntel([], ['agent', 'llm'], 55, 6)
    expect(ranked).toEqual([])

    // 危险协议与 UNC 路径全部拦截
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeHttpUrl('file:///C:/Windows/System32/cmd.exe')).toBeNull()
    expect(sanitizeHttpUrl('\\\\evil.host\\share\\payload.exe')).toBeNull()
    expect(sanitizeHttpUrl('https://github.com/trending')).toBe('https://github.com/trending')

    const repoRoot = process.cwd()
    const hostName = os.hostname()
    const publicFiles = [
      'config.example.json',
      'ensembles.example.json',
      'PRODUCT.md',
      'DESIGN.md',
      'SECURITY.md',
      'README.md'
    ]
    for (const rel of publicFiles) {
      const full = path.join(repoRoot, rel)
      if (!fs.existsSync(full)) continue
      const content = fs.readFileSync(full, 'utf-8')
      // 通用正则检测：绝不允许非占位符的真实飞书租户域或本机主机名落入公开文件
      expect(content).not.toMatch(/https:\/\/(?!<your-tenant>)[a-z0-9-]+\.feishu\.cn/i)
      if (hostName && hostName.length >= 4) {
        expect(content.toLowerCase()).not.toContain(hostName.toLowerCase())
      }
    }

    // loadConfig 在仅有 example 配置的干净目录也能安全加载
    const cleanDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-clean-cfg-'))
    try {
      fs.copyFileSync(path.join(repoRoot, 'config.example.json'), path.join(cleanDir, 'config.example.json'))
      const cfg = loadConfig(cleanDir, 'CLEAN-MACHINE')
      expect(cfg.config.tagline.length).toBeGreaterThan(0)
    } finally {
      fs.rmSync(cleanDir, { recursive: true, force: true })
    }
  })

  it('7. LocalBridgeServer 安全护栏：拒绝未授权、拒绝非法槽位(400)并拦截 >24KB 洪水载荷(413)', async () => {
    const srv = new LocalBridgeServer()
    const desc = await srv.start({
      getHealth: () => ({ ok: true }),
      dispatch: async () => ({ ok: true }),
      setDeck: () => {},
      triggerFx: () => {},
      listBoard: () => [],
      postBoard: (e) => ({ ...e, id: '1', ts: new Date().toISOString() })
    })
    try {
      const base = `http://127.0.0.1:${desc.port}`
      const unauth = await fetch(`${base}/health`)
      expect(unauth.status).toBe(401)

      const badSlot = await fetch(`${base}/dispatch`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${desc.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: 'evil-slot', text: 'hello' })
      })
      expect(badSlot.status).toBe(400)

      let tooBigStatus = 0
      try {
        const res = await fetch(`${base}/board`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${desc.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'A'.repeat(30_000) })
        })
        tooBigStatus = res.status
      } catch {
        // req.destroy() 在超限时主动断开连接亦符合防护预期
        tooBigStatus = 413
      }
      expect(tooBigStatus).toBe(413)
    } finally {
      srv.stop()
    }
  })
})
