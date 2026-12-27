import { execFile, spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { buildObsidianFileUri, sanitizeObsidianNoteTitle } from './obsidian'
import { parsePorcelainV2Files } from './git/status'
import type {
  DoclingIngestResult,
  DoclingPreviewResult,
  LocalAiEngineHealth,
  SmartCommitSuggestion,
  WhisperTranscribeResult
} from '../shared/types'

const execFileAsync = promisify(execFile)

export const ALLOWED_AUDIO_VIDEO_EXTS = new Set([
  '.wav',
  '.mp3',
  '.m4a',
  '.aac',
  '.flac',
  '.ogg',
  '.webm',
  '.mp4',
  '.mkv',
  '.mov'
])

export const ALLOWED_DOCLING_EXTS = new Set([
  '.pdf',
  '.docx',
  '.pptx',
  '.xlsx',
  '.html',
  '.htm',
  '.md',
  '.txt',
  '.csv'
])

let cachedHealth: LocalAiEngineHealth | null = null
let cachedHealthAt = 0

function findExecutable(binName: string, extraCandidates: string[] = []): string {
  const home = os.homedir()
  const localAppData = process.env.LOCALAPPDATA || ''
  const candidates = [
    path.join(home, '.local', 'bin', binName),
    ...(localAppData ? [path.join(localAppData, 'Programs', 'Ollama', binName)] : []),
    ...extraCandidates
  ]
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c
  }
  const pathDirs = (process.env.PATH || '').split(path.delimiter)
  for (const dir of pathDirs) {
    if (!dir) continue
    const full = path.join(dir.trim(), binName)
    if (fs.existsSync(full)) return full
  }
  return ''
}

function buildAiChildEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PYTHONIOENCODING: 'utf-8',
    PYTHONUTF8: '1',
    HF_ENDPOINT: process.env.HF_ENDPOINT || 'https://hf-mirror.com'
  }
  if (!env.HF_HOME) {
    for (const drive of ['E:', 'D:', 'C:']) {
      const candidate = path.join(drive, 'AI_Models', 'HuggingFace')
      if (fs.existsSync(candidate)) {
        env.HF_HOME = candidate
        break
      }
    }
  }
  if (!env.OLLAMA_MODELS) {
    for (const drive of ['E:', 'D:', 'C:']) {
      const candidate = path.join(drive, 'AI_Models', 'Ollama')
      if (fs.existsSync(candidate)) {
        env.OLLAMA_MODELS = candidate
        break
      }
    }
  }
  const localBin = path.join(os.homedir(), '.local', 'bin')
  if (fs.existsSync(localBin) && !(env.PATH || '').toLowerCase().includes(localBin.toLowerCase())) {
    env.PATH = `${localBin}${path.delimiter}${env.PATH || ''}`
  }
  return env
}

function httpJsonRequest<T>(
  urlStr: string,
  opts: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr)
    const payload = opts.body !== undefined ? Buffer.from(JSON.stringify(opts.body), 'utf-8') : null
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port || 80,
        path: u.pathname + u.search,
        method: opts.method ?? 'GET',
        timeout: opts.timeoutMs ?? 1200,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': payload.length
            }
          : undefined
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)))
        res.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf-8')
            resolve(JSON.parse(raw) as T)
          } catch (e) {
            reject(e)
          }
        })
      }
    )
    req.on('timeout', () => {
      req.destroy(new Error('timeout'))
    })
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

export function getCachedLocalAiHealth(): LocalAiEngineHealth {
  if (cachedHealth) return cachedHealth
  const whisperPath = findExecutable('whisper-ctranslate2.exe')
  const doclingPath = findExecutable('docling.exe')
  const ffmpegPath = findExecutable('ffmpeg.exe')
  const ollamaPath = findExecutable('ollama.exe')
  return {
    whisperReady: Boolean(whisperPath),
    whisperPath,
    doclingReady: Boolean(doclingPath),
    doclingPath,
    ffmpegReady: Boolean(ffmpegPath),
    ffmpegPath,
    ollamaInstalled: Boolean(ollamaPath),
    ollamaPath,
    ollamaOnline: false,
    ollamaModels: [],
    gpuAccelerated: Boolean(whisperPath || doclingPath)
  }
}

export async function probeLocalAiHealth(force = false): Promise<LocalAiEngineHealth> {
  if (!force && cachedHealth && Date.now() - cachedHealthAt < 15_000) {
    return cachedHealth
  }
  const base = getCachedLocalAiHealth()
  let ollamaOnline = false
  let ollamaModels: string[] = []
  try {
    const tags = await httpJsonRequest<{ models?: Array<{ name?: string }> }>(
      'http://127.0.0.1:11434/api/tags',
      { timeoutMs: 850 }
    )
    ollamaOnline = true
    ollamaModels = (tags.models ?? [])
      .map((m) => String(m.name || '').trim())
      .filter(Boolean)
      .slice(0, 12)
  } catch {
    ollamaOnline = false
  }
  cachedHealth = {
    ...base,
    ollamaOnline,
    ollamaModels
  }
  cachedHealthAt = Date.now()
  return cachedHealth
}

export function startLocalOllamaDaemon(): { ok: boolean; detail: string } {
  const ollamaPath = findExecutable('ollama.exe')
  if (!ollamaPath) {
    return { ok: false, detail: '本机未检测到 ollama.exe 安装路径' }
  }
  try {
    const child = spawn(ollamaPath, ['serve'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: buildAiChildEnv()
    })
    child.unref()
    return { ok: true, detail: '🚀 已在后台唤醒本地 Ollama 引擎 (127.0.0.1:11434)' }
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : '启动 Ollama 失败' }
  }
}

/** 纯函数：将 SRT 字幕文本解析为带时间戳的清晰 Markdown 列表与纯文本 */
export function parseSrtToMarkdown(srtRaw: string): { text: string; markdown: string } {
  const blocks = srtRaw
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)

  const mdLines: string[] = []
  const plainParts: string[] = []

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
    const timeIdx = lines.findIndex((l) => l.includes('-->'))
    if (timeIdx >= 0 && timeIdx + 1 < lines.length) {
      const timeRaw = lines[timeIdx]
      const m = timeRaw.match(/(\d{2}:\d{2}:\d{2})[,.]\d+\s*-->\s*(\d{2}:\d{2}:\d{2})/)
      const stamp = m ? `${m[1].replace(/^00:/, '')} → ${m[2].replace(/^00:/, '')}` : timeRaw
      const content = lines.slice(timeIdx + 1).join(' ').trim()
      if (content) {
        mdLines.push(`- **[${stamp}]** ${content}`)
        plainParts.push(content)
      }
    } else {
      const content = lines.filter((l) => !/^\d+$/.test(l)).join(' ').trim()
      if (content) {
        mdLines.push(`- ${content}`)
        plainParts.push(content)
      }
    }
  }

  return {
    text: plainParts.join(' '),
    markdown: mdLines.join('\n')
  }
}

/**
 * 第 1 项：调用本机 faster-whisper (whisper-ctranslate2 CUDA) 进行无限次零额度音视频极速转写
 */
export async function transcribeMediaWithWhisper(
  inputPath: string,
  opts: { language?: string } = {}
): Promise<WhisperTranscribeResult> {
  const resolved = path.resolve(inputPath || '')
  const ext = path.extname(resolved).toLowerCase()
  const sourceName = path.basename(resolved)
  if (!resolved || !fs.existsSync(resolved)) {
    return { ok: false, text: '', markdown: '', sourceName, engine: 'whisper', detail: '音视频文件不存在' }
  }
  if (!ALLOWED_AUDIO_VIDEO_EXTS.has(ext)) {
    return {
      ok: false,
      text: '',
      markdown: '',
      sourceName,
      engine: 'whisper',
      detail: `不支持的媒体扩展名 ${ext}（支持 mp3/m4a/wav/webm/mp4/mkv 等）`
    }
  }

  const whisperExe = findExecutable('whisper-ctranslate2.exe')
  if (!whisperExe) {
    return {
      ok: false,
      text: '',
      markdown: '',
      sourceName,
      engine: 'whisper',
      detail: '未检测到本机 whisper-ctranslate2.exe'
    }
  }

  const tmpDir = path.join(os.tmpdir(), `sb-whisper-${crypto.randomBytes(4).toString('hex')}`)
  fs.mkdirSync(tmpDir, { recursive: true })
  const env = buildAiChildEnv()

  try {
    let targetAudio = resolved
    const ffmpegExe = findExecutable('ffmpeg.exe')
    if (ffmpegExe && ext !== '.wav') {
      const normWav = path.join(tmpDir, 'input_16k.wav')
      await execFileAsync(
        ffmpegExe,
        ['-y', '-i', resolved, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', normWav],
        { timeout: 120_000, windowsHide: true, env }
      )
      if (fs.existsSync(normWav)) targetAudio = normWav
    }

    const langArgs = opts.language ? ['--language', opts.language] : []
    let usedEngine = 'faster-whisper (RTX CUDA FP16)'

    const runWhisper = async (device: 'cuda' | 'cpu', computeType: 'float16' | 'int8'): Promise<void> => {
      await execFileAsync(
        whisperExe,
        [
          targetAudio,
          '--output_dir',
          tmpDir,
          '--output_format',
          'srt',
          '--model',
          'small',
          '--device',
          device,
          '--compute_type',
          computeType,
          '--vad_filter',
          'True',
          ...langArgs
        ],
        { timeout: 240_000, windowsHide: true, env }
      )
    }

    try {
      await runWhisper('cuda', 'float16')
    } catch {
      usedEngine = 'faster-whisper (CPU INT8 兜底)'
      await runWhisper('cpu', 'int8')
    }

    const outFiles = fs.readdirSync(tmpDir)
    const srtFile = outFiles.find((f) => f.toLowerCase().endsWith('.srt'))
    if (!srtFile) {
      return {
        ok: false,
        text: '',
        markdown: '',
        sourceName,
        engine: usedEngine,
        detail: '转写进程结束但未产出字幕结果（可能音频无有效人声）'
      }
    }

    const srtContent = fs.readFileSync(path.join(tmpDir, srtFile), 'utf-8')
    const parsed = parseSrtToMarkdown(srtContent)
    const finalMd = parsed.markdown || '（未检测到清晰语音片段）'
    return {
      ok: true,
      text: parsed.text || finalMd,
      markdown: finalMd,
      sourceName,
      engine: usedEngine,
      detail: `✓ 已由 ${usedEngine} 完成「${sourceName}」转写`
    }
  } catch (err) {
    return {
      ok: false,
      text: '',
      markdown: '',
      sourceName,
      engine: 'faster-whisper',
      detail: `转写失败：${err instanceof Error ? err.message.split('\n')[0] : '未知错误'}`
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  }
}

export async function transcribeMicBufferWithWhisper(
  audioBytes: Uint8Array,
  extHint = '.webm'
): Promise<WhisperTranscribeResult> {
  if (!audioBytes || audioBytes.byteLength < 256) {
    return {
      ok: false,
      text: '',
      markdown: '',
      sourceName: '麦克风录音',
      engine: 'whisper',
      detail: '录音时长过短或无有效音频字节'
    }
  }
  if (audioBytes.byteLength > 48 * 1024 * 1024) {
    return {
      ok: false,
      text: '',
      markdown: '',
      sourceName: '麦克风录音',
      engine: 'whisper',
      detail: '单次在线录音缓冲区超出 48MB 上限，请改用音视频文件转写'
    }
  }
  const safeExt = ALLOWED_AUDIO_VIDEO_EXTS.has(extHint.toLowerCase()) ? extHint.toLowerCase() : '.webm'
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const tmpFile = path.join(os.tmpdir(), `星桥录音_${stamp}${safeExt}`)
  fs.writeFileSync(tmpFile, Buffer.from(audioBytes))
  try {
    return await transcribeMediaWithWhisper(tmpFile)
  } finally {
    try {
      fs.unlinkSync(tmpFile)
    } catch {
      // ignore
    }
  }
}

function stripHtmlToReadableMarkdown(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<(p|div|br|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * 调用本机 RTX 5070 Ti Docling (CUDA) 提纯 PDF / Word / PPT / Excel / 网页为 Markdown 预览（供统一「智能入库判断舱」先翻译判断、查重推荐，用户确认后再落库）
 */
export async function extractDocumentToMarkdownWithDocling(
  docPath: string
): Promise<DoclingPreviewResult> {
  const resolvedDoc = path.resolve(docPath || '')
  const ext = path.extname(resolvedDoc).toLowerCase()
  const rawTitle = path.basename(resolvedDoc, ext)
  const sourceFileName = path.basename(resolvedDoc)

  if (!resolvedDoc || !fs.existsSync(resolvedDoc)) {
    return {
      ok: false,
      title: rawTitle,
      sourceFileName,
      markdownBody: '',
      engine: 'docling',
      detail: '源文档不存在'
    }
  }
  if (!ALLOWED_DOCLING_EXTS.has(ext)) {
    return {
      ok: false,
      title: rawTitle,
      sourceFileName,
      markdownBody: '',
      engine: 'docling',
      detail: `不支持的文档格式 ${ext}（支持 pdf/docx/pptx/xlsx/html/md/txt/csv）`
    }
  }

  let extractedMd = ''
  let usedEngine = 'Docling 2.159 (RTX 5070 Ti CUDA)'

  if (ext === '.md' || ext === '.txt' || ext === '.csv') {
    usedEngine = '星桥原生零延迟直读'
    const raw = fs.readFileSync(resolvedDoc, 'utf-8')
    extractedMd = ext === '.csv' ? '```csv\n' + raw.slice(0, 40_000) + '\n```' : raw
  } else {
    const doclingExe = findExecutable('docling.exe')
    const tmpDir = path.join(os.tmpdir(), `sb-docling-${crypto.randomBytes(4).toString('hex')}`)
    fs.mkdirSync(tmpDir, { recursive: true })
    try {
      if (doclingExe) {
        await execFileAsync(doclingExe, ['--to', 'md', '--output', tmpDir, resolvedDoc], {
          timeout: 240_000,
          windowsHide: true,
          env: buildAiChildEnv()
        })
        const mdFile = fs.readdirSync(tmpDir).find((f) => f.toLowerCase().endsWith('.md'))
        if (mdFile) {
          extractedMd = fs.readFileSync(path.join(tmpDir, mdFile), 'utf-8')
        }
      }
      if (!extractedMd && (ext === '.html' || ext === '.htm')) {
        usedEngine = '星桥 HTML 语义提纯器'
        extractedMd = stripHtmlToReadableMarkdown(fs.readFileSync(resolvedDoc, 'utf-8'))
      }
    } catch (err) {
      if (ext === '.html' || ext === '.htm') {
        usedEngine = '星桥 HTML 语义提纯器 (兜底)'
        extractedMd = stripHtmlToReadableMarkdown(fs.readFileSync(resolvedDoc, 'utf-8'))
      } else {
        return {
          ok: false,
          title: rawTitle,
          sourceFileName,
          markdownBody: '',
          engine: usedEngine,
          detail: `Docling 解析异常：${err instanceof Error ? err.message.split('\n')[0] : '未知错误'}`
        }
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
  }

  if (!extractedMd.trim()) {
    return {
      ok: false,
      title: rawTitle,
      sourceFileName,
      markdownBody: '',
      engine: usedEngine,
      detail: '文档解析结果为空（可能为受密码保护的加密文件）'
    }
  }

  return {
    ok: true,
    title: rawTitle,
    sourceFileName,
    markdownBody: extractedMd.trim(),
    engine: usedEngine,
    detail: `✓ 已由 ${usedEngine} 提纯《${sourceFileName}》，请确认下方推荐落库方案`
  }
}

/**
 * 第 2 项：调用本机 Docling (CUDA) 将 PDF / Word / PPT / Excel / 网页提纯为高保真 Markdown 并直存选定 Obsidian 库
 */
export async function ingestDocumentToObsidianWithDocling(
  docPath: string,
  vaultPath: string
): Promise<DoclingIngestResult> {
  const resolvedDoc = path.resolve(docPath || '')
  const resolvedVault = path.resolve(vaultPath || '')
  const ext = path.extname(resolvedDoc).toLowerCase()
  const rawTitle = path.basename(resolvedDoc, ext)

  if (!resolvedDoc || !fs.existsSync(resolvedDoc)) {
    return { ok: false, title: rawTitle, markdownPreview: '', engine: 'docling', detail: '源文档不存在' }
  }
  if (!ALLOWED_DOCLING_EXTS.has(ext)) {
    return {
      ok: false,
      title: rawTitle,
      markdownPreview: '',
      engine: 'docling',
      detail: `不支持的文档格式 ${ext}（支持 pdf/docx/pptx/xlsx/html/md/txt/csv）`
    }
  }
  if (!resolvedVault || !fs.existsSync(resolvedVault)) {
    return { ok: false, title: rawTitle, markdownPreview: '', engine: 'docling', detail: '目标 Obsidian 知识库目录不存在' }
  }

  let extractedMd = ''
  let usedEngine = 'Docling 2.159 (RTX CUDA)'

  if (ext === '.md' || ext === '.txt' || ext === '.csv') {
    usedEngine = '星桥原生零延迟直读'
    const raw = fs.readFileSync(resolvedDoc, 'utf-8')
    extractedMd = ext === '.csv' ? '```csv\n' + raw.slice(0, 40_000) + '\n```' : raw
  } else {
    const doclingExe = findExecutable('docling.exe')
    const tmpDir = path.join(os.tmpdir(), `sb-docling-${crypto.randomBytes(4).toString('hex')}`)
    fs.mkdirSync(tmpDir, { recursive: true })
    try {
      if (doclingExe) {
        await execFileAsync(
          doclingExe,
          ['--to', 'md', '--output', tmpDir, resolvedDoc],
          { timeout: 240_000, windowsHide: true, env: buildAiChildEnv() }
        )
        const mdFile = fs.readdirSync(tmpDir).find((f) => f.toLowerCase().endsWith('.md'))
        if (mdFile) {
          extractedMd = fs.readFileSync(path.join(tmpDir, mdFile), 'utf-8')
        }
      }
      if (!extractedMd && (ext === '.html' || ext === '.htm')) {
        usedEngine = '星桥 HTML 语义提纯器'
        extractedMd = stripHtmlToReadableMarkdown(fs.readFileSync(resolvedDoc, 'utf-8'))
      }
    } catch (err) {
      if (ext === '.html' || ext === '.htm') {
        usedEngine = '星桥 HTML 语义提纯器 (兜底)'
        extractedMd = stripHtmlToReadableMarkdown(fs.readFileSync(resolvedDoc, 'utf-8'))
      } else {
        return {
          ok: false,
          title: rawTitle,
          markdownPreview: '',
          engine: usedEngine,
          detail: `Docling 解析异常：${err instanceof Error ? err.message.split('\n')[0] : '未知错误'}`
        }
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
  }

  if (!extractedMd.trim()) {
    return {
      ok: false,
      title: rawTitle,
      markdownPreview: '',
      engine: usedEngine,
      detail: '文档解析结果为空（可能为受密码保护的加密文件）'
    }
  }

  const vaultName = path.basename(resolvedVault) || resolvedVault
  const inboxFolder = fs.existsSync(path.join(resolvedVault, '00-Inbox')) ? '00-Inbox' : 'StarBridge-Inbox'
  const targetDir = path.join(resolvedVault, inboxFolder)
  fs.mkdirSync(targetDir, { recursive: true })

  const now = new Date()
  const dateTag = now.toISOString().slice(0, 10)
  const safeTitle = sanitizeObsidianNoteTitle(rawTitle)
  const fileName = `${dateTag}_提纯_${safeTitle}.md`
  const fullPath = path.join(targetDir, fileName)
  const relPath = path.relative(resolvedVault, fullPath)

  const docLines = [
    '---',
    `title: "${rawTitle.replace(/"/g, '\\"')}"`,
    `source_file: "${path.basename(resolvedDoc).replace(/"/g, '\\"')}"`,
    `engine: "${usedEngine}"`,
    `ingested_at: "${now.toISOString()}"`,
    'tags:',
    '  - starbridge',
    '  - docling-ingest',
    '---',
    '',
    `# ${rawTitle}`,
    '',
    `> 由 **${usedEngine}** 于 ${now.toLocaleString('zh-CN', { hour12: false })} 提纯归档`,
    '',
    extractedMd.trim()
  ]

  fs.writeFileSync(fullPath, docLines.join('\n'), 'utf-8')
  const obsidianUri = buildObsidianFileUri(vaultName, relPath)
  return {
    ok: true,
    title: rawTitle,
    markdownPreview: extractedMd.trim().slice(0, 320),
    notePath: fullPath,
    relPath,
    obsidianUri,
    vaultName,
    engine: usedEngine,
    detail: `📄 已由 ${usedEngine} 提纯存入「${vaultName}/${inboxFolder}」`
  }
}

/**
 * 纯函数（第 3 项第一层 0ms 离线引擎）：根据真实变更文件列表与 diff --stat 自动归类推导精准中文 Conventional Commit
 */
export function synthesizeHeuristicCommitMessage(
  changedFiles: string[],
  diffStatStdout = ''
): { message: string; summary: string } {
  if (changedFiles.length === 0) {
    return { message: 'chore: 同步工作区状态', summary: '当前工作区无未提交变更' }
  }

  const scopes = new Set<string>()
  const topics: string[] = []
  const addTopic = (s: string, t: string): void => {
    scopes.add(s)
    if (!topics.includes(t)) topics.push(t)
  }

  let onlyDocs = true
  let onlyTests = true

  for (const raw of changedFiles) {
    const f = raw.replace(/\\/g, '/').toLowerCase()
    if (!f.endsWith('.md') && !f.endsWith('.xlsx') && !f.startsWith('docs/')) onlyDocs = false
    if (!f.startsWith('tests/') && !f.includes('.test.')) onlyTests = false

    if (f.includes('dock/') || f.includes('win32')) addTopic('dock', 'Win32磁吸与Z序守卫')
    else if (f.includes('localaitools')) addTopic('ai', '本地GPU离线AI工具链')
    else if (f.includes('worldprogress') || f.includes('cosmic/') || f.includes('stage3d')) {
      addTopic('worlds', '三世界交互与3D舞台存档')
    } else if (f.includes('layout')) addTopic('layout', '三排响应式布局与分隔线')
    else if (f.includes('webviews')) addTopic('webview', '内嵌网页舱划词直投')
    else if (f.includes('slotgrid') || f.includes('topticker') || f.includes('rightsidebar') || f.includes('settingsmodal')) {
      addTopic('hud', '舰桥HUD面板与交互护栏')
    } else if (f.includes('.agents/skills')) addTopic('skills', '自包含专项技能库')
    else if (f.startsWith('tests/')) addTopic('test', '自动化回归单测')
    else if (f.startsWith('docs/') || f.endsWith('.md') || f.endsWith('.xlsx')) {
      addTopic('docs', '工程文档与知识图谱')
    } else if (f.includes('electron-builder') || f.endsWith('package.json')) {
      addTopic('build', '桌面打包与依赖工程化')
    }
  }

  const prefix = onlyDocs ? 'docs' : onlyTests ? 'test' : topics.length > 0 ? 'feat' : 'chore'
  const scopePart = [...scopes].slice(0, 2).join(',')
  const head = scopePart ? `${prefix}(${scopePart})` : prefix
  const bodyDesc =
    topics.length > 0
      ? `升级${topics.slice(0, 3).join('、')}`
      : `更新 ${path.basename(changedFiles[0])}${changedFiles.length > 1 ? ` 等 ${changedFiles.length} 个文件` : ''}`

  const statTail = diffStatStdout.trim().split(/\r?\n/).pop()?.trim() || `涉及 ${changedFiles.length} 个变更文件`
  return {
    message: `${head}: ${bodyDesc} (${changedFiles.length} files)`.slice(0, 120),
    summary: statTail
  }
}

/**
 * 第 3 项：双层智能拟写 Commit 说明（0ms 本地 Git Diff 分析 + Ollama 在线自动增强）
 */
export async function generateSmartCommitMessage(repoPath: string): Promise<SmartCommitSuggestion> {
  const resolved = path.resolve(repoPath || '')
  if (!resolved || !fs.existsSync(resolved)) {
    return {
      ok: false,
      message: '',
      engine: 'diff-heuristic',
      summary: '仓库目录不存在'
    }
  }

  try {
    const [statusRes, statRes] = await Promise.all([
      execFileAsync('git', ['-C', resolved, '-c', 'core.quotePath=false', 'status', '--porcelain=v2'], {
        timeout: 6000,
        windowsHide: true
      }),
      execFileAsync('git', ['-C', resolved, 'diff', '--stat', 'HEAD'], {
        timeout: 6000,
        windowsHide: true
      }).catch(() => ({ stdout: '' }))
    ])

    const files = parsePorcelainV2Files(statusRes.stdout, 80)
    const heuristic = synthesizeHeuristicCommitMessage(files, statRes.stdout)
    if (files.length === 0) {
      return {
        ok: true,
        message: heuristic.message,
        engine: 'diff-heuristic',
        summary: heuristic.summary
      }
    }

    const health = await probeLocalAiHealth()
    if (health.ollamaOnline && health.ollamaModels.length > 0) {
      const pickedModel =
        health.ollamaModels.find((m) => /coder|qwen|deepseek|llama/i.test(m)) ?? health.ollamaModels[0]
      try {
        const prompt = [
          '你是资深工程师，请根据以下 Git 变更文件列表，输出一行简洁规范的中文 Conventional Commit 提交信息（如 feat(dock): ...），严禁输出引号、解释或多行内容，长度不超过 72 字：',
          `变更文件(${files.length})：${files.slice(0, 18).join(', ')}`,
          `统计：${heuristic.summary}`
        ].join('\n')
        const resp = await httpJsonRequest<{ response?: string }>('http://127.0.0.1:11434/api/generate', {
          method: 'POST',
          timeoutMs: 3800,
          body: {
            model: pickedModel,
            prompt,
            stream: false,
            options: { temperature: 0.2, num_predict: 80 }
          }
        })
        const cleanLine = (resp.response || '')
          .replace(/```[a-z]*/gi, '')
          .replace(/[\r\n"`]+/g, ' ')
          .trim()
          .slice(0, 120)
        if (cleanLine.length >= 8) {
          return {
            ok: true,
            message: cleanLine,
            engine: 'ollama',
            summary: `由本地 Ollama (${pickedModel}) 基于 ${files.length} 个变更文件生成`
          }
        }
      } catch {
        // Ollama 超时自动无感降级至 0ms 启发式引擎
      }
    }

    return {
      ok: true,
      message: heuristic.message,
      engine: 'diff-heuristic',
      summary: `基于 ${files.length} 个真实变更模块即时推导（${heuristic.summary}）`
    }
  } catch (err) {
    return {
      ok: false,
      message: '',
      engine: 'diff-heuristic',
      summary: err instanceof Error ? err.message.split('\n')[0] : '读取 Git 状态失败'
    }
  }
}
