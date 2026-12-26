import { describe, expect, it } from 'vitest'
import { parseProxyEndpoint, rankPreferredNodes } from '../src/main/vpn/clash'

describe('vpn/clash（UK2 → UK1 节点优先链与系统代理端点解析）', () => {
  const prefer = ['英国 UK2', '英国 UK1']

  it('UK2 和 UK1 都存在时，优先 UK2 再退回 UK1', () => {
    const available = ['香港 HK1', '英国 UK1', '英国 UK2', '美国 US1']
    expect(rankPreferredNodes(available, prefer)).toEqual(['英国 UK2', '英国 UK1'])
  })

  it('仅存在 UK1 时，自动退回 UK1', () => {
    const available = ['香港 HK1', '英国 UK1', '日本 JP1']
    expect(rankPreferredNodes(available, prefer)).toEqual(['英国 UK1'])
  })

  it('支持带后缀的节点名（如「英国 UK2 住宅」）', () => {
    const available = ['香港 HK1', '英国 UK2 住宅', '英国 UK1']
    expect(rankPreferredNodes(available, prefer)).toEqual(['英国 UK2 住宅', '英国 UK1'])
  })

  it('没有任何匹配时返回空数组', () => {
    expect(rankPreferredNodes(['香港 HK1', '新加坡 SG1'], prefer)).toEqual([])
  })

  it('兼容解析 HTTP URL、裸 host:port 与 Windows 注册表多协议 ProxyServer 字符串', () => {
    expect(parseProxyEndpoint('http://127.0.0.1:7890')).toEqual({ host: '127.0.0.1', port: 7890 })
    expect(parseProxyEndpoint('127.0.0.1:7890')).toEqual({ host: '127.0.0.1', port: 7890 })
    expect(parseProxyEndpoint('http=127.0.0.1:7892;https=127.0.0.1:7893')).toEqual({
      host: '127.0.0.1',
      port: 7893
    })
    expect(parseProxyEndpoint('')).toBeNull()
  })
})
