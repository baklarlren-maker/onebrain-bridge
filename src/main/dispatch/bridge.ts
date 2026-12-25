import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import type { BoardEntry, DeckId, FxEvent, NativeSlotId, SlotId } from '../../shared/types'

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
 * 本地环回派单桥接服务（127.0.0.1 随机端口 + 随机 Bearer 令牌）。
 * 仅对本机有效，令牌写入 %LOCALAPPDATA%\OneBrainBridge\bridge.json，退出自动清理。
 */
export class LocalBridgeServer {
  private server: http.Server | null = null
  private token = crypto.randomBytes(32).toString('hex')
  private port = 0
  private descriptorPath: string

  constructor() {
    const base = process.env.LOCALAPPDATA || process.cwd()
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
      if (auth !== `Bearer ${this.token}`) {
        res.statusCode = 401
        res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }))
        return
      }

      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const readJson = async <T>(): Promise<T> => {
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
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
          const body = await readJson<Omit<BoardEntry, 'id' | 'ts'>>()
          const entry = handlers.postBoard({
            from: body.from || 'antigravity',
            to: body.to || 'bridge',
            kind: body.kind || 'system',
            text: body.text || '',
            status: body.status || 'done',
            link: body.link
          })
          res.end(JSON.stringify({ ok: true, entry }))
          return
        }
        if (req.method === 'POST' && url.pathname === '/dispatch') {
          const body = await readJson<{
            to?: NativeSlotId
            text?: string
            from?: string
            kind?: BoardEntry['kind']
          }>()
          if (!body.to || !body.text) {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'Missing to or text' }))
            return
          }
          const result = await handlers.dispatch({
            to: body.to,
            text: body.text,
            from: body.from,
            kind: body.kind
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
          if (body.type) {
            handlers.triggerFx({
              type: body.type,
              fromSlot: body.fromSlot,
              toSlot: body.toSlot,
              label: body.label
            })
            res.end(JSON.stringify({ ok: true }))
          } else {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'Missing fx type' }))
          }
          return
        }
        res.statusCode = 404
        res.end(JSON.stringify({ ok: false, error: 'Not found' }))
      } catch (err) {
        res.statusCode = 500
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : String(err)
          })
        )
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
