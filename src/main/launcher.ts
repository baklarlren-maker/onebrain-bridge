import { spawn } from 'node:child_process'
import fs from 'node:fs'
import type { AppEntry } from './config'
import type { BootItem } from '../shared/types'
import { enumTopLevelWindows } from './dock/win32'
import { isCandidateMainWindow } from './dock/engine'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

function countMatchingWindows(processNames: string[], excludeHwnds: Set<number>): number {
  const names = new Set(processNames.map((n) => n.toLowerCase()))
  return enumTopLevelWindows(excludeHwnds).filter(
    (w) => isCandidateMainWindow(w) && names.has(w.processName.toLowerCase())
  ).length
}

export async function ensureAppRunning(
  key: string,
  entry: AppEntry,
  excludeHwnds: Set<number>,
  timeoutMs = 15000
): Promise<BootItem> {
  const needCount = (entry.windowIndex ?? 0) + 1
  const current = countMatchingWindows(entry.processNames, excludeHwnds)

  if (current >= needCount) {
    return {
      id: `app:${key}`,
      label: entry.label,
      status: 'ok',
      detail: '已在运行，直接接入'
    }
  }

  if (!entry.autoLaunch) {
    return {
      id: `app:${key}`,
      label: entry.label,
      status: 'warn',
      detail: '按需窗口：当前未打开第 2 窗口（可手动新建或点击启动）'
    }
  }

  if (!entry.exe || !fs.existsSync(entry.exe)) {
    return {
      id: `app:${key}`,
      label: entry.label,
      status: 'fail',
      detail: `未找到程序：${entry.exe || '(未配置)'}`
    }
  }

  try {
    const child = spawn(entry.exe, entry.args ?? [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    })
    child.unref()
  } catch (err) {
    return {
      id: `app:${key}`,
      label: entry.label,
      status: 'fail',
      detail: `启动异常：${err instanceof Error ? err.message : String(err)}`
    }
  }

  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await sleep(500)
    if (countMatchingWindows(entry.processNames, excludeHwnds) >= needCount) {
      return {
        id: `app:${key}`,
        label: entry.label,
        status: 'ok',
        detail: '已启动并就绪'
      }
    }
  }

  return {
    id: `app:${key}`,
    label: entry.label,
    status: 'warn',
    detail: '已拉起进程，窗口仍在加载（稍后点「重新吸附」）'
  }
}

export function launchSingleApp(entry: AppEntry): { ok: boolean; error?: string } {
  if (!entry.exe || !fs.existsSync(entry.exe)) {
    return { ok: false, error: `未找到程序：${entry.exe}` }
  }
  try {
    const child = spawn(entry.exe, entry.args ?? [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    })
    child.unref()
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
