import { execFile, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import path from 'node:path'
import tls from 'node:tls'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { readJsonSafe, writeJsonAtomic } from '../persistence'
import { parseProxyEndpoint } from '../vpn/clash'
import type { IntelBundle, IntelItem, IntelSourceKind, RadarSettings } from '../../shared/types'

const execFileAsync = promisify(execFile)

export interface RadarManifest {
  keywords: string[]
  escalateThreshold: number
  maxEscalated: number
  sources: {
    hackerNews?: { enabled: boolean; limit: number }
    huggingFaceDailyPapers?: { enabled: boolean; limit: number }
    arxiv?: { enabled: boolean; query: string; limit: number }
    localInsights?: { enabled: boolean }
  }
}

function localRadarOverridePath(rootDir: string): string {
  return path.join(rootDir, '.starbridge-state', 'radar.local.json')
}

export function loadRadarManifest(rootDir: string): RadarManifest {
  const file = path.join(rootDir, 'radar.sources.json')
  let base: RadarManifest
  try {
    base = JSON.parse(fs.readFileSync(file, 'utf-8')) as RadarManifest
  } catch {
    base = {
      keywords: ['agent', 'llm', 'ai', 'mcp', 'quantum', '脑机', '智能体'],
      escalateThreshold: 55,
      maxEscalated: 6,
      sources: {
        hackerNews: { enabled: true, limit: 8 },
        huggingFaceDailyPapers: { enabled: true, limit: 8 },
        arxiv: { enabled: true, query: 'cat:cs.AI OR cat:cs.CL', limit: 8 },
        localInsights: { enabled: true }
      }
    }
  }

  const localPath = localRadarOverridePath(rootDir)
  const safeLocal = readJsonSafe<Partial<RadarSettings> | null>(localPath, null)
  const ov = safeLocal.value
  if (ov && typeof ov === 'object') {
    if (Array.isArray(ov.keywords)) base.keywords = ov.keywords
    if (typeof ov.escalateThreshold === 'number' && Number.isFinite(ov.escalateThreshold)) {
      base.escalateThreshold = ov.escalateThreshold
    }
    if (typeof ov.maxEscalated === 'number' && Number.isFinite(ov.maxEscalated)) {
      base.maxEscalated = ov.maxEscalated
    }
    if (ov.sources && typeof ov.sources === 'object') {
      if (typeof ov.sources.hackerNews === 'boolean') {
        base.sources.hackerNews = { limit: 8, ...base.sources.hackerNews, enabled: ov.sources.hackerNews }
      }
      if (typeof ov.sources.huggingFaceDailyPapers === 'boolean') {
        base.sources.huggingFaceDailyPapers = {
          limit: 8,
          ...base.sources.huggingFaceDailyPapers,
          enabled: ov.sources.huggingFaceDailyPapers
        }
      }
      if (typeof ov.sources.arxiv === 'boolean') {
        base.sources.arxiv = {
          query: 'cat:cs.AI OR cat:cs.CL',
          limit: 8,
          ...base.sources.arxiv,
          enabled: ov.sources.arxiv
        }
      }
      if (typeof ov.sources.localInsights === 'boolean') {
        base.sources.localInsights = { enabled: ov.sources.localInsights }
      }
    }
  }

  return base
}

export function readRadarSettings(rootDir: string): RadarSettings {
  const m = loadRadarManifest(rootDir)
  return {
    keywords: m.keywords,
    escalateThreshold: m.escalateThreshold,
    maxEscalated: m.maxEscalated,
    sources: {
      hackerNews: m.sources.hackerNews?.enabled ?? true,
      huggingFaceDailyPapers: m.sources.huggingFaceDailyPapers?.enabled ?? true,
      arxiv: m.sources.arxiv?.enabled ?? true,
      localInsights: m.sources.localInsights?.enabled ?? true
    }
  }
}

export function saveRadarSettings(rootDir: string, next: RadarSettings): RadarSettings {
  const safeThreshold =
    typeof next?.escalateThreshold === 'number' && Number.isFinite(next.escalateThreshold)
      ? Math.min(95, Math.max(20, Math.round(next.escalateThreshold)))
      : 55
  const safeMax =
    typeof next?.maxEscalated === 'number' && Number.isFinite(next.maxEscalated)
      ? Math.min(20, Math.max(1, Math.round(next.maxEscalated)))
      : 6
  const rawKws = Array.isArray(next?.keywords) ? next.keywords : []
  const cleanedKws = [
    ...new Set(
      rawKws
        .map((k) =>
          String(k ?? '')
            .replace(/[\x00-\x1F\x7F]/g, '')
            .trim()
            .slice(0, 48)
        )
        .filter(Boolean)
    )
  ].slice(0, 40)
  const src = next?.sources && typeof next.sources === 'object' ? next.sources : ({} as RadarSettings['sources'])
  const sanitized: RadarSettings = {
    keywords: cleanedKws,
    escalateThreshold: safeThreshold,
    maxEscalated: safeMax,
    sources: {
      hackerNews: Boolean(src.hackerNews ?? true),
      huggingFaceDailyPapers: Boolean(src.huggingFaceDailyPapers ?? true),
      arxiv: Boolean(src.arxiv ?? true),
      localInsights: Boolean(src.localInsights ?? true)
    }
  }
  const localPath = localRadarOverridePath(rootDir)
  writeJsonAtomic(localPath, sanitized)
  return sanitized
}

/**
 * 纯函数（METR Escalation Filter & Case Ranking 启发）：
 * 对每条情报计算相关性 + 热度综合分，将高价值条目置顶为 escalated=true，过滤低相关噪音。
 */
export function rankAndFilterIntel(
  items: Omit<IntelItem, 'score' | 'escalated'>[],
  keywords: string[],
  escalateThreshold = 55,
  maxEscalated = 6,
  rawHeatMap: Map<string, number> = new Map()
): IntelItem[] {
  const lowerKws = keywords.map((k) => k.toLowerCase()).filter(Boolean)

  const scored: IntelItem[] = items.map((item) => {
    const haystack = `${item.title} ${item.summary ?? ''} ${item.meta ?? ''}`.toLowerCase()
    let kwHits = 0
    for (const kw of lowerKws) {
      if (haystack.includes(kw)) kwHits += 1
    }
    const baseSource = item.source === 'local-insight' ? 45 : item.source === 'hf' ? 35 : 28
    const heat = Math.min(35, rawHeatMap.get(item.id) ?? 15)
    const kwScore = Math.min(45, kwHits * 18)
    const score = Math.min(100, Math.round(baseSource + heat + kwScore))
    return { ...item, score, escalated: false }
  })

  scored.sort((a, b) => b.score - a.score)

  let escalatedCount = 0
  for (const item of scored) {
    if (item.score >= escalateThreshold && escalatedCount < maxEscalated) {
      item.escalated = true
      escalatedCount += 1
    }
  }
  return scored
}

const MAX_HTTP_BYTES = 2 * 1024 * 1024
let cachedProxy: { value: { host: string; port: number } | null; checkedAt: number } | null = null

/** 通用异步并发限制器（防止瞬间十几路 HTTPS CONNECT 冲垮本地独立代理端口） */
export function createConcurrencyLimiter(maxConcurrent = 4): <T>(fn: () => Promise<T>) => Promise<T> {
  const limit = Math.max(1, Math.floor(maxConcurrent))
  let active = 0
  const queue: Array<() => void> = []

  const next = (): void => {
    while (active < limit && queue.length > 0) {
      const job = queue.shift()
      if (job) {
        active += 1
        job()
      }
    }
  }

  return <T>(fn: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      queue.push(() => {
        Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            active -= 1
            next()
          })
      })
      next()
    })
}

const limitOutboundHttp = createConcurrencyLimiter(4)

export interface PersistedIntelCache {
  updatedAt?: string
  sources: Partial<Record<IntelSourceKind, IntelItem[]>>
}

function intelCacheFilePath(rootDir: string): string {
  return path.join(rootDir, '.starbridge-state', 'intel-cache.json')
}

export function loadIntelCache(rootDir: string): PersistedIntelCache {
  const safe = readJsonSafe<PersistedIntelCache>(intelCacheFilePath(rootDir), { sources: {} })
  return safe.value && typeof safe.value === 'object' && safe.value.sources
    ? safe.value
    : { sources: {} }
}

export function saveIntelCache(rootDir: string, cache: PersistedIntelCache): void {
  writeJsonAtomic(intelCacheFilePath(rootDir), cache)
}

/** 冷启动 0ms 预热最近一次持久化的真实情报缓存，后台并发刷新完成后平滑替换 */
export function loadCachedIntelBundle(rootDir: string): IntelBundle {
  const cache = loadIntelCache(rootDir)
  const trending = [
    ...(cache.sources.trending ?? []),
    ...(cache.sources['github-rising'] ?? [])
  ].sort((a, b) => b.score - a.score)
  const radar = [
    ...(cache.sources.hn ?? []),
    ...(cache.sources.hf ?? []),
    ...(cache.sources.arxiv ?? [])
  ].sort((a, b) => b.score - a.score)
  return {
    trending,
    radar,
    updatedAt: cache.updatedAt,
    errors: {}
  }
}

export function sanitizeHttpUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null
  try {
    const u = new URL(raw.trim())
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString()
  } catch {
    // invalid url
  }
  return null
}

function readSystemProxyCandidate(): { host: string; port: number } | null {
  if (process.platform !== 'win32') return null
  try {
    const out = execFileSync(
      'reg.exe',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      { encoding: 'utf8', timeout: 1200, windowsHide: true }
    )
    if (!/ProxyEnable\s+REG_DWORD\s+0x1\b/i.test(out)) return null
    const m = out.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i)
    return m ? parseProxyEndpoint(m[1]) : null
  } catch {
    return null
  }
}

/** 检测本机活跃 HTTP 代理（环境变量 / Windows 系统动态代理端口 / 7890 / 7897），结果缓存 15s 避免并发重复探活 */
async function findLocalProxy(): Promise<{ host: string; port: number } | null> {
  if (cachedProxy && Date.now() - cachedProxy.checkedAt < 15_000) {
    return cachedProxy.value
  }
  const candidates: Array<{ host: string; port: number }> = []
  const envParsed = parseProxyEndpoint(process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '')
  if (envParsed) candidates.push(envParsed)
  const sysParsed = readSystemProxyCandidate()
  if (sysParsed) candidates.push(sysParsed)
  candidates.push({ host: '127.0.0.1', port: 7890 }, { host: '127.0.0.1', port: 7897 })

  for (const c of candidates) {
    const ok = await new Promise<boolean>((resolve) => {
      const sock = net.createConnection(c)
      const done = (v: boolean): void => {
        sock.removeAllListeners()
        sock.destroy()
        resolve(v)
      }
      sock.setTimeout(500, () => done(false))
      sock.once('connect', () => done(true))
      sock.once('error', () => done(false))
    })
    if (ok) {
      cachedProxy = { value: c, checkedAt: Date.now() }
      return c
    }
  }
  cachedProxy = { value: null, checkedAt: Date.now() }
  return null
}

/** 通过本地 HTTP CONNECT 代理（或直连）单次抓取文本，全链路绑定 socket/tls error 防崩 + 2MB 响应上限 */
async function fetchTextOnce(
  urlStr: string,
  headers: Record<string, string> = {},
  timeoutMs = 10000
): Promise<string> {
  const u = new URL(urlStr)
  const proxy = await findLocalProxy()
  const mergedHeaders = {
    'User-Agent': 'OneBrainBridge/0.4 (+https://github.com/baklarlren-maker/onebrain-bridge)',
    Accept: 'application/json, text/html, application/xml;q=0.9, */*;q=0.8',
    ...headers
  }

  const collectResponse = (
    resp: http.IncomingMessage,
    resolve: (v: string) => void,
    fail: (e: Error) => void
  ): void => {
    const chunks: Buffer[] = []
    let bytes = 0
    resp.on('data', (c: Buffer) => {
      bytes += c.length
      if (bytes > MAX_HTTP_BYTES) {
        resp.destroy()
        fail(new Error('Response exceeds 2MB limit'))
        return
      }
      chunks.push(c)
    })
    resp.on('error', fail)
    resp.on('end', () => {
      if ((resp.statusCode ?? 0) >= 400) fail(new Error(`HTTP ${resp.statusCode}`))
      else resolve(Buffer.concat(chunks).toString('utf-8'))
    })
  }

  if (!proxy) {
    return new Promise((resolve, reject) => {
      let settled = false
      let hardTimer: NodeJS.Timeout | null = null
      const clearHard = (): void => {
        if (hardTimer) {
          clearTimeout(hardTimer)
          hardTimer = null
        }
      }
      const doneOk = (v: string): void => {
        if (!settled) {
          settled = true
          clearHard()
          resolve(v)
        }
      }
      const fail = (e: Error): void => {
        if (!settled) {
          settled = true
          clearHard()
          reject(e)
        }
      }
      const mod = u.protocol === 'https:' ? https : http
      const req = mod.request(
        {
          hostname: u.hostname,
          port: u.port || (u.protocol === 'https:' ? 443 : 80),
          path: u.pathname + u.search,
          method: 'GET',
          headers: mergedHeaders,
          timeout: timeoutMs
        },
        (res) => collectResponse(res, doneOk, fail)
      )
      hardTimer = setTimeout(() => {
        req.destroy(new Error('timeout'))
        fail(new Error('timeout'))
      }, timeoutMs)
      req.on('timeout', () => req.destroy(new Error('timeout')))
      req.on('error', fail)
      req.end()
    })
  }

  if (u.protocol === 'http:') {
    return new Promise((resolve, reject) => {
      let settled = false
      let hardTimer: NodeJS.Timeout | null = null
      const clearHard = (): void => {
        if (hardTimer) {
          clearTimeout(hardTimer)
          hardTimer = null
        }
      }
      const doneOk = (v: string): void => {
        if (!settled) {
          settled = true
          clearHard()
          resolve(v)
        }
      }
      const fail = (e: Error): void => {
        if (!settled) {
          settled = true
          clearHard()
          reject(e)
        }
      }
      const req = http.request(
        {
          host: proxy.host,
          port: proxy.port,
          path: u.toString(),
          method: 'GET',
          headers: { ...mergedHeaders, Host: u.host },
          timeout: timeoutMs
        },
        (res) => collectResponse(res, doneOk, fail)
      )
      hardTimer = setTimeout(() => {
        req.destroy(new Error('timeout'))
        fail(new Error('timeout'))
      }, timeoutMs)
      req.on('timeout', () => req.destroy(new Error('timeout')))
      req.on('error', fail)
      req.end()
    })
  }

  return new Promise((resolve, reject) => {
    let settled = false
    let rawSock: net.Socket | null = null
    let tlsSock: tls.TLSSocket | null = null
    let hardTimer: NodeJS.Timeout | null = null
    const cleanup = (): void => {
      if (hardTimer) {
        clearTimeout(hardTimer)
        hardTimer = null
      }
      if (tlsSock && !tlsSock.destroyed) tlsSock.destroy()
      if (rawSock && !rawSock.destroyed) rawSock.destroy()
    }
    const doneOk = (v: string): void => {
      if (!settled) {
        settled = true
        if (hardTimer) {
          clearTimeout(hardTimer)
          hardTimer = null
        }
        resolve(v)
      }
    }
    const fail = (e: Error): void => {
      cleanup()
      if (!settled) {
        settled = true
        reject(e)
      }
    }

    const port = Number(u.port) || 443
    const connectReq = http.request({
      host: proxy.host,
      port: proxy.port,
      method: 'CONNECT',
      path: `${u.hostname}:${port}`,
      timeout: timeoutMs
    })
    hardTimer = setTimeout(() => {
      connectReq.destroy()
      fail(new Error('timeout'))
    }, timeoutMs)
    connectReq.on('connect', (res, socket) => {
      rawSock = socket
      socket.once('error', fail)
      if (res.statusCode !== 200) {
        fail(new Error(`Proxy CONNECT ${res.statusCode}`))
        return
      }
      tlsSock = tls.connect({ socket, servername: u.hostname })
      tlsSock.once('error', fail)
      const req = https.request(
        {
          hostname: u.hostname,
          port,
          path: u.pathname + u.search,
          method: 'GET',
          headers: mergedHeaders,
          createConnection: () => tlsSock!,
          timeout: timeoutMs
        },
        (resp) => collectResponse(resp, doneOk, fail)
      )
      req.on('timeout', () => {
        req.destroy()
        fail(new Error('timeout'))
      })
      req.on('error', fail)
      req.end()
    })
    connectReq.on('timeout', () => {
      connectReq.destroy()
      fail(new Error('proxy timeout'))
    })
    connectReq.on('error', fail)
    connectReq.end()
  })
}

/** 受控并发（<=4 路）+ 自动单次退避重试抓取（代理端口切换或偶发抖动时自动刷新代理缓存重连） */
export async function fetchText(
  urlStr: string,
  headers: Record<string, string> = {},
  timeoutMs = 10000
): Promise<string> {
  return limitOutboundHttp(async () => {
    try {
      return await fetchTextOnce(urlStr, headers, timeoutMs)
    } catch (firstErr) {
      cachedProxy = null
      await new Promise((r) => setTimeout(r, 350))
      return await fetchTextOnce(urlStr, headers, timeoutMs).catch(() => {
        throw firstErr
      })
    }
  })
}

/** 纯函数：解析 github.com/trending HTML 中的仓库条目 */
export function parseGitHubTrendingHtml(html: string, fetchedAt: string): Array<{
  item: Omit<IntelItem, 'score' | 'escalated'>
  heat: number
}> {
  const out: Array<{ item: Omit<IntelItem, 'score' | 'escalated'>; heat: number }> = []
  const articles = html.match(/<article class="Box-row">[\s\S]*?<\/article>/g) ?? []
  for (const art of articles.slice(0, 12)) {
    const repoMatch = art.match(/<h2[^>]*>[\s\S]*?<a[^>]*href="\/([^"#?]+)"/)
    if (!repoMatch) continue
    const fullName = repoMatch[1].trim()
    const descMatch = art.match(/<p[^>]*>([\s\S]*?)<\/p>/)
    const summary = descMatch
      ? descMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
      : ''
    const langMatch = art.match(/itemprop="programmingLanguage">([^<]+)</)
    const todayMatch = art.match(/([\d,]+)\s+stars\s+today/i)
    const todayStars = todayMatch ? Number(todayMatch[1].replace(/,/g, '')) : 0
    const metaParts = [langMatch?.[1]?.trim(), todayStars ? `+${todayStars}★ 今日` : ''].filter(Boolean)

    out.push({
      item: {
        id: `tr:${fullName}`,
        source: 'trending',
        title: fullName,
        url: `https://github.com/${fullName}`,
        summary,
        meta: metaParts.join(' · ') || 'GitHub Trending',
        fetchedAt
      },
      heat: Math.min(35, Math.round(Math.log10(todayStars + 10) * 10))
    })
  }
  return out
}

async function getGhToken(): Promise<string> {
  try {
    const { stdout } = await execFileAsync('gh', ['auth', 'token'], {
      timeout: 3000,
      windowsHide: true
    })
    return stdout.trim()
  } catch {
    return ''
  }
}

/** 扫描本地写作仓库 04-Insight 灵感卡片 */
export function scanLocalInsights(insightRoot: string, fetchedAt: string): Array<{
  item: Omit<IntelItem, 'score' | 'escalated'>
  heat: number
}> {
  if (!insightRoot || !fs.existsSync(insightRoot)) return []
  const out: Array<{ item: Omit<IntelItem, 'score' | 'escalated'>; heat: number }> = []

  const walk = (dir: string, depth = 0): void => {
    if (depth > 2) return
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name)
      if (ent.isDirectory()) {
        walk(full, depth + 1)
      } else if (
        ent.isFile() &&
        ent.name.toLowerCase().endsWith('.md') &&
        !ent.name.startsWith('_') &&
        ent.name.toLowerCase() !== 'readme.md' &&
        ent.name.toLowerCase() !== 'prompts.md'
      ) {
        try {
          const raw = fs.readFileSync(full, 'utf-8')
          const stat = fs.statSync(full)
          const h1 = raw.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? path.basename(ent.name, '.md')
          const firstLine = raw
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find((l) => l.length > 10 && !l.startsWith('#') && !l.startsWith('---') && !l.startsWith('>'))
          out.push({
            item: {
              id: `local:${ent.name}`,
              source: 'local-insight',
              title: h1,
              url: pathToFileURL(full).href,
              summary: firstLine?.slice(0, 120),
              meta: `写作灵感卡 · ${stat.mtime.toISOString().slice(0, 10)}`,
              fetchedAt
            },
            heat: 28
          })
        } catch {
          // skip unreadable card
        }
      }
    }
  }
  walk(insightRoot)
  return out.slice(0, 10)
}

export async function fetchAllIntel(
  rootDir: string,
  localInsightDirs: string[]
): Promise<IntelBundle> {
  const manifest = loadRadarManifest(rootDir)
  const fetchedAt = new Date().toISOString()
  const errors: Record<string, string> = {}

  const trendingRaw: Omit<IntelItem, 'score' | 'escalated'>[] = []
  const trendingHeat = new Map<string, number>()

  const radarRaw: Omit<IntelItem, 'score' | 'escalated'>[] = []
  const radarHeat = new Map<string, number>()

  const addBatch = (
    target: Omit<IntelItem, 'score' | 'escalated'>[],
    heatMap: Map<string, number>,
    batch: Array<{ item: Omit<IntelItem, 'score' | 'escalated'>; heat: number }>
  ): void => {
    for (const b of batch) {
      if (!heatMap.has(b.item.id)) {
        target.push(b.item)
        heatMap.set(b.item.id, b.heat)
      }
    }
  }

  const ghToken = await getGhToken()
  const ghHeaders: Record<string, string> = ghToken ? { Authorization: `Bearer ${ghToken}` } : {}

  // 并行抓取全部真实源（失败记录真实错误，绝不填假数据）
  await Promise.all([
    // 1. GitHub Trending 页面
    fetchText('https://github.com/trending?since=daily', {}, 10000)
      .then((html) => addBatch(trendingRaw, trendingHeat, parseGitHubTrendingHtml(html, fetchedAt)))
      .catch((e) => {
        errors.trending = `GitHub Trending 获取失败：${e instanceof Error ? e.message : String(e)}`
      }),

    // 2. GitHub Search API：近 7 天新建按星标排序
    (async () => {
      const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)
      const url = `https://api.github.com/search/repositories?q=created:>=${since}&sort=stars&order=desc&per_page=10`
      const txt = await fetchText(url, ghHeaders, 10000)
      const json = JSON.parse(txt) as {
        items?: Array<{
          full_name: string
          html_url: string
          description?: string
          language?: string
          stargazers_count: number
        }>
      }
      const batch = (json.items ?? [])
        .map((repo) => {
          const safeUrl = sanitizeHttpUrl(repo.html_url)
          if (!safeUrl) return null
          return {
            item: {
              id: `gh7:${repo.full_name}`,
              source: 'github-rising' as IntelSourceKind,
              title: repo.full_name,
              url: safeUrl,
              summary: repo.description ?? '',
              meta: `${repo.language ?? 'Repo'} · ★${repo.stargazers_count} (近7天新建)`,
              fetchedAt
            },
            heat: Math.min(35, Math.round(Math.log10(repo.stargazers_count + 10) * 10))
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
      addBatch(trendingRaw, trendingHeat, batch)
    })().catch((e) => {
      errors.githubRising = `GitHub 飙升 API 失败：${e instanceof Error ? e.message : String(e)}`
    }),

    // 3. Hacker News Top Stories
    manifest.sources.hackerNews?.enabled
      ? (async () => {
          const idsTxt = await fetchText(
            'https://hacker-news.firebaseio.com/v0/topstories.json',
            {},
            8000
          )
          const ids = (JSON.parse(idsTxt) as number[]).slice(0, manifest.sources.hackerNews?.limit ?? 8)
          const stories = await Promise.all(
            ids.map((id) =>
              fetchText(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {}, 6000)
                .then((s) => JSON.parse(s) as { id: number; title?: string; url?: string; score?: number })
                .catch(() => null)
            )
          )
          const batch = stories
            .filter((s): s is { id: number; title: string; url?: string; score?: number } => Boolean(s?.title))
            .map((s) => ({
              item: {
                id: `hn:${s.id}`,
                source: 'hn' as IntelSourceKind,
                title: s.title,
                url: sanitizeHttpUrl(s.url) ?? `https://news.ycombinator.com/item?id=${s.id}`,
                meta: `HN · ▲${s.score ?? 0}`,
                fetchedAt
              },
              heat: Math.min(32, Math.round(Math.log10((s.score ?? 10) + 10) * 10))
            }))
          addBatch(radarRaw, radarHeat, batch)
        })().catch((e) => {
          errors.hn = `HN 获取失败：${e instanceof Error ? e.message : String(e)}`
        })
      : Promise.resolve(),

    // 4. Hugging Face Daily Papers
    manifest.sources.huggingFaceDailyPapers?.enabled
      ? (async () => {
          const limit = manifest.sources.huggingFaceDailyPapers?.limit ?? 8
          const txt = await fetchText(
            `https://huggingface.co/api/daily_papers?limit=${limit}`,
            {},
            9000
          )
          const list = JSON.parse(txt) as Array<{
            paper?: { id?: string; title?: string; upvotes?: number; summary?: string }
          }>
          const batch = list
            .filter((x) => x.paper?.title && x.paper?.id)
            .map((x) => ({
              item: {
                id: `hf:${x.paper!.id}`,
                source: 'hf' as IntelSourceKind,
                title: x.paper!.title!.replace(/\s+/g, ' ').trim(),
                url: `https://huggingface.co/papers/${x.paper!.id}`,
                summary: x.paper!.summary?.replace(/\s+/g, ' ').slice(0, 130),
                meta: `HF 每日论文 · 👍${x.paper!.upvotes ?? 0}`,
                fetchedAt
              },
              heat: Math.min(35, 16 + Math.round((x.paper!.upvotes ?? 0) / 5))
            }))
          addBatch(radarRaw, radarHeat, batch)
        })().catch((e) => {
          errors.hf = `HF 论文获取失败：${e instanceof Error ? e.message : String(e)}`
        })
      : Promise.resolve(),

    // 5. arXiv 最新 cs.AI / cs.CL
    manifest.sources.arxiv?.enabled
      ? (async () => {
          const q = encodeURIComponent(manifest.sources.arxiv?.query ?? 'cat:cs.AI OR cat:cs.CL')
          const limit = manifest.sources.arxiv?.limit ?? 8
          const xml = await fetchText(
            `https://export.arxiv.org/api/query?search_query=${q}&sortBy=submittedDate&sortOrder=descending&max_results=${limit}`,
            {},
            9000
          )
          const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? []
          const batch: Array<{ item: Omit<IntelItem, 'score' | 'escalated'>; heat: number }> = []
          for (const ent of entries) {
            const id = ent.match(/<id>([^<]+)<\/id>/)?.[1]?.trim()
            const title = ent.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.replace(/\s+/g, ' ').trim()
            const summary = ent.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]?.replace(/\s+/g, ' ').trim()
            const safeUrl = sanitizeHttpUrl(id)
            if (!safeUrl || !title) continue
            batch.push({
              item: {
                id: `arxiv:${safeUrl.split('/').pop()}`,
                source: 'arxiv',
                title,
                url: safeUrl,
                summary: summary?.slice(0, 120),
                meta: 'arXiv 最新论文',
                fetchedAt
              },
              heat: 20
            })
          }
          addBatch(radarRaw, radarHeat, batch)
        })().catch((e) => {
          errors.arxiv = `arXiv 获取失败：${e instanceof Error ? e.message : String(e)}`
        })
      : Promise.resolve()
  ])

  // 6. 本地写作库 04-Insight 灵感卡片
  if (manifest.sources.localInsights?.enabled) {
    for (const dir of localInsightDirs) {
      addBatch(radarRaw, radarHeat, scanLocalInsights(dir, fetchedAt))
    }
  }

  let trendingRanked = rankAndFilterIntel(
    trendingRaw,
    manifest.keywords,
    manifest.escalateThreshold,
    manifest.maxEscalated,
    trendingHeat
  )
  let radarRanked = rankAndFilterIntel(
    radarRaw,
    manifest.keywords,
    manifest.escalateThreshold,
    manifest.maxEscalated,
    radarHeat
  )

  // 7. 持久化分源本地缓存：抓取成功时更新缓存；单源偶发挂断时无缝回退至最近一次真实缓存并标注
  const prevCache = loadIntelCache(rootDir)
  const nextSources: Partial<Record<IntelSourceKind, IntelItem[]>> = { ...prevCache.sources }
  const cachedSources: string[] = []

  const syncOrFallback = (
    source: IntelSourceKind,
    bucket: 'trending' | 'radar',
    errKey?: string
  ): void => {
    const currentList = bucket === 'trending' ? trendingRanked : radarRanked
    const freshOfSource = currentList.filter((x) => x.source === source)
    if (freshOfSource.length > 0) {
      nextSources[source] = freshOfSource.slice(0, 15)
      return
    }
    const cachedList = prevCache.sources[source]
    if (errKey && errors[errKey] && Array.isArray(cachedList) && cachedList.length > 0) {
      const tagged = cachedList.map((it) => ({
        ...it,
        meta: it.meta?.includes('离线缓存') ? it.meta : `${it.meta ?? it.source} · 离线缓存`
      }))
      if (bucket === 'trending') {
        trendingRanked = [...trendingRanked, ...tagged].sort((a, b) => b.score - a.score)
      } else {
        radarRanked = [...radarRanked, ...tagged].sort((a, b) => b.score - a.score)
      }
      cachedSources.push(source)
    }
  }

  syncOrFallback('trending', 'trending', 'trending')
  syncOrFallback('github-rising', 'trending', 'githubRising')
  if (manifest.sources.hackerNews?.enabled) syncOrFallback('hn', 'radar', 'hn')
  if (manifest.sources.huggingFaceDailyPapers?.enabled) syncOrFallback('hf', 'radar', 'hf')
  if (manifest.sources.arxiv?.enabled) syncOrFallback('arxiv', 'radar', 'arxiv')

  try {
    saveIntelCache(rootDir, { updatedAt: fetchedAt, sources: nextSources })
  } catch {
    // ignore read-only / temp dir cache write error
  }

  return {
    trending: trendingRanked,
    radar: radarRanked,
    updatedAt: fetchedAt,
    cachedSources: cachedSources.length > 0 ? cachedSources : undefined,
    errors
  }
}
