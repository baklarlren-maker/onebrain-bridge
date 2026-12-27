import { execFile } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  detectSensitivePaths,
  executeGitRepoAction,
  parsePorcelainV2,
  parsePorcelainV2Files
} from './git/status'
import { synthesizeHeuristicCommitMessage } from './localAiTools'
import { buildObsidianFileUri, sanitizeObsidianNoteTitle } from './obsidian'
import type {
  BatchGitPlanItem,
  BatchGuidedGitResult,
  GuidedGitExecResult,
  GuidedIngestExecResult,
  ObsidianVaultInfo,
  PlainActionOption,
  PlainGitDiagnosis,
  PlainGitFileChangeZh,
  PlainIngestDiagnosis
} from '../shared/types'

const execFileAsync = promisify(execFile)

/**
 * 判断文件是否属于「软件外观 / 插件 / 编辑器工作区配置」（而非用户的核心正文笔记或业务代码）
 */
export function isSoftwareConfigPath(rawFile: string): boolean {
  const low = rawFile.replace(/\\/g, '/').trim().toLowerCase()
  return (
    low === '.obsidian' ||
    low.startsWith('.obsidian/') ||
    low.startsWith('.vscode/') ||
    low.startsWith('.idea/') ||
    low.endsWith('.workspace')
  )
}

/**
 * 纯函数：把晦涩的英文文件路径与 Git 变更码翻译成用户一眼能看懂的中文人话说明，并区分「核心正文/代码」与「软件外观配置」
 */
export function explainFileInPlainChinese(rawFile: string, statusCode = 'M'): PlainGitFileChangeZh {
  const norm = rawFile.replace(/\\/g, '/').trim()
  const low = norm.toLowerCase()
  const base = path.basename(norm)
  const group: 'core' | 'config' = isSoftwareConfigPath(norm) ? 'config' : 'core'

  const statusZh =
    statusCode === '?' || statusCode === 'A'
      ? '新增文件'
      : statusCode === 'D'
        ? '删除文件'
        : statusCode === 'R'
          ? '重命名'
          : '修改内容'

  let meaningZh = `更新了「${base}」文件内容`
  if (low.includes('.obsidian/appearance.json')) {
    meaningZh = 'Obsidian 知识库的深色外观、主题色与 CSS 皮肤开关设置'
  } else if (low.includes('.obsidian/app.json')) {
    meaningZh = 'Obsidian 编辑器阅读模式、行宽与基础偏好设置'
  } else if (low.includes('.obsidian/graph.json')) {
    meaningZh = 'Obsidian 关系图谱节点色彩与连线显示布局配置'
  } else if (low.includes('.obsidian/core-plugins.json') || low.includes('.obsidian/community-plugins.json')) {
    meaningZh = 'Obsidian 插件启用清单配置'
  } else if (low.includes('.obsidian/snippets')) {
    meaningZh = `星桥自动同步的 Obsidian 三主题配色皮肤 (${base})`
  } else if (low.includes('.obsidian/workspace')) {
    meaningZh = 'Obsidian 窗口标签页上次打开位置记录（正常自动变动）'
  } else if (low.startsWith('clippings/')) {
    meaningZh = `网页剪藏知识素材 (${base})`
  } else if (low.includes('.agents/skills/')) {
    meaningZh = `随项目携带的 AI 专项技能指令 (${base})`
  } else if (low.startsWith('01-canon/') || low.includes('_dashboard.md') || low.includes('_relations.json')) {
    meaningZh = `创作世界观正典设定与人物关系档案 (${base})`
  } else if (low.endsWith('.docx') || low.endsWith('.doc')) {
    meaningZh = `Word 正式排版文档 / 样稿手册：《${base}》`
  } else if (low.endsWith('.pptx') || low.endsWith('.ppt')) {
    meaningZh = `演示文稿课件：《${base}》`
  } else if (low.endsWith('.xlsx') || low.endsWith('.csv')) {
    meaningZh = `数据总表 / 知识清单表格：《${base}》`
  } else if (low.endsWith('.md')) {
    meaningZh = `知识笔记 / 文章章节稿件：《${base.replace(/\.md$/i, '')}》`
  } else if (low.endsWith('.html') || low.endsWith('.htm')) {
    meaningZh = `可视化交互网页 / 阅读版报告：《${base}》`
  } else if (low.endsWith('.py') || low.endsWith('.ps1')) {
    meaningZh = `自动化处理与生成脚本 (${base})`
  } else if (low.startsWith('src/renderer/')) {
    meaningZh = `星桥工作台前端可视化界面模块 (${base})`
  } else if (low.startsWith('src/main/')) {
    meaningZh = `星桥工作台后台核心引擎模块 (${base})`
  } else if (low.startsWith('src/shared/') || low.startsWith('src/preload/')) {
    meaningZh = `前后端通信接口与布局规则定义 (${base})`
  } else if (low.startsWith('tests/')) {
    meaningZh = `自动化质量验收测试脚本 (${base})`
  } else if (low === 'package.json' || low === 'package-lock.json') {
    meaningZh = '软件功能依赖包与启动脚本清单'
  }

  return {
    file: norm,
    statusZh,
    meaningZh,
    group
  }
}

function parsePorcelainWithStatusCodes(
  stdout: string,
  limit = 200
): Array<{ file: string; code: string }> {
  const out: Array<{ file: string; code: string }> = []
  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trimEnd()
    if (!line) continue
    if (line.startsWith('? ')) {
      out.push({ file: line.slice(2).trim(), code: '?' })
    } else if (line.startsWith('1 ')) {
      const parts = line.split(' ')
      if (parts.length >= 9) {
        const xy = parts[1] || 'M.'
        const code = xy.includes('D') ? 'D' : xy.includes('A') ? 'A' : 'M'
        out.push({ file: parts.slice(8).join(' '), code })
      }
    } else if (line.startsWith('2 ')) {
      const tabParts = line.split('\t')
      const head = tabParts[0].split(' ')
      if (head.length >= 10) out.push({ file: head.slice(9).join(' '), code: 'R' })
    }
    if (out.length >= limit) break
  }
  return out
}

async function tryOllamaBriefZh(prompt: string, timeoutMs = 2000): Promise<string | null> {
  try {
    const tags = await new Promise<{ models?: Array<{ name?: string }> }>((resolve, reject) => {
      const req = http.get('http://127.0.0.1:11434/api/tags', { timeout: 550 }, (res) => {
        let raw = ''
        res.on('data', (c) => (raw += c))
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw))
          } catch (e) {
            reject(e)
          }
        })
      })
      req.on('error', reject)
      req.on('timeout', () => {
        req.destroy()
        reject(new Error('timeout'))
      })
    })
    const model =
      tags.models?.find((m) => m.name?.includes('qwen'))?.name ?? tags.models?.[0]?.name
    if (!model) return null

    const body = Buffer.from(
      JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { temperature: 0.2, num_predict: 110 }
      }),
      'utf-8'
    )
    return await new Promise<string | null>((resolve) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: 11434,
          path: '/api/generate',
          method: 'POST',
          timeout: timeoutMs,
          headers: { 'Content-Type': 'application/json', 'Content-Length': body.length }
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
      req.write(body)
      req.end()
    })
  } catch {
    return null
  }
}

/**
 * 将生涩英文的 Git 变更状态翻译成大白话现状 + 「核心正文 vs 软件外观配置」分组 + 推荐单选操作方案
 */
export async function diagnoseGitRepoInPlainChinese(
  repoPath: string,
  repoDisplayName?: string
): Promise<PlainGitDiagnosis> {
  const resolved = path.resolve(repoPath || '')
  const repoName = repoDisplayName || path.basename(resolved) || '当前项目库'

  if (!resolved || !fs.existsSync(resolved)) {
    return {
      repoName,
      repoPath: resolved,
      branch: 'main',
      changesCount: 0,
      aheadCount: 0,
      behindCount: 0,
      coreCount: 0,
      configCount: 0,
      categorySummaryZh: '⚠ 目录不存在',
      headlineZh: `未在本机找到「${repoName}」文件夹`,
      detailExplanationZh: '该仓库目录可能已被移动或尚未克隆到当前电脑。',
      riskLevel: 'clean',
      riskLabelZh: '⚠ 目录不存在',
      blockedFiles: [],
      changedFilesZh: [],
      suggestedCommitZh: '',
      options: []
    }
  }

  const [statusRes, statRes, remoteRes] = await Promise.all([
    execFileAsync(
      'git',
      ['-C', resolved, '-c', 'core.quotePath=false', 'status', '--porcelain=v2', '--branch'],
      { timeout: 6000, windowsHide: true }
    ).catch(() => ({ stdout: '' })),
    execFileAsync('git', ['-C', resolved, 'diff', '--stat', 'HEAD'], {
      timeout: 6000,
      windowsHide: true
    }).catch(() => ({ stdout: '' })),
    execFileAsync('git', ['-C', resolved, 'remote', 'get-url', 'origin'], {
      timeout: 4000,
      windowsHide: true
    }).catch(() => ({ stdout: '' }))
  ])

  const parsed = parsePorcelainV2(statusRes.stdout)
  const allChangedFiles = parsePorcelainV2Files(statusRes.stdout, 200)
  const codedFiles = parsePorcelainWithStatusCodes(statusRes.stdout, 200)
  const blockedFiles = detectSensitivePaths(allChangedFiles)
  const allExplained = codedFiles.map((c) => explainFileInPlainChinese(c.file, c.code))

  const coreItems = allExplained.filter((x) => x.group === 'core')
  const configItems = allExplained.filter((x) => x.group === 'config')
  const coreCount = coreItems.length
  const configCount = configItems.length

  // 优先把核心正文排在前面，再接软件配置，上限 36 条供面板分组浏览
  const changedFilesZh = [...coreItems.slice(0, 28), ...configItems.slice(0, 12)]

  const remoteUrl = remoteRes.stdout.trim().toLowerCase()
  const isPublicHint =
    repoName.includes('公开') ||
    remoteUrl.includes('onebrain-bridge') ||
    remoteUrl.endsWith('/-ip.git') ||
    remoteUrl.endsWith('/-ip')

  const heuristic = synthesizeHeuristicCommitMessage(
    coreItems.length > 0 ? coreItems.map((x) => x.file) : allChangedFiles,
    statRes.stdout
  )
  const branch = parsed.branch || 'main'

  let categorySummaryZh = '🟢 本机与云端完全一致'
  if (parsed.changes > 0) {
    if (coreCount > 0 && configCount > 0) {
      categorySummaryZh = `📄 核心正文/代码 ${coreCount} 项 + ⚙ 软件外观/插件配置 ${configCount} 项`
    } else if (coreCount > 0) {
      categorySummaryZh = `📄 核心正文/代码资产 ${coreCount} 项（无多余软件配置噪音）`
    } else {
      categorySummaryZh = `⚙ 仅软件外观/插件配置变动 ${configCount} 项（你的正文稿件未改动）`
    }
    if (parsed.ahead > 0) {
      categorySummaryZh += ` ｜ 另有 ${parsed.ahead} 个已打包版本待传云端`
    }
  } else if (parsed.ahead > 0) {
    categorySummaryZh = `📤 本机无未存修改，仅 ${parsed.ahead} 个已打包版本待上传 GitHub 云端`
  } else if (parsed.behind > 0) {
    categorySummaryZh = `📥 云端有 ${parsed.behind} 个新版本待拉取到这台电脑`
  }

  // 1. 敏感隐私文件拦截态
  if (blockedFiles.length > 0) {
    return {
      repoName,
      repoPath: resolved,
      branch,
      isPublicHint,
      changesCount: parsed.changes,
      aheadCount: parsed.ahead,
      behindCount: parsed.behind,
      coreCount,
      configCount,
      categorySummaryZh: `🛑 拦截到私密文件：${blockedFiles.join('、')}`,
      headlineZh: `🛑 星桥安全卫士已自动拦住 ${blockedFiles.length} 个本机私密配置文件，防止误传网络`,
      detailExplanationZh: `检测到待保存列表中包含私密文件（${blockedFiles.join('、')}）。请先将其移出或加入 .gitignore 后再同步。`,
      riskLevel: 'sensitive-blocked',
      riskLabelZh: '🔴 检测到本机私密文件（已自动保护拦截）',
      blockedFiles,
      changedFilesZh,
      suggestedCommitZh: heuristic.message,
      options: [
        {
          id: 'open-ghd-inspect',
          titleZh: '打开桌面对比视图排查私密文件',
          descZh: '查看并取消勾选私密文件后再由星桥自动同步',
          recommended: true,
          tone: 'warn',
          stepsPreviewZh: ['打开可视化文件列表', '排除私密配置项']
        }
      ]
    }
  }

  // 2. 完全干净无待办态
  if (parsed.changes === 0 && parsed.ahead === 0 && parsed.behind === 0) {
    return {
      repoName,
      repoPath: resolved,
      branch,
      isPublicHint,
      changesCount: 0,
      aheadCount: 0,
      behindCount: 0,
      coreCount: 0,
      configCount: 0,
      categorySummaryZh,
      headlineZh: `✅ 《${repoName}》本机与云端 GitHub 已 100% 同步一致，没有任何未保存改动`,
      detailExplanationZh:
        '你当前所有文档和代码都已妥善保存在本机与云端，无需做任何额外操作；也可以点下方按钮检查一下云端有没有新动态。',
      riskLevel: 'clean',
      riskLabelZh: '🟢 本机与云端完全一致（零风险）',
      blockedFiles: [],
      changedFilesZh: [],
      suggestedCommitZh: '',
      options: [
        {
          id: 'fetch-only',
          titleZh: '检查一下云端 GitHub 有无新更新（日常巡检）',
          descZh: '只连接云端查看是否有另一台电脑上传的新版本，不会改动你本机任何文件',
          recommended: true,
          tone: 'safe',
          stepsPreviewZh: ['连接 GitHub 云端查询最新版本号', '刷新星桥同步绿灯']
        }
      ]
    }
  }

  const samplePool = coreItems.length > 0 ? coreItems : allExplained
  const topMeanings = [...new Set(samplePool.slice(0, 4).map((f) => f.meaningZh))]
  let detailExplanationZh =
    parsed.changes > 0
      ? `${categorySummaryZh}。主要涉及：${topMeanings.join('；')}${parsed.changes > 4 ? ` 等` : ''}。`
      : ''
  if (parsed.ahead > 0) {
    detailExplanationZh += ` 本机还有 ${parsed.ahead} 个已打包好的版本尚未上传到 GitHub 云端备份。`
  }
  if (parsed.behind > 0) {
    detailExplanationZh += ` 注意：云端 GitHub 上有 ${parsed.behind} 个更新（可能是你在另一台电脑上传的）还没拉回本机。`
  }

  if (parsed.changes > 0) {
    const llmDigest = await tryOllamaBriefZh(
      `请用一句通俗易懂的简体中文（不超过55字，不要英文术语）向非程序员解释这次修改了什么：仓库名《${repoName}》，涉及文件含义：${topMeanings.join('、')}。`
    )
    if (llmDigest) {
      detailExplanationZh = `${categorySummaryZh} —— ${llmDigest.replace(/\r?\n/g, ' ')}`
    }
  }

  const options: PlainActionOption[] = []

  if (parsed.behind > 0 && parsed.changes > 0) {
    options.push(
      {
        id: 'smart-stash-pull-commit-push',
        titleZh: '先安全拉回云端新版本合并，再把本机改动一并保存上传到 GitHub',
        descZh: '全自动防冲突流程：保护本机修改 → 拉取合并云端新版本 → 打包保存 → 上传云端备份',
        recommended: true,
        tone: 'primary',
        stepsPreviewZh: [
          '零泄露隐私安全体检',
          '保护本机修改并拉回云端新版本无损融合',
          '自动写入中文保存说明并打包存档',
          '上传同步至云端 GitHub 仓库'
        ]
      },
      {
        id: 'commit-only',
        titleZh: '仅先在本机打包保存历史快照，暂不连接云端',
        descZh: '先把当前改动稳稳存进本机历史版本库，稍后再处理云端合并',
        tone: 'safe',
        stepsPreviewZh: ['零泄露隐私体检', '自动拟写中文说明并保存本机历史存档点']
      }
    )
  } else if (parsed.changes > 0) {
    options.push({
      id: 'one-click-commit-push',
      titleZh:
        coreCount > 0 && configCount > 0
          ? `全部一键打包存档并上传 GitHub 云端（含 ${coreCount} 项正文 + ${configCount} 项外观皮肤配置）`
          : '一键打包保存本机全部改动，并同步备份到云端 GitHub',
      descZh:
        coreCount > 0 && configCount > 0
          ? `跨电脑打开该库时连同星桥深色主题/图谱配色一起同步；自动填写说明「${heuristic.message}」`
          : `星桥自动为你填写说明「${heuristic.message}」，一步完成本机存档 + 云端备份`,
      recommended: true,
      tone: 'primary',
      stepsPreviewZh: [
        isPublicHint ? '执行公开仓零隐私泄露扫描' : '执行私有仓大文件与安全体检',
        '自动填入中文修改摘要并保存本机版本',
        `将全部待上传版本推送至 GitHub 云端 ${branch} 分支`
      ]
    })

    if (coreCount > 0 && configCount > 0) {
      options.push({
        id: 'commit-core-only-push',
        titleZh: `仅打包上传「${coreCount} 项核心正文/代码」，跳过 ${configCount} 项软件外观配置`,
        descZh: '只把你的笔记/稿件/业务代码保存上传云端，.obsidian 等软件外观设置留在本机不提交',
        tone: 'safe',
        stepsPreviewZh: [
          `精准筛选 ${coreCount} 项核心正文/代码文件（排除 .obsidian 等软件配置）`,
          '生成本机历史存档点',
          `上传至 GitHub 云端 ${branch} 分支`
        ]
      })
    }

    options.push(
      {
        id: 'commit-only',
        titleZh: '仅保存在本机历史版本库，暂不上传云端',
        descZh: '适合还在半途创作/修改中、想先在本机留个安全后悔药存档点的情况',
        tone: 'safe',
        stepsPreviewZh: ['执行安全隐私体检', '在本机生成历史存档点（不联网上传）']
      },
      {
        id: 'skip-now',
        titleZh: '本轮暂不处理此仓库（保持现状跳过）',
        descZh: '保留当前未存修改不动，稍后再处理',
        tone: 'neutral',
        stepsPreviewZh: ['跳过此仓库，不做任何修改']
      }
    )
  } else if (parsed.behind > 0) {
    options.push(
      {
        id: 'pull-and-push',
        titleZh: `一键把云端最新的 ${parsed.behind} 个版本拉取回这台电脑${parsed.ahead > 0 ? '并同步本机待传记录' : ''}`,
        descZh: '让当前台式机立刻与你在其他电脑上的最新进度保持一致',
        recommended: true,
        tone: 'primary',
        stepsPreviewZh: [
          '从云端 GitHub 拉取并合并最新内容',
          ...(parsed.ahead > 0 ? ['将本机待上传版本同步至云端'] : ['刷新本机工作区状态'])
        ]
      },
      {
        id: 'skip-now',
        titleZh: '暂不拉取（保持本机现状跳过）',
        descZh: '稍后再拉取云端更新',
        tone: 'neutral',
        stepsPreviewZh: ['跳过本仓']
      }
    )
  } else if (parsed.ahead > 0) {
    options.push(
      {
        id: 'push-only',
        titleZh: `直接将本机已打包好的 ${parsed.ahead} 个版本上传备份到云端 GitHub`,
        descZh: '本机文件早已打包完毕，只需一步联网上传到 GitHub 云端即可清零',
        recommended: true,
        tone: 'primary',
        stepsPreviewZh: [`将本机 ${parsed.ahead} 个已打包版本上传至 GitHub 云端`, '点亮本机与云端 100% 同步绿灯']
      },
      {
        id: 'skip-now',
        titleZh: '暂不上传云端（跳过）',
        descZh: '保留在本机已存档状态，稍后再传',
        tone: 'neutral',
        stepsPreviewZh: ['跳过本仓']
      }
    )
  }

  const partsZh: string[] = []
  if (parsed.changes > 0) partsZh.push(`本机新改了 ${parsed.changes} 处文件待存档`)
  if (parsed.ahead > 0) partsZh.push(`有 ${parsed.ahead} 个已打包版本待传云端`)
  if (parsed.behind > 0) partsZh.push(`云端有 ${parsed.behind} 个新版本待拉回本机`)

  return {
    repoName,
    repoPath: resolved,
    branch,
    isPublicHint,
    changesCount: parsed.changes,
    aheadCount: parsed.ahead,
    behindCount: parsed.behind,
    coreCount,
    configCount,
    categorySummaryZh,
    headlineZh: `📦 《${repoName}》：${partsZh.join('，')}。`,
    detailExplanationZh: detailExplanationZh.trim(),
    riskLevel: parsed.behind > 0 ? 'behind-remote' : 'safe',
    riskLabelZh:
      parsed.behind > 0
        ? '🟡 云端有新版本，建议选第一项「先拉回合并再上传」'
        : isPublicHint
          ? '🟢 公开仓零隐私泄露体检通过 · 无冲突可安全同步'
          : '🟢 私有库安全无冲突 · 可一键备份云端',
    blockedFiles: [],
    changedFilesZh,
    suggestedCommitZh: heuristic.message,
    options
  }
}

/**
 * 一次性并行诊断全部已纳管仓库（供「1+2 全仓一屏总参谋 + 逐仓闯关向导」秒开展示）
 */
export async function diagnoseAllGitReposInPlainChinese(
  repos: Array<{ name: string; path: string }>
): Promise<PlainGitDiagnosis[]> {
  return Promise.all(repos.map((r) => diagnoseGitRepoInPlainChinese(r.path, r.name)))
}

/**
 * 执行用户点选确认的中文 Git 方案（全自动串联底层命令并返回全中文步骤回执）
 */
export async function executeGuidedGitOption(
  repoPath: string,
  optionId: string,
  customCommitZh?: string
): Promise<GuidedGitExecResult> {
  const resolved = path.resolve(repoPath || '')
  const repoEntry = { name: path.basename(resolved) || '当前仓库', path: resolved }
  const stepsLogZh: string[] = []

  if (optionId === 'skip-now') {
    return {
      ok: true,
      optionId,
      headlineZh: '⏸ 已按你的选择暂跳过本仓库（未做任何改动）',
      stepsLogZh: ['保持本仓库当前状态不变']
    }
  }

  if (!resolved || !fs.existsSync(resolved)) {
    return {
      ok: false,
      optionId,
      headlineZh: '❌ 仓库目录不存在，无法执行',
      stepsLogZh: ['未找到目标仓库文件夹']
    }
  }

  let autoCommitMsg = (customCommitZh || '').trim()
  if (!autoCommitMsg) {
    const stRaw = await execFileAsync(
      'git',
      ['-C', resolved, '-c', 'core.quotePath=false', 'status', '--porcelain=v2'],
      { timeout: 5000, windowsHide: true }
    ).catch(() => ({ stdout: '' }))
    const files = parsePorcelainV2Files(stRaw.stdout, 120)
    const coreOnly = files.filter((f) => !isSoftwareConfigPath(f))
    autoCommitMsg = synthesizeHeuristicCommitMessage(coreOnly.length > 0 ? coreOnly : files).message
  }

  if (optionId === 'fetch-only') {
    const r = await executeGitRepoAction(repoEntry, 'fetch')
    stepsLogZh.push(r.ok ? '✓ 已连接 GitHub 云端刷新最新分支状态' : `✗ 检查云端失败：${r.detail}`)
    return {
      ok: r.ok,
      optionId,
      headlineZh: r.ok ? '✅ 已完成云端动态检查，本机文件未做任何更动' : `⚠ 云端连接异常：${r.detail}`,
      stepsLogZh
    }
  }

  if (optionId === 'commit-core-only-push') {
    const stRaw = await execFileAsync(
      'git',
      ['-C', resolved, '-c', 'core.quotePath=false', 'status', '--porcelain=v2'],
      { timeout: 5000, windowsHide: true }
    ).catch(() => ({ stdout: '' }))
    const allFiles = parsePorcelainV2Files(stRaw.stdout, 200)
    const coreFiles = allFiles.filter((f) => !isSoftwareConfigPath(f))
    if (coreFiles.length === 0) {
      return {
        ok: false,
        optionId,
        headlineZh: '⚠ 当前没有核心正文/代码变动可单独保存（全部为软件外观配置）',
        stepsLogZh: ['如需连同外观配置一起同步，请选第一项「全部打包存档」']
      }
    }
    const leaked = detectSensitivePaths(coreFiles)
    if (leaked.length > 0) {
      return {
        ok: false,
        optionId,
        headlineZh: `🛑 已自动拦截私密文件：${leaked.join(', ')}`,
        stepsLogZh: ['检测到私密配置文件，已中止上传保护隐私']
      }
    }
    try {
      await execFileAsync('git', ['-C', resolved, 'reset'], { timeout: 6000, windowsHide: true }).catch(
        () => {}
      )
      for (let i = 0; i < coreFiles.length; i += 35) {
        const chunk = coreFiles.slice(i, i + 35)
        await execFileAsync('git', ['-C', resolved, 'add', '--', ...chunk], {
          timeout: 10_000,
          windowsHide: true
        })
      }
      await execFileAsync('git', ['-C', resolved, 'commit', '-m', autoCommitMsg], {
        timeout: 15_000,
        windowsHide: true
      })
      stepsLogZh.push(`✓ 已精准打包 ${coreFiles.length} 项核心正文/代码（已自动跳过软件外观配置）`)
    } catch (err) {
      const msg = err instanceof Error ? err.message.split('\n')[0] : '提交异常'
      stepsLogZh.push(`✗ 核心正文打包失败：${msg}`)
      return { ok: false, optionId, headlineZh: `⚠ 核心正文保存未通过：${msg}`, stepsLogZh }
    }

    const pushRes = await executeGitRepoAction(repoEntry, 'push')
    stepsLogZh.push(
      pushRes.ok ? '✓ 已将核心正文版本上传至 GitHub 云端' : `⚠ 本机已存好，但上传云端受阻：${pushRes.detail}`
    )
    return {
      ok: pushRes.ok,
      optionId,
      headlineZh: pushRes.ok
        ? `✅ 已精准打包 ${coreFiles.length} 项核心正文并上传云端（软件配置保留本机）！`
        : '🟡 核心正文已在本机安全存档，云端上传稍后重试即可',
      stepsLogZh
    }
  }

  if (optionId === 'commit-only') {
    const r = await executeGitRepoAction(repoEntry, 'commit', { message: autoCommitMsg })
    stepsLogZh.push(r.ok ? `✓ 本机历史快照保存成功（${r.detail}）` : `✗ 本机保存失败：${r.detail}`)
    return {
      ok: r.ok,
      optionId,
      headlineZh: r.ok ? '✅ 已稳妥保存在本机版本库（尚未上传云端）' : `⚠ 本机保存未成功：${r.detail}`,
      stepsLogZh
    }
  }

  if (optionId === 'push-only') {
    const r = await executeGitRepoAction(repoEntry, 'push')
    stepsLogZh.push(r.ok ? '✓ 已将本机全部已打包版本上传至 GitHub 云端' : `✗ 上传云端失败：${r.detail}`)
    return {
      ok: r.ok,
      optionId,
      headlineZh: r.ok ? '✅ 上传完成！本机与 GitHub 云端现已 100% 同步' : `⚠ 上传受阻：${r.detail}`,
      stepsLogZh
    }
  }

  if (optionId === 'pull-and-push') {
    const pullRes = await executeGitRepoAction(repoEntry, 'pull')
    stepsLogZh.push(pullRes.ok ? '✓ 已从云端拉取并合并最新版本到本机' : `✗ 拉取云端失败：${pullRes.detail}`)
    if (!pullRes.ok) {
      return {
        ok: false,
        optionId,
        headlineZh: `⚠ 拉取合并需要人工协助：${pullRes.detail}`,
        stepsLogZh
      }
    }
    const checkStatus = await execFileAsync(
      'git',
      ['-C', resolved, 'status', '--porcelain=v2', '--branch'],
      { timeout: 5000, windowsHide: true }
    ).catch(() => ({ stdout: '' }))
    const afterPull = parsePorcelainV2(checkStatus.stdout)
    if (afterPull.ahead > 0) {
      const pushRes = await executeGitRepoAction(repoEntry, 'push')
      stepsLogZh.push(pushRes.ok ? '✓ 已同步上传本机待传版本至云端' : `✗ 上传失败：${pushRes.detail}`)
      return {
        ok: pushRes.ok,
        optionId,
        headlineZh: pushRes.ok
          ? '✅ 云端拉取与双向同步已全部完成！'
          : `⚠ 已拉取云端，但上传未完成：${pushRes.detail}`,
        stepsLogZh
      }
    }
    return {
      ok: true,
      optionId,
      headlineZh: '✅ 已将云端最新内容完整拉取到这台电脑！',
      stepsLogZh
    }
  }

  if (optionId === 'smart-stash-pull-commit-push') {
    const stBefore = await execFileAsync(
      'git',
      ['-C', resolved, '-c', 'core.quotePath=false', 'status', '--porcelain=v2'],
      { timeout: 5000, windowsHide: true }
    ).catch(() => ({ stdout: '' }))
    const leaked = detectSensitivePaths(parsePorcelainV2Files(stBefore.stdout, 150))
    if (leaked.length > 0) {
      return {
        ok: false,
        optionId,
        headlineZh: `🛑 已自动拦截私密文件：${leaked.join(', ')}`,
        stepsLogZh: ['检测到私密配置文件，已中止上传保护隐私']
      }
    }
    stepsLogZh.push('✓ 零隐私泄露安全扫描通过')

    const cRes = await executeGitRepoAction(repoEntry, 'commit', { message: autoCommitMsg })
    if (!cRes.ok) {
      stepsLogZh.push(`✗ 本机打包保存失败：${cRes.detail}`)
      return { ok: false, optionId, headlineZh: `⚠ 本机保存失败：${cRes.detail}`, stepsLogZh }
    }
    stepsLogZh.push('✓ 已将本机新修改安全打包为本地版本')

    try {
      await execFileAsync('git', ['-C', resolved, 'pull', '--rebase'], {
        timeout: 25_000,
        windowsHide: true
      })
      stepsLogZh.push('✓ 已无损拉取并融合云端最新更新')
    } catch (err) {
      const msg = err instanceof Error ? err.message.split('\n')[0] : '冲突'
      stepsLogZh.push(`✗ 与云端新版本自动合并时遇到同处修改冲突：${msg}`)
      return {
        ok: false,
        optionId,
        headlineZh: '⚠ 本机改动已安全保存，但与云端同一行存在冲突，可点「交总控 Agent 协助」自动排解',
        stepsLogZh
      }
    }

    const uRes = await executeGitRepoAction(repoEntry, 'push')
    stepsLogZh.push(uRes.ok ? '✓ 已全部上传备份至 GitHub 云端' : `✗ 上传云端失败：${uRes.detail}`)
    return {
      ok: uRes.ok,
      optionId,
      headlineZh: uRes.ok
        ? '✅ 全自动合并、保存与云端 GitHub 上传一步圆满完成！'
        : `⚠ 本机已合并保存，云端上传稍后重试即可：${uRes.detail}`,
      stepsLogZh
    }
  }

  // 默认首选：one-click-commit-push
  const commitRes = await executeGitRepoAction(repoEntry, 'commit', { message: autoCommitMsg })
  if (!commitRes.ok) {
    stepsLogZh.push(`✗ 本机保存未通过：${commitRes.detail}`)
    return {
      ok: false,
      optionId,
      headlineZh: `⚠ 保存未通过：${commitRes.detail}`,
      stepsLogZh
    }
  }
  stepsLogZh.push(`✓ 零隐私泄露核验通过，已在本机打包生成新版本（${autoCommitMsg}）`)

  const pushRes = await executeGitRepoAction(repoEntry, 'push')
  stepsLogZh.push(
    pushRes.ok
      ? '✓ 已成功上传至 GitHub 云端仓库'
      : `⚠ 本机已妥善保存，但连接 GitHub 云端超时/受阻：${pushRes.detail}`
  )
  return {
    ok: pushRes.ok,
    optionId,
    headlineZh: pushRes.ok
      ? '✅ 一键打包保存并上传 GitHub 云端全部完成！'
      : '🟡 本机修改已安全存档！云端网络暂未连通（稍后点一键上传即可）',
    stepsLogZh
  }
}

/**
 * 全仓一屏总参谋批量顺序执行引擎（按用户确认的每仓方案逐一自动执行并汇总全中文总回执）
 */
export async function executeBatchGuidedGitOptions(
  reposWhitelist: Array<{ name: string; path: string }>,
  plan: BatchGitPlanItem[]
): Promise<BatchGuidedGitResult> {
  const results: BatchGuidedGitResult['results'] = []
  let succeededCount = 0
  let totalExecuted = 0

  for (const item of plan) {
    if (!item.optionId || item.optionId === 'skip-now') continue
    const norm = path.resolve(item.repoPath || '').toLowerCase()
    const matched = reposWhitelist.find((r) => path.resolve(r.path).toLowerCase() === norm)
    if (!matched) continue

    totalExecuted += 1
    const execRes = await executeGuidedGitOption(matched.path, item.optionId, item.customCommitZh)
    if (execRes.ok) succeededCount += 1
    results.push({
      repoName: matched.name,
      repoPath: matched.path,
      ok: execRes.ok,
      headlineZh: execRes.headlineZh,
      stepsLogZh: execRes.stepsLogZh
    })
  }

  const allOk = totalExecuted > 0 && succeededCount === totalExecuted
  const headlineZh =
    totalExecuted === 0
      ? '⏸ 未勾选需要执行的仓库操作'
      : allOk
        ? `🎉 全部 ${succeededCount}/${totalExecuted} 个待处理仓库已按你确认的方案 100% 同步完成！`
        : `🟡 已完成 ${succeededCount}/${totalExecuted} 个仓库执行（其余仓库请看下方明细提示）`

  return {
    ok: allOk || totalExecuted === 0,
    totalExecuted,
    succeededCount,
    headlineZh,
    results
  }
}

function detectBestObsidianSubfolder(vaultPath: string, preferStructured: boolean): string {
  const candidates = preferStructured
    ? ['02_知识', '02-Knowledge', '05_LLM_Wiki', '01_收集箱', '00-Inbox', 'StarBridge-Inbox']
    : ['01_收集箱', '00-Inbox', 'StarBridge-Inbox']
  for (const folder of candidates) {
    if (fs.existsSync(path.join(vaultPath, folder))) return folder
  }
  return '00-Inbox'
}

function findDuplicateNoteInVaults(
  vaults: ObsidianVaultInfo[],
  itemTitle: string,
  itemUrl: string
): { found: boolean; vaultName?: string; vaultPath?: string; notePath?: string } {
  const safeTitle = sanitizeObsidianNoteTitle(itemTitle).toLowerCase()
  const cleanUrl = (itemUrl || '').trim().toLowerCase()

  for (const v of vaults) {
    if (!v.path || !fs.existsSync(v.path)) continue
    const checkDirs = ['02_知识', '01_收集箱', '00-Inbox', 'StarBridge-Inbox', '05_LLM_Wiki']
    for (const sub of checkDirs) {
      const dir = path.join(v.path, sub)
      if (!fs.existsSync(dir)) continue
      let files: string[] = []
      try {
        files = fs
          .readdirSync(dir)
          .filter((f) => f.toLowerCase().endsWith('.md'))
          .slice(0, 120)
      } catch {
        continue
      }
      for (const f of files) {
        const full = path.join(dir, f)
        if (safeTitle.length >= 6 && f.toLowerCase().includes(safeTitle.slice(0, 22))) {
          return { found: true, vaultName: v.name, vaultPath: v.path, notePath: full }
        }
        if (cleanUrl && cleanUrl.startsWith('http')) {
          try {
            const head = fs.readFileSync(full, 'utf-8').slice(0, 600).toLowerCase()
            if (head.includes(cleanUrl)) {
              return { found: true, vaultName: v.name, vaultPath: v.path, notePath: full }
            }
          } catch {
            // ignore
          }
        }
      }
    }
  }
  return { found: false }
}

function findGitRepoForVaultPath(
  vaultPath: string,
  gitRepos?: Array<{ name: string; path: string }>
): { name: string; path: string } | undefined {
  if (!vaultPath || !gitRepos || gitRepos.length === 0) return undefined
  const normVault = path.resolve(vaultPath).toLowerCase()
  return gitRepos.find((r) => {
    const normRepo = path.resolve(r.path).toLowerCase()
    return normVault === normRepo || normVault.startsWith(normRepo + path.sep)
  })
}

function summarizeContentInPlainChinese(item: {
  title: string
  url: string
  summary?: string
  categoryHint?: string
}): string {
  const raw = (item.summary || '').replace(/\s+/g, ' ').trim()
  const charCount = raw.length
  const sourceBadge = item.categoryHint ? `【${item.categoryHint}】` : '【待归档内容】'
  if (!raw) {
    return `${sourceBadge}《${item.title}》，将按结构化中文卡片格式（含来源链接与标签）存入知识库。`
  }
  const hasZh = /[\u4e00-\u9fa5]{6,}/.test(raw)
  const preview = raw.slice(0, 110)
  return hasZh
    ? `${sourceBadge} 共约 ${charCount} 字，核心内容提要：${preview}${raw.length > 110 ? '…' : ''}`
    : `${sourceBadge} 包含外文技术/文献摘要（约 ${charCount} 字符），星桥已自动提取主题《${item.title.slice(0, 40)}》并生成中文导读头与双链标签。`
}

/**
 * 全入口统一「判断入库」中文参谋：内容人话提要 + 跨 8 库防重查重 + 智能匹配最佳库与中文目录 + 检测是否支持顺手同步 GitHub 云端
 */
export function diagnoseObsidianIngestInPlainChinese(
  item: { title: string; url: string; summary?: string; categoryHint?: string },
  vaults: ObsidianVaultInfo[],
  preferredVaultPath?: string,
  gitRepos?: Array<{ name: string; path: string }>
): PlainIngestDiagnosis {
  const contentSummaryZh = summarizeContentInPlainChinese(item)

  if (vaults.length === 0) {
    return {
      itemTitle: item.title,
      itemUrl: item.url,
      contentSummaryZh,
      duplicateFound: false,
      recommendedVaultPath: '',
      recommendedVaultName: '未检测到 Obsidian 库',
      recommendedFolder: '00-Inbox',
      suggestedTags: ['starbridge'],
      reasonZh: '当前未在本机识别到 Obsidian 知识库，请先打开一次 Obsidian。',
      canAutoGitSync: false,
      options: []
    }
  }

  const hay = `${item.title} ${item.summary ?? ''} ${item.categoryHint ?? ''}`.toLowerCase()
  let bestVault =
    vaults.find((v) => v.name.includes('第二大脑')) ??
    vaults.find(
      (v) => preferredVaultPath && v.path.toLowerCase() === preferredVaultPath.toLowerCase()
    ) ??
    vaults[0]

  let reasonZh = `该内容属于跨学科认知/前沿技术资产，推荐归入你的核心主库「${bestVault.name}」统一沉淀双链。`
  if (/小说|叙事|世界观|人物|剧情|文学|story|novel|narrative|canon/.test(hay)) {
    const writingVault = vaults.find((v) => /写|小说|故事|saga|创作/i.test(v.name))
    if (writingVault) {
      bestVault = writingVault
      reasonZh = `识别到叙事/人物世界观设定内容，星桥自动为你匹配至创作专库「${bestVault.name}」。`
    }
  } else if (/纺织|面料|材料|服装|论文|aerogel|textile|fiber/.test(hay)) {
    const paperVault = vaults.find((v) => /文献|纺织|论文|科研/i.test(v.name))
    if (paperVault) {
      bestVault = paperVault
      reasonZh = `识别到材料/科研文献特征，自动为你匹配至专业文献库「${bestVault.name}」。`
    }
  } else if (/马斯克|musk|starship|星舰|火星|spacex|tesla/.test(hay)) {
    const muskVault = vaults.find((v) => /马斯克|musk/i.test(v.name))
    if (muskVault) {
      bestVault = muskVault
      reasonZh = `识别到马斯克 / 星舰 / 第一性原理相关专题，自动为你匹配至专库「${bestVault.name}」。`
    }
  } else if (/短视频|课代表|爆款|样稿|行家词/.test(hay)) {
    const ipVault = vaults.find((v) => /IP|短视频|课代表/i.test(v.name))
    if (ipVault) {
      bestVault = ipVault
      reasonZh = `识别到短视频内容生产资产，自动为你匹配至对应专库「${ipVault.name}」。`
    }
  }

  const dup = findDuplicateNoteInVaults(vaults, item.title, item.url)
  const effectiveVaultPath = dup.found && dup.vaultPath ? dup.vaultPath : bestVault.path
  const matchedGit = findGitRepoForVaultPath(effectiveVaultPath, gitRepos)

  const structuredFolder = detectBestObsidianSubfolder(bestVault.path, true)
  const inboxFolder = detectBestObsidianSubfolder(bestVault.path, false)

  const tags: string[] = ['星桥精选']
  if (/agent|智能体|mcp/.test(hay)) tags.push('AI智能体')
  if (/github|开源|repo/.test(hay)) tags.push('GitHub宝库')
  if (/认知|思维|原理|破界/.test(hay)) tags.push('认知破界')
  if (/奇闻|历史|深海|宇宙|量子/.test(hay)) tags.push('新奇特洞察')
  if (/转写|语音|同声|whisper/.test(hay)) tags.push('语音纪要')
  if (/docling|pdf|docx|文档/.test(hay)) tags.push('文档提纯')

  const options: PlainActionOption[] = dup.found
    ? [
        {
          id: 'append-existing',
          titleZh: `追加更新到「${dup.vaultName}」中已有的同主题笔记末尾（避免重复建档）`,
          descZh: `星桥检测到你之前已收藏过《${path.basename(dup.notePath || '')}》，追加时间戳补充最干净`,
          recommended: true,
          tone: 'primary',
          stepsPreviewZh: ['定位已有同源旧笔记', '在文末无损追加本次新洞察与时间标签']
        },
        {
          id: 'save-recommended-structured',
          titleZh: `仍在「${bestVault.name} / ${structuredFolder}」新建独立中文导读卡`,
          descZh: '保留旧笔记不动，单独生成一篇带完整中文摘要与来源链接的新卡片',
          tone: 'safe',
          stepsPreviewZh: [`写入 ${bestVault.name}/${structuredFolder}`, '生成双链标签与可核实外链']
        }
      ]
    : [
        {
          id: 'save-recommended-structured',
          titleZh: `直接归档至「${bestVault.name} / ${structuredFolder}」正式知识区`,
          descZh: `自动附上中文核心摘要、标签 (${tags.map((t) => `#${t}`).join(' ')}) 与可核实原始链接`,
          recommended: true,
          tone: 'primary',
          stepsPreviewZh: [
            `自动分类写入 ${bestVault.name}/${structuredFolder}`,
            '注入中文导读结构、双链标签与真实参考来源链接'
          ]
        },
        {
          id: 'save-quick-inbox',
          titleZh: `先放入「${bestVault.name} / ${inboxFolder}」收集箱待周末整理`,
          descZh: '不进入正式知识目录，先作为待读素材暂存收集箱',
          tone: 'safe',
          stepsPreviewZh: [`快速写入 ${bestVault.name}/${inboxFolder} 收集箱`]
        }
      ]

  return {
    itemTitle: item.title,
    itemUrl: item.url,
    contentSummaryZh,
    duplicateFound: dup.found,
    duplicateNotePath: dup.notePath,
    duplicateVaultName: dup.vaultName,
    recommendedVaultPath: bestVault.path,
    recommendedVaultName: bestVault.name,
    recommendedFolder: structuredFolder,
    suggestedTags: tags,
    reasonZh: dup.found
      ? `💡 跨库查重发现：你在「${dup.vaultName}」已有同源笔记！${reasonZh}`
      : `💡 跨 ${vaults.length} 库查重通过（无重复收藏）。${reasonZh}`,
    canAutoGitSync: Boolean(matchedGit),
    matchedGitRepoName: matchedGit?.name,
    matchedGitRepoPath: matchedGit?.path,
    options
  }
}

export function executeGuidedObsidianIngest(
  req: {
    optionId: string
    vaultPath?: string
    title: string
    url: string
    source: string
    markdownBody: string
    tags?: string[]
    duplicateNotePath?: string
  },
  vaults: ObsidianVaultInfo[]
): GuidedIngestExecResult {
  const now = new Date()
  const nowStr = now.toLocaleString('zh-CN', { hour12: false })

  if (
    req.optionId === 'append-existing' &&
    req.duplicateNotePath &&
    fs.existsSync(req.duplicateNotePath)
  ) {
    const matched = vaults.find((v) =>
      path
        .resolve(req.duplicateNotePath!)
        .toLowerCase()
        .startsWith(path.resolve(v.path).toLowerCase())
    )
    const appendBlock = `\n\n---\n### 🔄 星桥二次补充记录（${nowStr}）\n- **来源**：[${req.url}](${req.url})\n\n${req.markdownBody.trim()}\n`
    fs.appendFileSync(req.duplicateNotePath, appendBlock, 'utf-8')
    const vaultName =
      matched?.name || path.basename(path.dirname(path.dirname(req.duplicateNotePath)))
    const relPath = matched
      ? path.relative(matched.path, req.duplicateNotePath)
      : path.basename(req.duplicateNotePath)
    return {
      ok: true,
      headlineZh: `✅ 已无损追加至「${vaultName}」原有笔记末尾（零重复文件）`,
      detailZh: `文件位置：${relPath}`,
      vaultName,
      notePath: req.duplicateNotePath,
      obsidianUri: buildObsidianFileUri(vaultName, relPath)
    }
  }

  const targetVault =
    vaults.find(
      (v) =>
        req.vaultPath && path.resolve(v.path).toLowerCase() === path.resolve(req.vaultPath).toLowerCase()
    ) ??
    vaults.find((v) => v.name.includes('第二大脑')) ??
    vaults[0]

  if (!targetVault || !fs.existsSync(targetVault.path)) {
    return {
      ok: false,
      headlineZh: '❌ 目标 Obsidian 知识库路径不存在',
      detailZh: '请检查知识库磁盘是否挂载'
    }
  }

  const folder =
    req.optionId === 'save-quick-inbox'
      ? detectBestObsidianSubfolder(targetVault.path, false)
      : detectBestObsidianSubfolder(targetVault.path, true)

  const targetDir = path.join(targetVault.path, folder)
  fs.mkdirSync(targetDir, { recursive: true })

  const dateTag = now.toISOString().slice(0, 10)
  const safeTitle = sanitizeObsidianNoteTitle(req.title)
  const fullPath = path.join(targetDir, `${dateTag}_${safeTitle}.md`)
  const relPath = path.relative(targetVault.path, fullPath)
  const tags = req.tags && req.tags.length > 0 ? req.tags : ['星桥精选']

  const doc = [
    '---',
    `title: "${req.title.replace(/"/g, '\\"')}"`,
    `source: "${req.source.replace(/"/g, '\\"')}"`,
    `url: "${req.url}"`,
    `saved_at: "${now.toISOString()}"`,
    'tags:',
    ...tags.map((t) => `  - ${t}`),
    '---',
    '',
    `# ${req.title}`,
    '',
    `> **来源出处**：[${req.url}](${req.url}) ｜ **星桥归档时间**：${nowStr}`,
    '',
    req.markdownBody.trim(),
    ''
  ].join('\n')

  fs.writeFileSync(fullPath, doc, 'utf-8')
  const obsidianUri = buildObsidianFileUri(targetVault.name, relPath)
  return {
    ok: true,
    headlineZh: `✅ 已归档入「${targetVault.name} / ${folder}」`,
    detailZh: `生成笔记：${relPath}`,
    vaultName: targetVault.name,
    notePath: fullPath,
    obsidianUri
  }
}

/**
 * 入库写盘 + 可选顺手将该笔记自动打包上传至所属 GitHub 仓库（彻底消灭“入完库又积压一堆未保存 Git 变更”的烦恼）
 */
export async function executeGuidedObsidianIngestWithOptionalGit(
  req: {
    optionId: string
    vaultPath?: string
    title: string
    url: string
    source: string
    markdownBody: string
    tags?: string[]
    duplicateNotePath?: string
    autoGitSync?: boolean
  },
  vaults: ObsidianVaultInfo[],
  gitRepos?: Array<{ name: string; path: string }>
): Promise<GuidedIngestExecResult> {
  const baseRes = executeGuidedObsidianIngest(req, vaults)
  if (!baseRes.ok || !req.autoGitSync || !baseRes.notePath) {
    return baseRes
  }

  const matchedRepo = findGitRepoForVaultPath(baseRes.notePath, gitRepos)
  if (!matchedRepo) {
    return {
      ...baseRes,
      gitSynced: false,
      gitSyncHeadlineZh: '（该知识库未关联 GitHub 仓库，已完成本机落盘）'
    }
  }

  const relToRepo = path.relative(matchedRepo.path, baseRes.notePath).replace(/\\/g, '/')
  if (detectSensitivePaths([relToRepo]).length > 0) {
    return {
      ...baseRes,
      gitSynced: false,
      gitSyncHeadlineZh: '⚠ 检测到私密路径规则，已存本机但未上传云端'
    }
  }

  try {
    await execFileAsync('git', ['-C', matchedRepo.path, 'add', '--', relToRepo], {
      timeout: 8000,
      windowsHide: true
    })
    const commitMsg = `docs(ingest): 归档《${req.title.replace(/\s+/g, ' ').slice(0, 38)}》`
    await execFileAsync('git', ['-C', matchedRepo.path, 'commit', '-m', commitMsg], {
      timeout: 12_000,
      windowsHide: true
    })
    const pushRes = await executeGitRepoAction(matchedRepo, 'push')
    return {
      ...baseRes,
      gitSynced: pushRes.ok,
      gitSyncHeadlineZh: pushRes.ok
        ? `☁️ 并已顺手打包同步至 GitHub 云端《${matchedRepo.name}》（零积压！）`
        : `💾 已在本机《${matchedRepo.name}》打包存档（云端网络稍后上传即可）`
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message.split('\n')[0] : '无新变更'
    return {
      ...baseRes,
      gitSynced: false,
      gitSyncHeadlineZh: `（本机笔记已存妥，Git 同步提示：${msg.slice(0, 48)}）`
    }
  }
}
