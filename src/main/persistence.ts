// 原子持久化工具（临时文件 + rename，崩溃不断档；损坏 JSON 自动备份隔离并安全回退）
import fs from 'node:fs'
import path from 'node:path'

export function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`
  const payload = JSON.stringify(data, null, 2)
  fs.writeFileSync(tmpPath, payload, 'utf-8')
  try {
    fs.renameSync(tmpPath, filePath)
  } catch {
    // Windows 极少数并发句柄占用时退回覆盖写并清理临时文件
    fs.writeFileSync(filePath, payload, 'utf-8')
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
    } catch {
      // ignore
    }
  }
}

export interface SafeReadResult<T> {
  value: T
  recoveredFromCorruption: boolean
  backupPath?: string
}

export function readJsonSafe<T>(filePath: string, fallback: T): SafeReadResult<T> {
  if (!fs.existsSync(filePath)) {
    return { value: fallback, recoveredFromCorruption: false }
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '')
    if (!raw.trim()) throw new Error('empty json')
    return { value: JSON.parse(raw) as T, recoveredFromCorruption: false }
  } catch {
    const backupPath = `${filePath}.corrupt.${Date.now()}`
    try {
      fs.renameSync(filePath, backupPath)
    } catch {
      // ignore rename failure
    }
    return { value: fallback, recoveredFromCorruption: true, backupPath }
  }
}
