import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { deepMerge, expandEnvVars, loadConfig, resolveConfigFile } from '../src/main/config'

describe('config（本机配置加载与隔离）', () => {
  it('expandEnvVars 展开 Windows 风格环境变量', () => {
    expect(expandEnvVars('%APPDATA%\\clash', { APPDATA: 'C:\\Users\\demo\\AppData\\Roaming' })).toBe(
      'C:\\Users\\demo\\AppData\\Roaming\\clash'
    )
    expect(expandEnvVars('%UNKNOWN_VAR%\\x', {})).toBe('%UNKNOWN_VAR%\\x')
  })

  it('deepMerge 保留基线未覆盖字段', () => {
    const out = deepMerge(
      { a: 1, nested: { x: 10, y: 20 } },
      { nested: { y: 99 } }
    )
    expect(out).toEqual({ a: 1, nested: { x: 10, y: 99 } })
  })

  it('resolveConfigFile 按 电脑名 > local > example 优先级解析', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-cfg-'))
    try {
      fs.writeFileSync(path.join(tmp, 'config.example.json'), '{}')
      expect(resolveConfigFile(tmp, 'HOST-A').isExampleFallback).toBe(true)

      fs.writeFileSync(path.join(tmp, 'config.local.json'), '{}')
      expect(path.basename(resolveConfigFile(tmp, 'HOST-A').filePath)).toBe('config.local.json')

      fs.writeFileSync(path.join(tmp, 'config.local.HOST-A.json'), '{}')
      expect(path.basename(resolveConfigFile(tmp, 'HOST-A').filePath)).toBe('config.local.HOST-A.json')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('能正确加载当前项目根目录配置', () => {
    const loaded = loadConfig(process.cwd(), 'NON_EXISTENT_HOST')
    expect(loaded.config.tagline).toContain('一键点火')
    expect(loaded.config.vpn.prefer).toEqual(['英国 UK2', '英国 UK1'])
  })
})
