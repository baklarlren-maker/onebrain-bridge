import { describe, expect, it } from 'vitest'
import type { AppEntry } from '../src/main/config'
import { DockEngine, matchWindowsToSlots } from '../src/main/dock/engine'
import type { NativeWindowInfo } from '../src/main/dock/win32'

const mkWin = (partial: Partial<NativeWindowInfo>): NativeWindowInfo => ({
  hwnd: 1,
  pid: 100,
  processName: 'Antigravity',
  exePath: 'D:\\Antigravity\\App\\Antigravity.exe',
  title: 'Antigravity',
  className: 'Chrome_WidgetWin_1',
  rect: { x: 0, y: 0, w: 1200, h: 800 },
  minimized: false,
  maximized: false,
  ...partial
})

describe('dock/engine（多窗口匹配与防重分配）', () => {
  const apps: Record<string, AppEntry> = {
    antigravity: {
      label: '反重力 · 总控',
      exe: '',
      processNames: ['Antigravity'],
      slot: 'command',
      windowIndex: 0,
      autoLaunch: true
    },
    antigravity2: {
      label: '反重力 · 窗口 2',
      exe: '',
      processNames: ['Antigravity'],
      slot: 'antigravity2',
      windowIndex: 1,
      autoLaunch: false
    },
    doubao: {
      label: '豆包',
      exe: '',
      processNames: ['Doubao'],
      slot: 'doubao',
      autoLaunch: true
    }
  }

  it('同一应用开 2 个窗口时，分别分配给 command 与 antigravity2，绝不重复', () => {
    const wins = [
      mkWin({ hwnd: 101, rect: { x: 0, y: 0, w: 1400, h: 900 }, title: 'Antigravity - 主' }),
      mkWin({ hwnd: 102, rect: { x: 100, y: 100, w: 900, h: 700 }, title: 'Antigravity - 副' }),
      mkWin({ hwnd: 103, rect: { x: 0, y: 0, w: 40, h: 40 }, title: 'tiny helper' })
    ]
    const matched = matchWindowsToSlots(wins, apps)
    expect(matched.command?.hwnd).toBe(101)
    expect(matched.antigravity2?.hwnd).toBe(102)
    expect(matched.doubao).toBeUndefined()
  })

  it('只开 1 个反重力窗口时，不会把它重复分配给 antigravity2', () => {
    const wins = [mkWin({ hwnd: 201 })]
    const matched = matchWindowsToSlots(wins, apps)
    expect(matched.command?.hwnd).toBe(201)
    expect(matched.antigravity2).toBeUndefined()
  })

  it('重扫时优先保持已绑定 HWND 稳定，不随意跳窗', () => {
    const wins = [
      mkWin({ hwnd: 301, rect: { x: 0, y: 0, w: 800, h: 600 } }),
      mkWin({ hwnd: 302, rect: { x: 0, y: 0, w: 1600, h: 900 } })
    ]
    const matched = matchWindowsToSlots(wins, apps, { command: 301, antigravity2: 302 })
    expect(matched.command?.hwnd).toBe(301)
    expect(matched.antigravity2?.hwnd).toBe(302)
  })

  it('配置 titleIncludes 时按标题子串精准分槽（防止同进程浏览器/PWA 串槽）', () => {
    const pwaApps: Record<string, AppEntry> = {
      gemini: {
        label: 'Gemini',
        exe: '',
        processNames: ['chrome'],
        titleIncludes: ['gemini'],
        slot: 'gemini',
        autoLaunch: false
      },
      doubao: {
        label: '豆包',
        exe: '',
        processNames: ['chrome'],
        titleIncludes: ['豆包', 'doubao'],
        slot: 'doubao',
        autoLaunch: false
      }
    }
    const wins = [
      mkWin({ hwnd: 401, processName: 'chrome', title: 'GitHub - Explore' }),
      mkWin({ hwnd: 402, processName: 'chrome', title: '豆包 AI 工作台' }),
      mkWin({ hwnd: 403, processName: 'chrome', title: 'Google Gemini Pro' })
    ]
    const matched = matchWindowsToSlots(wins, pwaApps)
    expect(matched.doubao?.hwnd).toBe(402)
    expect(matched.gemini?.hwnd).toBe(403)
  })

  it('DockEngine.focusSlot 对后台 portal 或无可见目标的槽位严格返回 false，绝不越界置前', () => {
    const engine = new DockEngine()
    const internal = engine as unknown as {
      managed: Map<string, { slot: string; hwnd: number; attach: string }>
    }
    internal.managed.set('githubDesktop', {
      slot: 'githubDesktop',
      hwnd: 99999999,
      attach: 'portal'
    })
    expect(engine.focusSlot('githubDesktop')).toBe(false)
    expect(engine.findForegroundPortalSlot(0)).toBeNull()
  })
})
