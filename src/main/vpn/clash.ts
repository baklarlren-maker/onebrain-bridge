import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import YAML from 'yaml'
import type { VpnConfig } from '../config'
import type { VpnState } from '../../shared/types'

export interface ClashRuntimeAuth {
  controller: string
  secret: string
}

/** 从本机 Clash Verge config.yaml 读取控制器地址与密钥（仅在内存中使用，绝不入库） */
export function readClashControllerConfig(vpn: VpnConfig): ClashRuntimeAuth {
  let controller = vpn.controller
  let secret = ''

  const yamlPath = path.join(vpn.configDir, 'config.yaml')
  if (vpn.configDir && fs.existsSync(yamlPath)) {
    try {
      const parsed = YAML.parse(fs.readFileSync(yamlPath, 'utf-8')) as {
        'external-controller'?: string
        secret?: string
      } | null
      if (parsed?.['external-controller']) controller = String(parsed['external-controller'])
      if (parsed?.secret !== undefined && parsed.secret !== null) secret = String(parsed.secret)
    } catch {
      // 回退到 config 里的 controller
    }
  }

  return { controller, secret }
}

/**
 * 纯函数：按优先级链在可用代理列表里选出候选节点顺序。
 * 规则：对 prefer 中的每一项，先精确匹配，再忽略大小写包含匹配，去重输出。
 */
export function rankPreferredNodes(available: string[], prefer: string[]): string[] {
  const ordered: string[] = []
  const seen = new Set<string>()

  const add = (name: string): void => {
    if (!seen.has(name)) {
      seen.add(name)
      ordered.push(name)
    }
  }

  for (const target of prefer) {
    const exact = available.find((n) => n === target)
    if (exact) {
      add(exact)
      continue
    }
    const lower = target.toLowerCase()
    for (const cand of available) {
      if (cand.toLowerCase().includes(lower)) add(cand)
    }
  }

  return ordered
}

interface HttpResult {
  status: number
  body: string
}

function requestLocalJson(
  controller: string,
  method: 'GET' | 'PUT',
  urlPath: string,
  secret: string,
  payload?: unknown,
  timeoutMs = 5000
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const [host, portStr] = controller.split(':')
    const port = Number(portStr || 9097)
    const bodyStr = payload !== undefined ? JSON.stringify(payload) : undefined
    const headers: Record<string, string | number> = {}
    if (secret) headers.Authorization = `Bearer ${secret}`
    if (bodyStr !== undefined) {
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = Buffer.byteLength(bodyStr)
    }

    const req = http.request(
      { host: host || '127.0.0.1', port, path: urlPath, method, headers, timeout: timeoutMs },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf-8') })
        })
      }
    )
    req.on('timeout', () => {
      req.destroy(new Error('timeout'))
    })
    req.on('error', reject)
    if (bodyStr !== undefined) req.write(bodyStr)
    req.end()
  })
}

async function isControllerReady(auth: ClashRuntimeAuth): Promise<boolean> {
  try {
    const res = await requestLocalJson(auth.controller, 'GET', '/version', auth.secret, undefined, 1500)
    return res.status === 200
  } catch {
    return false
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

interface ClashProxyEntry {
  name: string
  type: string
  now?: string
  all?: string[]
}

async function isTcpPortOpen(host: string, port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port })
    const done = (ok: boolean): void => {
      sock.removeAllListeners()
      sock.destroy()
      resolve(ok)
    }
    sock.setTimeout(timeoutMs, () => done(false))
    sock.once('connect', () => done(true))
    sock.once('error', () => done(false))
  })
}

/** 纯函数：解析环境变量或 Windows 注册表 ProxyServer 字符串中的 host:port 端点 */
export function parseProxyEndpoint(raw: string): { host: string; port: number } | null {
  const clean = (raw || '').trim()
  if (!clean) return null
  const segments = clean.split(';').map((s) => s.trim()).filter(Boolean)
  const ordered = [
    ...segments.filter((s) => /^https=/i.test(s)),
    ...segments.filter((s) => /^http=/i.test(s)),
    ...segments
  ]
  for (const seg of ordered) {
    const rhs = seg.includes('=') ? seg.slice(seg.indexOf('=') + 1).trim() : seg
    const stripped = rhs.replace(/^[a-z]+:\/\//i, '').split('/')[0]
    const m = stripped.match(/^([^:\s]+):(\d{2,5})$/)
    if (m) {
      const port = Number(m[2])
      if (port > 0 && port <= 65535) return { host: m[1], port }
    }
  }
  return null
}

function readWindowsSystemProxy(): { host: string; port: number } | null {
  if (process.platform !== 'win32') return null
  try {
    const out = execFileSync(
      'reg.exe',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      { encoding: 'utf8', timeout: 1200, windowsHide: true }
    )
    const enabled = /ProxyEnable\s+REG_DWORD\s+0x1\b/i.test(out)
    if (!enabled) return null
    const serverMatch = out.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i)
    return serverMatch ? parseProxyEndpoint(serverMatch[1]) : null
  } catch {
    return null
  }
}

/** 检测环境/Windows 系统代理/常见本地代理端口（如 7890）是否已有外部代理在线，兼容非 Clash 独立代理客户端 */
export async function detectExternalProxy(): Promise<string | null> {
  const candidates: Array<{ host: string; port: number }> = []
  const envParsed = parseProxyEndpoint(process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '')
  if (envParsed) candidates.push(envParsed)
  const sysParsed = readWindowsSystemProxy()
  if (sysParsed) candidates.push(sysParsed)
  candidates.push({ host: '127.0.0.1', port: 7890 })

  const seen = new Set<string>()
  for (const c of candidates) {
    const key = `${c.host}:${c.port}`
    if (seen.has(key)) continue
    seen.add(key)
    if (await isTcpPortOpen(c.host, c.port)) return key
  }
  return null
}

/** 通过已检测到的本地系统代理端口实测外网 HTTP 连通往返耗时（兼容独立系统代理 / v2rayN / Clash 等所有 HTTP 代理） */
export async function probeSystemProxyLatency(
  testUrl = 'http://cp.cloudflare.com/generate_204',
  timeoutMs = 4500
): Promise<{ endpoint: string | null; delay: number | null }> {
  const ext = await detectExternalProxy()
  if (!ext) return { endpoint: null, delay: null }
  const parsed = parseProxyEndpoint(ext)
  if (!parsed) return { endpoint: ext, delay: null }

  const probeUrl = /^http:\/\//i.test(testUrl) ? testUrl : 'http://cp.cloudflare.com/generate_204'
  const u = new URL(probeUrl)
  const t0 = Date.now()

  const delay = await new Promise<number | null>((resolve) => {
    let settled = false
    const done = (val: number | null): void => {
      if (!settled) {
        settled = true
        resolve(val)
      }
    }
    const req = http.request(
      {
        host: parsed.host,
        port: parsed.port,
        path: u.toString(),
        method: 'GET',
        headers: { Host: u.host, 'User-Agent': 'OneBrainBridge-Probe/0.4' },
        timeout: timeoutMs
      },
      (res) => {
        res.resume()
        const code = res.statusCode ?? 0
        if (code > 0 && code < 500) {
          done(Math.max(1, Date.now() - t0))
        } else {
          done(null)
        }
      }
    )
    req.on('timeout', () => {
      req.destroy()
      done(null)
    })
    req.on('error', () => done(null))
    req.end()
  })

  return { endpoint: ext, delay }
}

/** 一键唤起或置前本机代理客户端窗口（支持已驻留托盘的独立代理客户端 / Clash Verge 单实例唤醒） */
export async function wakeStandaloneVpnApp(vpn: VpnConfig): Promise<{ ok: boolean; detail: string }> {
  const exe = (vpn.exe || '').trim()
  const baseName = exe ? path.basename(exe, path.extname(exe)).toLowerCase() : ''

  if (process.platform === 'win32' && baseName) {
    try {
      const win32 = await import('../dock/win32')
      const wins = win32.enumTopLevelWindows()
      const hit = wins.find(
        (w) =>
          w.processName.toLowerCase() === baseName ||
          (exe && w.exePath.toLowerCase() === exe.toLowerCase())
      )
      if (hit) {
        win32.focusWindow(hit.hwnd)
        return { ok: true, detail: `已置前代理客户端窗口：${hit.title || path.basename(exe)}` }
      }
    } catch {
      // 继续走进程唤起兜底
    }
  }

  if (exe && fs.existsSync(exe)) {
    try {
      const child = spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false })
      child.unref()
      return { ok: true, detail: `已唤起代理客户端：${path.basename(exe)}` }
    } catch (err) {
      return { ok: false, detail: `唤起代理客户端失败：${err instanceof Error ? err.message : String(err)}` }
    }
  }

  return { ok: false, detail: '未在本地配置中找到代理客户端可执行文件路径（vpn.exe）' }
}

/** 确保代理运行：Clash 系列自动切换到首选英国节点（UK2 → UK1 优先链），独立系统代理客户端自动识别并拉起 */
export async function connectPreferredVpn(vpn: VpnConfig, forceClash = false): Promise<VpnState> {
  if (!vpn.enabled) {
    return { status: 'unknown', detail: '配置已关闭 VPN 自动连接' }
  }

  const auth = readClashControllerConfig(vpn)
  const hasClashYaml = Boolean(vpn.configDir && fs.existsSync(path.join(vpn.configDir, 'config.yaml')))
  const isClashExe = /clash|verge|mihomo/i.test(path.basename(vpn.exe || ''))
  const isStandaloneProxyClient = !hasClashYaml && !isClashExe

  let ready = await isControllerReady(auth)

  if (!ready && (!forceClash || isStandaloneProxyClient)) {
    const ext = await detectExternalProxy()
    if (ext) {
      return {
        status: 'ok',
        node: `系统代理在线 (${ext})`,
        detail: isStandaloneProxyClient
          ? '独立代理客户端本地端口已就绪'
          : '检测到已有代理运行，避免冲突未重复拉起 Clash Verge（点击可切换）'
      }
    }
  }

  if (!ready && vpn.exe && fs.existsSync(vpn.exe)) {
    try {
      const child = spawn(vpn.exe, [], { detached: true, stdio: 'ignore', windowsHide: false })
      child.unref()
    } catch {
      // ignore spawn error, check below
    }
    const deadline = Date.now() + 12000
    while (Date.now() < deadline) {
      await sleep(600)
      if (await isControllerReady(auth)) {
        ready = true
        break
      }
      if (isStandaloneProxyClient) {
        const ext = await detectExternalProxy()
        if (ext) {
          return {
            status: 'ok',
            node: `系统代理在线 (${ext})`,
            detail: '已拉起独立代理客户端并连通本地代理端口'
          }
        }
      }
    }
  }

  if (!ready) {
    const extFallback = await detectExternalProxy()
    if (extFallback) {
      return {
        status: 'ok',
        node: `系统代理在线 (${extFallback})`,
        detail: '本地系统代理端口已在线'
      }
    }
    return {
      status: 'fail',
      detail: isStandaloneProxyClient
        ? '本地系统代理端口未就绪（请打开代理客户端连接节点）'
        : `Clash 控制接口 ${auth.controller} 未就绪（请检查 Clash Verge）`
    }
  }

  try {
    const res = await requestLocalJson(auth.controller, 'GET', '/proxies', auth.secret, undefined, 4000)
    if (res.status !== 200) {
      return { status: 'fail', detail: `读取代理列表失败 (HTTP ${res.status})` }
    }
    const data = JSON.parse(res.body) as { proxies: Record<string, ClashProxyEntry> }
    const proxies = data.proxies ?? {}

    // 找到配置的策略组；如果组名变了，兜底找第一个包含偏好节点的 Selector 组
    let groupName = vpn.group
    let group = proxies[groupName]
    if (!group || !Array.isArray(group.all)) {
      const fallback = Object.values(proxies).find(
        (p) =>
          p.type === 'Selector' &&
          Array.isArray(p.all) &&
          rankPreferredNodes(p.all, vpn.prefer).length > 0
      )
      if (fallback) {
        groupName = fallback.name
        group = fallback
      }
    }

    if (!group || !Array.isArray(group.all)) {
      return { status: 'fail', detail: `未找到策略组「${vpn.group}」` }
    }

    const candidates = rankPreferredNodes(group.all, vpn.prefer)
    if (candidates.length === 0) {
      return {
        status: 'fail',
        node: group.now,
        detail: `策略组「${groupName}」中未找到 ${vpn.prefer.join(' / ')}`
      }
    }

    // 依次测速，选第一个可用节点；若全部测速超时仍切到首选候选并提示
    for (const cand of candidates) {
      const delay = await testProxyDelay(auth, cand, vpn.testUrl, vpn.timeoutMs)
      if (delay !== null) {
        const put = await requestLocalJson(
          auth.controller,
          'PUT',
          `/proxies/${encodeURIComponent(groupName)}`,
          auth.secret,
          { name: cand },
          3000
        )
        if (put.status === 204 || put.status === 200) {
          return { status: 'ok', node: cand, delay }
        }
      }
    }

    // 所有候选测速失败：仍尝试切到第一个候选，告知用户测速超时
    const first = candidates[0]
    await requestLocalJson(
      auth.controller,
      'PUT',
      `/proxies/${encodeURIComponent(groupName)}`,
      auth.secret,
      { name: first },
      3000
    )
    return { status: 'ok', node: first, detail: '已切换但测速超时' }
  } catch (err) {
    return {
      status: 'fail',
      detail: `VPN 连接异常：${err instanceof Error ? err.message : String(err)}`
    }
  }
}

async function testProxyDelay(
  auth: ClashRuntimeAuth,
  proxyName: string,
  testUrl: string,
  timeoutMs: number
): Promise<number | null> {
  try {
    const q = `/proxies/${encodeURIComponent(proxyName)}/delay?timeout=${timeoutMs}&url=${encodeURIComponent(testUrl)}`
    const res = await requestLocalJson(auth.controller, 'GET', q, auth.secret, undefined, timeoutMs + 1500)
    if (res.status !== 200) return null
    const parsed = JSON.parse(res.body) as { delay?: number }
    return typeof parsed.delay === 'number' && parsed.delay > 0 ? parsed.delay : null
  } catch {
    return null
  }
}

export async function getVpnStatus(vpn: VpnConfig, withLatency = false): Promise<VpnState> {
  if (!vpn.enabled) return { status: 'unknown', detail: '未启用' }
  const auth = readClashControllerConfig(vpn)
  try {
    const res = await requestLocalJson(auth.controller, 'GET', '/proxies', auth.secret, undefined, 2000)
    if (res.status !== 200) return { status: 'fail', detail: '未连接' }
    const data = JSON.parse(res.body) as { proxies: Record<string, ClashProxyEntry> }
    const group = data.proxies?.[vpn.group]
    if (!group?.now) return { status: 'unknown', detail: '未找到策略组' }
    const delay = await testProxyDelay(auth, group.now, vpn.testUrl, 3000)
    return { status: 'ok', node: group.now, delay: delay ?? undefined }
  } catch {
    if (withLatency) {
      const probed = await probeSystemProxyLatency(vpn.testUrl, Math.min(4500, vpn.timeoutMs || 4500))
      if (probed.endpoint) {
        return {
          status: 'ok',
          node: `系统代理 (${probed.endpoint})`,
          delay: probed.delay ?? undefined,
          detail: probed.delay ? `实测连通 ${probed.delay}ms` : '本地端口在线（外网测速超时）'
        }
      }
    } else {
      const ext = await detectExternalProxy()
      if (ext) return { status: 'ok', node: `系统代理 (${ext})` }
    }
    return { status: 'fail', detail: '代理未运行（右键可唤起客户端）' }
  }
}
