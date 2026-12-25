// 剪贴板无痕粘贴注入（人工在环 HITL：默认只粘贴到目标输入框，绝不自动按回车发送）
import { clipboard } from 'electron'
import koffi from 'koffi'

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

/**
 * 备份用户原剪贴板 -> 写入派单文本 -> 激活目标窗并发送 Ctrl+V -> 还原原剪贴板。
 * 注意：绝不自动按回车，由用户在目标 AI 框中确认后再发。
 */
export async function safePasteToFocusedWindow(text: string): Promise<{ ok: boolean; sentKeys: number }> {
  const prevText = await clipboard.readText()
  await clipboard.writeText(text)
  await sleep(160)
  const sentKeys = sendCtrlV()
  await sleep(240)
  if (prevText) await clipboard.writeText(prevText)
  return { ok: sentKeys > 0, sentKeys }
}
