import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import {
  NATIVE_SLOTS,
  type BoardEntry,
  type BoardStatus,
  type DeckId,
  type FxEvent,
  type NativeSlotId,
  type SlotId
} from '../../shared/types'

const MAX_BODY_BYTES = 24 * 1024
const VALID_NATIVE_SLOTS = new Set<string>(NATIVE_SLOTS)
const VALID_BOARD_STATUS = new Set<BoardStatus>(['queued', 'pasted', 'running', 'review', 'done'])
const VALID_BOARD_KINDS = new Set<BoardEntry['kind']>([
  'dispatch',
  'continue',
  'intel',
  'minutes',
  'review',
  'system'
])
const VALID_FX_TYPES = new Set<FxEvent['type']>(['beam', 'warp', 'teleport', 'handoff'])

function timingSafeBearerEqual(header: string, expectedToken: string): boolean {
  const expected = `Bearer ${expectedToken}`
  const a = crypto.createHash('sha256').update(header).digest()
  const b = crypto.createHash('sha256').update(expected).digest()
  return header.length === expected.length && crypto.timingSafeEqual(a, b)
}

export interface BridgeHandlers {
  getHealth: () => Record<string, unknown>
  dispatch: (req: {
    to: NativeSlotId
    text: string
    from?: string
    kind?: BoardEntry['kind']
  }) => Promise<{ ok: boolean; entry?: BoardEntry; detail?: string }>
  setDeck: (deck: DeckId) => void
  triggerFx: (fx: Omit<FxEvent, 'id' | 'ts'>) => void
  listBoard: () => BoardEntry[]
  postBoard: (entry: Omit<BoardEntry, 'id' | 'ts'>) => BoardEntry
}

export interface BridgeDescriptor {
  port: number
  token: string
  pid: number
  startedAt: string
}

/**
 * 本地环回派单桥接服务（127.0.0.1 随机端口 + 随机 Bearer 令牌 + 24KB 请求体上限 + 枚举白名单）。
 * 仅对本机有效，令牌写入 %LOCALAPPDATA%\OneBrainBridge\bridge.json（缺省回退系统临时目录，绝不写入仓库），退出自动清理。
 */
export class LocalBridgeServer {
  private server: http.Server | null = null
  private token = crypto.randomBytes(32).toString('hex')
  private port = 0
  private descriptorPath: string

  constructor() {
    const base = process.env.LOCALAPPDATA || os.tmpdir()
    this.descriptorPath = path.join(base, 'OneBrainBridge', 'bridge.json')
  }

  getPort(): number {
    return this.port
  }

  async start(handlers: BridgeHandlers): Promise<BridgeDescriptor> {
    if (this.server) {
      return {
        port: this.port,
        token: this.token,
        pid: process.pid,
        startedAt: new Date().toISOString()
      }
    }

    this.server = http.createServer(async (req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      const auth = req.headers.authorization || ''
      if (!timingSafeBearerEqual(auth, this.token)) {
        res.statusCode = 401
        res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }))
        return
      }

      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const readJson = async <T>(): Promise<T> => {
        const chunks: Buffer[] = []
        let total = 0
        let tooLarge = false
        for await (const c of req) {
          const buf = Buffer.isBuffer(c) ? c : Buffer.from(c)
          total += buf.length
          if (total > MAX_BODY_BYTES) {
            tooLarge = true
            continue
          }
          chunks.push(buf)
        }
        if (tooLarge) {
          const err = new Error('Payload too large')
          ;(err as Error & { statusCode?: number }).statusCode = 413
          throw err
        }
        const raw = Buffer.concat(chunks).toString('utf-8')
        return (raw ? JSON.parse(raw) : {}) as T
      }

      try {
        if (req.method === 'GET' && url.pathname === '/health') {
          res.end(JSON.stringify({ ok: true, ...handlers.getHealth() }))
          return
        }
        if (req.method === 'GET' && url.pathname === '/board') {
          res.end(JSON.stringify({ ok: true, entries: handlers.listBoard() }))
          return
        }
        if (req.method === 'POST' && url.pathname === '/board') {
          const body = await readJson<Partial<Omit<BoardEntry, 'id' | 'ts'>>>()
          const kind = body.kind ?? 'system'
          const status = body.status ?? 'done'
          if (!VALID_BOARD_KINDS.has(kind) || !VALID_BOARD_STATUS.has(status)) {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'Invalid board kind or status' }))
            return
          }
          const entry = handlers.postBoard({
            from: String(body.from || 'antigravity').slice(0, 48),
            to: String(body.to || 'bridge').slice(0, 48),
            kind,
            text: String(body.text || '').slice(0, 600),
            status,
            link: typeof body.link === 'string' && /^https?:\/\//i.test(body.link) ? body.link : undefined
          })
          res.end(JSON.stringify({ ok: true, entry }))
          return
        }
        if (req.method === 'POST' && url.pathname === '/dispatch') {
          const body = await readJson<{
            to?: string
            text?: string
            from?: string
            kind?: BoardEntry['kind']
          }>()
          if (!body.to || !VALID_NATIVE_SLOTS.has(body.to) || typeof body.text !== 'string' || !body.text.trim()) {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'Invalid native slot or empty text' }))
            return
          }
          const kind = body.kind && VALID_BOARD_KINDS.has(body.kind) ? body.kind : 'dispatch'
          const result = await handlers.dispatch({
            to: body.to as NativeSlotId,
            text: body.text,
            from: typeof body.from === 'string' ? body.from : undefined,
            kind
          })
          res.end(JSON.stringify(result))
          return
        }
        if (req.method === 'POST' && url.pathname === '/deck') {
          const body = await readJson<{ deck?: DeckId }>()
          if (body.deck && [1, 2, 3, 4].includes(body.deck)) {
            handlers.setDeck(body.deck)
            res.end(JSON.stringify({ ok: true, deck: body.deck }))
          } else {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'Invalid deck (1-4)' }))
          }
          return
        }
        if (req.method === 'POST' && url.pathname === '/fx') {
          const body = await readJson<{
            type?: FxEvent['type']
            fromSlot?: SlotId
            toSlot?: SlotId
            label?: string
          }>()
          if (body.type && VALID_FX_TYPES.has(body.type)) {
            handlers.triggerFx({
              type: body.type,
              fromSlot: body.fromSlot,
              toSlot: body.toSlot,
              label: typeof body.label === 'string' ? body.label.slice(0, 80) : undefined
            })
            res.end(JSON.stringify({ ok: true }))
          } else {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'Invalid fx type' }))
          }
          return
        }
        res.statusCode = 404
        res.end(JSON.stringify({ ok: false, error: 'Not found' }))
      } catch (err) {
        const code = (err as Error & { statusCode?: number })?.statusCode
        if (!res.writableEnded) {
          res.statusCode = code ?? (err instanceof SyntaxError ? 400 : 500)
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : String(err)
            })
          )
        }
      }
    })

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject)
      this.server!.listen(0, '127.0.0.1', () => resolve())
    })

    const addr = this.server.address()
    this.port = typeof addr === 'object' && addr ? addr.port : 0

    const desc: BridgeDescriptor = {
      port: this.port,
      token: this.token,
      pid: process.pid,
      startedAt: new Date().toISOString()
    }
    fs.mkdirSync(path.dirname(this.descriptorPath), { recursive: true })
    fs.writeFileSync(this.descriptorPath, JSON.stringify(desc, null, 2), 'utf-8')
    return desc
  }

  stop(): void {
    if (this.server) {
      this.server.close()
      this.server = null
    }
    try {
      if (fs.existsSync(this.descriptorPath)) {
        const cur = JSON.parse(fs.readFileSync(this.descriptorPath, 'utf-8')) as BridgeDescriptor
        if (cur.pid === process.pid) fs.unlinkSync(this.descriptorPath)
      }
    } catch {
      // ignore cleanup error
    }
  }
}
