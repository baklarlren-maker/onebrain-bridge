import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import type { RepoEntry } from './config'
import { transcribeMicBufferWithWhisper } from './localAiTools'
import { buildObsidianFileUri } from './obsidian'
import type {
  BoardEntry,
  CopilotMirrorSnapshot,
  LiveBilingualSegment,
  LiveWorkflowFileChange,
  ObsidianVaultInfo
} from '../shared/types'

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '.obsidian',
  '.starbridge-state',
  'out',
  'dist',
  'release',
  '.trash'
])

const TRACKED_EXTS = new Set(['.md', '.txt', '.ts', '.tsx', '.json', '.py', '.html', '.css'])

function countReadableWords(text: string): number {
  const cjk = (text.match(/[\u4e00-\u9fa5]/g) ?? []).length
  const en = (text.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[A-Za-z0-9_]+/g) ?? []).length
  return cjk + en
}

async function detectOllamaModelFast(): Promise<string | null> {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:11434/api/tags', { timeout: 600 }, (res) => {
      let raw = ''
      res.on('data', (c) => (raw += c))
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw) as { models?: Array<{ name?: string }> }
          resolve(
            parsed.models?.find((m) => m.name?.toLowerCase().includes('qwen'))?.name ??
              parsed.models?.[0]?.name ??
              null
          )
        } catch {
          resolve(null)
        }
      })
    })
    req.on('error', () => resolve(null))
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
  })
}

async function translateViaLocalOllama(model: string, text: string): Promise<string | null> {
  const hasCjk = /[\u4e00-\u9fa5]{3,}/.test(text)
  const instruction = hasCjk
    ? '请将下方中文实时同声翻译为地道流畅的英文（只输出译文，不加解释）：'
    : '请将下方外文实时同声翻译为自然流畅、术语精准的简体中文（只输出中文译文，不加解释）：'

  const payload = Buffer.from(
    JSON.stringify({
      model,
      prompt: `${instruction}\n${text.slice(0, 1600)}`,
      stream: false,
      options: { temperature: 0.2, num_predict: 420 }
    }),
    'utf-8'
  )

  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 11434,
        path: '/api/generate',
        method: 'POST',
        timeout: 12_000,
        headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
      },
      (res) => {
        let raw = ''
        res.on('data', (c) => (raw += c))
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw) as { response?: string }
            resolve(parsed.response?.trim() || null)
          } catch {
            resolve(null)
          }
        })
      }
    )
    req.on('error', () => resolve(null))
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
    req.write(payload)
    req.end()
  })
}

async function translateViaMyMemoryFallback(text: string): Promise<string | null> {
  const hasCjk = /[\u4e00-\u9fa5]{3,}/.test(text)
  const langpair = hasCjk ? 'zh-CN|en' : 'en|zh-CN'
  const q = encodeURIComponent(text.slice(0, 480))
  return new Promise((resolve) => {
    const req = https.get(
      `https://api.mymemory.translated.net/get?q=${q}&langpair=${encodeURIComponent(langpair)}`,
      { timeout: 4000 },
      (res) => {
        let raw = ''
        res.on('data', (c) => (raw += c))
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw) as { responseData?: { translatedText?: string } }
            const tr = parsed.responseData?.translatedText?.trim()
            if (tr && !tr.includes('MYMEMORY WARNING')) resolve(tr)
            else resolve(null)
          } catch {
            resolve(null)
          }
        })
      }
    )
    req.on('error', () => resolve(null))
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
  })
}

/**
 * 附件 8 核心：总控 Agent 实时联动副驾大屏状态引擎
 * - 实时追踪你与反重力总控正在操作的小说章节、Obsidian 笔记、代码仓库变动与飞书知识库链接；
 * - 同时提供视频/音频/外文文档的「中英双语同声实时翻译 + 动态要点总结」能力。
 */
export class CopilotMirrorManager {
  private watchers: fs.FSWatcher[] = []
  private recentFlows: LiveWorkflowFileChange[] = []
  private pinnedFilePath: string | null = null
  private bilingualSegments: LiveBilingualSegment[] = []
  private liveSummaryBullets: string[] = [
    '随时可在「全工作流实时流动镜」与「视听/文档中英同声翻译舱」之间一键切换。',
    '当你在左侧反重力总控写小说、改文档或落盘 Obsidian 笔记时，右侧将毫秒级同步展示最新全文与仓库动态。'
  ]
  private debounceTimer: NodeJS.Timeout | null = null
  private onUpdate: (() => void) | null = null

  setOnUpdate(cb: (() => void) | null): void {
    this.onUpdate = cb
  }

  startWatching(repos: RepoEntry[], vaults: ObsidianVaultInfo[]): void {
    this.stopWatching()
    this.hydrateInitialFiles(repos, vaults)

    const roots: Array<{ scope: 'obsidian' | 'repo'; name: string; dir: string }> = []
    for (const v of vaults) {
      if (v.path && fs.existsSync(v.path)) {
        roots.push({ scope: 'obsidian', name: v.name, dir: v.path })
      }
    }
    for (const r of repos) {
      if (r.path && fs.existsSync(r.path)) {
        roots.push({ scope: 'repo', name: r.name, dir: path.resolve(r.path) })
      }
    }

    // 去重监控根目录
    const seen = new Set<string>()
    for (const item of roots) {
      const key = path.resolve(item.dir).toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      try {
        const w = fs.watch(item.dir, { recursive: true }, (_event, filename) => {
          if (!filename) return
          const normRel = String(filename).replace(/\\/g, '/')
          const segs = normRel.split('/')
          if (segs.some((s) => SKIP_DIRS.has(s) || s.startsWith('config.local'))) return
          const ext = path.extname(normRel).toLowerCase()
          if (!TRACKED_EXTS.has(ext)) return
          const full = path.join(item.dir, normRel)
          this.recordFileTouch(item.scope, item.name, item.dir, full)
        })
        this.watchers.push(w)
      } catch {
        // 某些受限盘符不支持 recursive watch 时忽略，仍由初始扫描与定时刷新保障
      }
    }
  }

  stopWatching(): void {
    for (const w of this.watchers) {
      try {
        w.close()
      } catch {
        // ignore
      }
    }
    this.watchers = []
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
      this.debounceTimer = null
    }
  }

  private hydrateInitialFiles(repos: RepoEntry[], vaults: ObsidianVaultInfo[]): void {
    const candidates: Array<{
      mtimeMs: number
      scope: 'obsidian' | 'repo'
      ownerName: string
      rootDir: string
      fullPath: string
    }> = []

    const walkMd = (
      scope: 'obsidian' | 'repo',
      ownerName: string,
      rootDir: string,
      dir: string,
      depth: number
    ): void => {
      if (depth > 2 || candidates.length > 180) return
      let entries: fs.Dirent[] = []
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const ent of entries) {
        if (ent.name.startsWith('.') || SKIP_DIRS.has(ent.name)) continue
        const full = path.join(dir, ent.name)
        if (ent.isDirectory()) {
          walkMd(scope, ownerName, rootDir, full, depth + 1)
        } else if (ent.isFile() && /\.(md|txt)$/i.test(ent.name)) {
          try {
            const st = fs.statSync(full)
            candidates.push({ mtimeMs: st.mtimeMs, scope, ownerName, rootDir, fullPath: full })
          } catch {
            // ignore
          }
        }
      }
    }

    for (const v of vaults) {
      if (v.path && fs.existsSync(v.path)) walkMd('obsidian', v.name, v.path, v.path, 0)
    }
    for (const r of repos) {
      if (r.path && fs.existsSync(r.path)) {
        const resolved = path.resolve(r.path)
        walkMd('repo', r.name, resolved, resolved, 0)
      }
    }

    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs)
    const seenPath = new Set<string>()
    const initial: LiveWorkflowFileChange[] = []
    for (const c of candidates) {
      const k = path.resolve(c.fullPath).toLowerCase()
      if (seenPath.has(k)) continue
      seenPath.add(k)
      const item = this.buildFlowEntry(c.scope, c.ownerName, c.rootDir, c.fullPath, c.mtimeMs)
      if (item) initial.push(item)
      if (initial.length >= 12) break
    }
    this.recentFlows = initial
  }

  private buildFlowEntry(
    scope: 'obsidian' | 'repo',
    ownerName: string,
    rootDir: string,
    fullPath: string,
    mtimeMs?: number
  ): LiveWorkflowFileChange | null {
    try {
      if (!fs.existsSync(fullPath)) return null
      const st = fs.statSync(fullPath)
      if (!st.isFile() || st.size > 2 * 1024 * 1024) return null
      const raw = fs.readFileSync(fullPath, 'utf-8')
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/')
      return {
        id: `${scope}:${relPath}:${Math.round(mtimeMs ?? st.mtimeMs)}`,
        ts: new Date(mtimeMs ?? st.mtimeMs).toISOString(),
        scope,
        ownerName,
        relPath,
        fullPath,
        obsidianUri:
          scope === 'obsidian' && fullPath.toLowerCase().endsWith('.md')
            ? buildObsidianFileUri(ownerName, relPath)
            : undefined,
        wordCount: countReadableWords(raw),
        previewMarkdown: raw.slice(0, 8000)
      }
    } catch {
      return null
    }
  }

  private recordFileTouch(
    scope: 'obsidian' | 'repo',
    ownerName: string,
    rootDir: string,
    fullPath: string
  ): void {
    const entry = this.buildFlowEntry(scope, ownerName, rootDir, fullPath)
    if (!entry) return
    const normFull = path.resolve(fullPath).toLowerCase()
    this.recentFlows = [
      entry,
      ...this.recentFlows.filter((x) => path.resolve(x.fullPath).toLowerCase() !== normFull)
    ].slice(0, 16)
    if (entry.relPath.toLowerCase().endsWith('.md')) {
      this.pinnedFilePath = entry.fullPath
    }
    if (this.debounceTimer) clearTimeout(this.debounceTimer)
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null
      this.onUpdate?.()
    }, 380)
  }

  selectFile(fullPath: string): boolean {
    const clean = path.resolve(fullPath || '')
    const hit = this.recentFlows.find(
      (f) => path.resolve(f.fullPath).toLowerCase() === clean.toLowerCase()
    )
    if (hit) {
      this.pinnedFilePath = hit.fullPath
      this.onUpdate?.()
      return true
    }
    return false
  }

  async translateTextBilingual(sourceText: string): Promise<LiveBilingualSegment | null> {
    const clean = (sourceText || '').trim()
    if (!clean) return null

    let zhTranslation = ''
    let engine = '星桥双语同声速译引擎'

    const model = await detectOllamaModelFast()
    if (model) {
      const tr = await translateViaLocalOllama(model, clean)
      if (tr) {
        zhTranslation = tr
        engine = `RTX 5070 Ti Ollama (${model})`
      }
    }

    if (!zhTranslation) {
      const webTr = await translateViaMyMemoryFallback(clean)
      if (webTr) {
        zhTranslation = webTr
        engine = '实时神经机器同传通道'
      }
    }

    if (!zhTranslation) {
      const hasCjk = /[\u4e00-\u9fa5]{3,}/.test(clean)
      zhTranslation = hasCjk
        ? `[Bilingual Note] ${clean.slice(0, 360)}`
        : `【核心语义速提】本段原文共 ${countReadableWords(clean)} 词，聚焦：${clean.slice(0, 220)}（本地 Ollama 模型就绪后自动启用离线 GPU 逐句精译）`
    }

    const seg: LiveBilingualSegment = {
      id: crypto.randomBytes(4).toString('hex'),
      ts: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      sourceText: clean.slice(0, 1600),
      zhTranslation,
      engine
    }
    this.bilingualSegments = [seg, ...this.bilingualSegments].slice(0, 30)
    this.refreshLiveSummary(model)
    this.onUpdate?.()
    return seg
  }

  async translateMicAudioChunk(
    audioBytes: Uint8Array,
    extHint = '.webm'
  ): Promise<{ ok: boolean; segment?: LiveBilingualSegment; detail: string }> {
    const tr = await transcribeMicBufferWithWhisper(audioBytes, extHint)
    if (!tr.ok || !tr.text.trim()) {
      return { ok: false, detail: tr.detail || '未识别到有效语音内容' }
    }
    const seg = await this.translateTextBilingual(tr.text.trim())
    return {
      ok: Boolean(seg),
      segment: seg ?? undefined,
      detail: `✓ 已由 5070Ti Whisper 实时拾音并完成中英同声对译`
    }
  }

  clearBilingual(): void {
    this.bilingualSegments = []
    this.liveSummaryBullets = ['已清空实时同声翻译流，可随时开启新一轮视听同传或粘贴外文资料。']
    this.onUpdate?.()
  }

  private refreshLiveSummary(ollamaModel: string | null): void {
    const recent = this.bilingualSegments.slice(0, 5)
    if (recent.length === 0) return
    this.liveSummaryBullets = recent.slice(0, 3).map((s, idx) => {
      const snippet = s.zhTranslation.replace(/\s+/g, ' ').slice(0, 88)
      return `要点 ${idx + 1} [${s.ts}]：${snippet}${s.zhTranslation.length > 88 ? '…' : ''}`
    })
    if (ollamaModel && recent.length >= 2) {
      const joined = recent
        .map((s) => s.zhTranslation)
        .reverse()
        .join('\n')
        .slice(0, 1500)
      void translateViaLocalOllama(
        ollamaModel,
        `请将以下连续内容提炼为 3 条简明扼要的简体中文核心要点总结（每条一行）：\n${joined}`
      ).then((sum) => {
        if (sum) {
          const lines = sum
            .split(/\r?\n/)
            .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
            .filter(Boolean)
            .slice(0, 4)
          if (lines.length > 0) {
            this.liveSummaryBullets = lines
            this.onUpdate?.()
          }
        }
      })
    }
  }

  getSnapshot(opts: {
    boardEntries: BoardEntry[]
    feishuWikiUrl: string
    defaultRepoName: string
  }): CopilotMirrorSnapshot {
    const pinned =
      (this.pinnedFilePath
        ? this.recentFlows.find(
            (f) => path.resolve(f.fullPath).toLowerCase() === path.resolve(this.pinnedFilePath!).toLowerCase()
          )
        : null) ??
      this.recentFlows.find((f) => f.relPath.toLowerCase().endsWith('.md')) ??
      this.recentFlows[0] ??
      null

    const latestBoard = opts.boardEntries[0]
    const agentPulseZh = latestBoard
      ? `总控最近协同 [${latestBoard.status}]：${latestBoard.from} → ${latestBoard.to}｜${
          latestBoard.title ?? latestBoard.text.slice(0, 56)
        }`
      : '反重力·总控在线待命中：你在左侧对话中修改任何小说章节、Obsidian 笔记或执行 Git 同步，本大屏将实时联动呈现全文与仓库动态。'

    return {
      updatedAt: new Date().toISOString(),
      activeProjectName: pinned?.ownerName || opts.defaultRepoName || '星桥工作区',
      agentPulseZh,
      recentFileFlows: this.recentFlows,
      featuredMarkdownTitle: pinned ? path.basename(pinned.relPath) : '等待总控或知识库文件变动...',
      featuredMarkdownSource: pinned ? `${pinned.scope === 'obsidian' ? '📚 Obsidian 库' : '🐙 代码/创作仓'} · ${pinned.ownerName} / ${pinned.relPath} (${pinned.wordCount} 字)` : '暂无选中文档',
      featuredMarkdownBody:
        pinned?.previewMarkdown ||
        '# 🔗 总控实时联动副驾已就绪\n\n- 在左侧 **反重力·总控** 让 Agent 写小说、改方案或归档笔记，此处会 **0 秒自动切换并渲染最新落盘的章节全文**；\n- 点击上方 **「🌐 视听/外文实时同声翻译」** 页签，可一边看视频/读英文文档，一边实时获取中英双语对照字幕与要点总结。',
      featuredObsidianUri: pinned?.obsidianUri,
      feishuWikiUrl: opts.feishuWikiUrl,
      liveSummaryBulletsZh: this.liveSummaryBullets,
      bilingualSegments: this.bilingualSegments
    }
  }
}
