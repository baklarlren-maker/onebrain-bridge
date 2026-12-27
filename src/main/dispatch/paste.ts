// 剪贴板无痕粘贴注入（人工在环 HITL：串行互斥锁 + 前景窗口核验 + 绝不自动按回车发送）
import { clipboard } from 'electron'
import koffi from 'koffi'
import { focusWindow, getForegroundHwnd, getWindowProcessId } from '../dock/win32'

const user32 = koffi.load('user32.dll')

const KEYBDINPUT = koffi.struct('KEYBDINPUT', {
  wVk: 'uint16_t',
  wScan: 'uint16_t',
  dwFlags: 'uint32_t',
  time: 'uint32_t',
  dwExtraInfo: 'uintptr_t'
})

// 64 位 Windows 上 INPUT 结构体大小为 40 字节（type:4 + pad:4 + union:32）
const INPUT_KBD = koffi.struct('INPUT_KBD', {
  type: 'uint32_t',
  _pad: 'uint32_t',
  ki: KEYBDINPUT,
  _unionPad: koffi.array('uint8_t', 8)
})

const SendInput = user32.func('uint32_t __stdcall SendInput(uint32_t cInputs, INPUT_KBD *pInputs, int cbSize)')

const INPUT_KEYBOARD = 1
const KEYEVENTF_KEYUP = 0x0002
const VK_CONTROL = 0x11
const VK_V = 0x56

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

function sendCtrlV(): number {
  const mk = (vk: number, flags = 0) => ({
    type: INPUT_KEYBOARD,
    _pad: 0,
    ki: { wVk: vk, wScan: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 },
    _unionPad: [0, 0, 0, 0, 0, 0, 0, 0]
  })
  const inputs = [
    mk(VK_CONTROL, 0),
    mk(VK_V, 0),
    mk(VK_V, KEYEVENTF_KEYUP),
    mk(VK_CONTROL, KEYEVENTF_KEYUP)
  ]
  return Number(SendInput(inputs.length, inputs, koffi.sizeof(INPUT_KBD)))
}

let pasteMutex: Promise<unknown> = Promise.resolve()

/**
 * 串行化安全粘贴（防吞词保留剪贴板兜底版）：
 * 写入派单文本 -> 等待窗口激活 -> 校验前景句柄（支持同进程子窗口容错与一次重聚焦） -> 发送 Ctrl+V -> 600ms 稳定窗口 -> 保留派单在剪贴板兜底。
 * 注意：绝不自动按回车，由用户在目标 AI 框中确认后再发；若目标输入框未聚焦，随手按一次 Ctrl+V 即可补贴，绝不吞词。
 */
export function safePasteToFocusedWindow(
  text: string,
  expectedHwnd?: number
): Promise<{ ok: boolean; sentKeys: number; detail?: string }> {
  const run = async (): Promise<{ ok: boolean; sentKeys: number; detail?: string }> => {
    await clipboard.writeText(text)
    await sleep(220)
    if (expectedHwnd) {
      const expectedPid = getWindowProcessId(expectedHwnd)
      const isTargetActive = (): boolean => {
        const fg = getForegroundHwnd()
        if (!fg) return false
        if (fg === expectedHwnd) return true
        return expectedPid > 0 && getWindowProcessId(fg) === expectedPid
      }
      if (!isTargetActive()) {
        focusWindow(expectedHwnd)
        await sleep(200)
      }
      if (!isTargetActive()) {
        return {
          ok: false,
          sentKeys: 0,
          detail: '目标窗口未置前，已中止自动按键防误投；派单文本已保留在剪贴板（点目标输入框按 Ctrl+V 即可粘贴）'
        }
      }
    }
    const sentKeys = sendCtrlV()
    await sleep(600)
    return {
      ok: sentKeys > 0,
      sentKeys,
      detail:
        sentKeys > 0
          ? '已粘贴到目标窗口并保留剪贴板兜底（若光标未在输入框可按 Ctrl+V 补贴，确认后按回车发送）'
          : '模拟按键未生效，派单文本已保留在剪贴板（请点目标框按 Ctrl+V）'
    }
  }

  const next = pasteMutex.then(run, run)
  pasteMutex = next.catch(() => {})
  return next
}
