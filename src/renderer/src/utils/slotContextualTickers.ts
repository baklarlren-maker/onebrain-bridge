import {
  BOARD_STATUS_LABELS,
  type BoardEntry,
  type DockInfo,
  type IntelBundle,
  type NativeSlotId,
  type ObsidianVaultInfo,
  type ProjectCardData,
  type RadarSettings,
  type RepoStatus,
  type SlotId
} from '../../../shared/types'

export type SlotTickerTone = 'ok' | 'info' | 'warn' | 'danger'

export interface SlotContextualPill {
  id: string
  text: string
  tone: SlotTickerTone
  kind: 'git' | 'task' | 'note' | 'url' | 'focus'
  repoPath?: string
  taskId?: string
  vaultName?: string
  noteRelPath?: string
  url?: string
}

export interface SlotTickerContext {
  repos: RepoStatus[]
  projects: ProjectCardData[]
  board: BoardEntry[]
  intel: IntelBundle
  obsidianVaults: ObsidianVaultInfo[]
  dockMap: Partial<Record<NativeSlotId, DockInfo>>
  slotRepoBindings: Partial<Record<NativeSlotId, string[]>>
  radarSettings: RadarSettings
  webUrls: { feishuWiki: string; githubHome: string; xList: string; minutesUrl?: string }
  bridgePort?: number
}

function repoShortAlert(r: RepoStatus): { text: string; tone: SlotTickerTone } {
  const parts: string[] = []
  if (r.behind > 0) parts.push(`${r.behind}版待拉回`)
  if (r.changes > 0) parts.push(`${r.changes}处待存档`)
  if (r.ahead > 0) parts.push(`${r.ahead}版待传云端`)
  if (parts.length === 0) return { text: `${r.name} ✓已同步`, tone: 'ok' }
  return {
    text: `${r.name}：${parts.join(' · ')}`,
    tone: r.behind > 0 ? 'danger' : r.changes > 0 ? 'warn' : 'info'
  }
}

function resolveBoundRepos(
  slot: NativeSlotId,
  repos: RepoStatus[],
  bindings: Partial<Record<NativeSlotId, string[]>>
): RepoStatus[] {
  const paths = (bindings[slot] ?? []).map((p) => p.toLowerCase())
  if (paths.length === 0) return []
  const set = new Set(paths)
  return repos.filter((r) => set.has(r.path.toLowerCase()))
}

/**
 * 为全部格位生成 100% 职责强关联、互不重复的专属上下文滚动提醒队列（彻底告别全屏滚动同一句内容）。
 */
export function buildSlotContextualTicker(
  slotId: SlotId,
  ctx: SlotTickerContext
): SlotContextualPill[] {
  const {
    repos,
    projects,
    board,
    intel,
    obsidianVaults,
    slotRepoBindings,
    radarSettings,
    webUrls,
    bridgePort
  } = ctx

  const openTasks = board.filter((b) => b.status !== 'done')

  switch (slotId) {
    case 'command': {
      const pills: SlotContextualPill[] = []
      const cmdTasks = openTasks.filter((b) => {
        const t = `${b.to} ${b.ensembleId ?? ''}`.toLowerCase()
        return t.includes('总控') || t.includes('command') || b.riskLevel === 'L3'
      })
      for (const b of cmdTasks.slice(0, 3)) {
        pills.push({
          id: `cmd-task:${b.id}`,
          text: `🎯 [${BOARD_STATUS_LABELS[b.status]}] ${b.title ?? b.text.slice(0, 26)}`,
          tone: b.riskLevel === 'L3' ? 'danger' : 'warn',
          kind: 'task',
          taskId: b.id
        })
      }
      const mainRepo = repos[0]
      if (mainRepo) {
        const al = repoShortAlert(mainRepo)
        pills.push({
          id: `cmd-repo:${mainRepo.path}`,
          text: `⚓ 主工作区 ${al.text} (${mainRepo.branch ?? 'main'})`,
          tone: al.tone,
          kind: 'git',
          repoPath: mainRepo.path
        })
      }
      pills.push({
        id: 'cmd-bridge',
        text: `⚡ 自治环回 Bridge ${bridgePort ? `127.0.0.1:${bridgePort} 在线` : '待命'} · 待办 ${openTasks.length} 项`,
        tone: openTasks.length > 0 ? 'info' : 'ok',
        kind: 'focus'
      })
      return pills
    }

    case 'doubao': {
      const pills: SlotContextualPill[] = []
      const dbTasks = board.filter((b) => `${b.to} ${b.from}`.toLowerCase().includes('豆包'))
      for (const b of dbTasks.slice(0, 3)) {
        pills.push({
          id: `db-task:${b.id}`,
          text: `💬 豆包工单[${BOARD_STATUS_LABELS[b.status]}]：${b.title ?? b.text.slice(0, 24)}`,
          tone: b.status === 'done' ? 'ok' : 'info',
          kind: 'task',
          taskId: b.id
        })
      }
      for (const r of resolveBoundRepos('doubao', repos, slotRepoBindings)) {
        const al = repoShortAlert(r)
        pills.push({
          id: `db-bind:${r.path}`,
          text: `📌 绑定仓 ${al.text}`,
          tone: al.tone,
          kind: 'git',
          repoPath: r.path
        })
      }
      pills.push(
        {
          id: 'db-role-1',
          text: '🧠 豆包职责：中文长文深度拆解 · 方案润色 · STE 双发赛马左翼引擎',
          tone: 'info',
          kind: 'focus'
        },
        {
          id: 'db-role-2',
          text: `📌 已绑专属仓 ${(slotRepoBindings.doubao ?? []).length} 个 · 600ms 防吞词投递就绪`,
          tone: 'ok',
          kind: 'focus'
        }
      )
      return pills
    }

    case 'gemini': {
      const pills: SlotContextualPill[] = []
      const gmTasks = board.filter((b) => {
        const s = `${b.to} ${b.from} ${b.kind}`.toLowerCase()
        return s.includes('gemini') || s.includes('m8') || b.kind === 'review'
      })
      for (const b of gmTasks.slice(0, 3)) {
        pills.push({
          id: `gm-task:${b.id}`,
          text: `💎 M8/Gemini[${BOARD_STATUS_LABELS[b.status]}]：${b.title ?? b.text.slice(0, 24)}`,
          tone: b.status === 'done' ? 'ok' : 'warn',
          kind: 'task',
          taskId: b.id
        })
      }
      for (const r of resolveBoundRepos('gemini', repos, slotRepoBindings)) {
        const al = repoShortAlert(r)
        pills.push({
          id: `gm-bind:${r.path}`,
          text: `📌 绑定仓 ${al.text}`,
          tone: al.tone,
          kind: 'git',
          repoPath: r.path
        })
      }
      pills.push(
        {
          id: 'gm-role-1',
          text: '🔬 Gemini 职责：M8 独立苛刻挑刺审稿（P0/P1 质检）· 跨模态架构复核',
          tone: 'info',
          kind: 'focus'
        },
        {
          id: 'gm-role-2',
          text: '⚡ 支持从任务板任意工单点「M8」一键投递独立挑刺',
          tone: 'ok',
          kind: 'focus'
        }
      )
      return pills
    }

    case 'feishuWiki': {
      const pills: SlotContextualPill[] = []
      const valid = Boolean(webUrls.feishuWiki && !webUrls.feishuWiki.includes('<your-tenant>'))
      let host = '未配置域名'
      if (valid) {
        try {
          host = new URL(webUrls.feishuWiki).host
        } catch {
          host = '知识库已连接'
        }
      }
      pills.push({
        id: 'wiki-host',
        text: valid ? `📘 飞书知识库会话在线 (${host}) · 智能深色护眼融色已启用` : '📘 飞书知识库待在「⚙ 配置」填入真实空间链接',
        tone: valid ? 'ok' : 'warn',
        kind: valid ? 'url' : 'focus',
        url: valid ? webUrls.feishuWiki : undefined
      })
      const wikiTasks = board.filter((b) => `${b.to} ${b.from} ${b.text}`.includes('知识库'))
      for (const b of wikiTasks.slice(0, 2)) {
        pills.push({
          id: `wiki-task:${b.id}`,
          text: `📑 知识沉淀：${b.title ?? b.text.slice(0, 26)}`,
          tone: 'info',
          kind: 'task',
          taskId: b.id
        })
      }
      pills.push({
        id: 'wiki-zoom',
        text: '🔎 支持窄栏自适应桌面缩放与持久免扫码登录态',
        tone: 'info',
        kind: 'focus'
      })
      return pills
    }

    case 'githubHome': {
      const pills: SlotContextualPill[] = []
      repos.forEach((r, idx) => {
        const proj = projects.find((p) => p.repoPath.toLowerCase() === r.path.toLowerCase())
        const commit = r.lastCommit ?? proj?.commits[0]
        pills.push({
          id: `ghhome:${r.path}`,
          text: commit
            ? `🐙 #${idx + 1} ${r.name} [${r.branch ?? 'main'}] ${commit.hash} ${commit.subject.slice(0, 24)}`
            : `🐙 #${idx + 1} ${r.name} [${r.branch ?? 'main'}] ✎${r.changes} ↑${r.ahead}`,
          tone: r.ahead > 0 ? 'info' : r.changes > 0 ? 'warn' : 'ok',
          kind: 'git',
          repoPath: r.path
        })
      })
      if (pills.length === 0) {
        pills.push({ id: 'ghhome-empty', text: '🐙 点击右上角「+ 接入新仓」纳管本地 Git 仓库', tone: 'info', kind: 'focus' })
      }
      return pills
    }

    case 'feishuMinutes': {
      const pills: SlotContextualPill[] = []
      const minTasks = board.filter(
        (b) => b.kind === 'minutes' || `${b.from} ${b.to}`.includes('妙记') || `${b.from} ${b.to}`.includes('总控')
      )
      for (const b of minTasks.slice(0, 3)) {
        pills.push({
          id: `min-task:${b.id}`,
          text: `🔗 总控联动[${BOARD_STATUS_LABELS[b.status]}]：${b.title ?? b.text.slice(0, 24)}`,
          tone: b.status === 'done' ? 'ok' : 'warn',
          kind: 'task',
          taskId: b.id
        })
      }
      pills.push(
        {
          id: 'min-tip-1',
          text: '🌊 全工作流实时流动镜：同屏查看总控输入输出 + Obsidian最新落盘章节 + 飞书衔接 + GitHub中文同步',
          tone: 'ok',
          kind: 'focus'
        },
        {
          id: 'min-tip-2',
          text: '🌐 看视频/读外文时一键切「中英同声实时翻译与动态要点总结」（5070Ti Whisper CUDA 驱动）',
          tone: 'info',
          kind: 'focus'
        }
      )
      return pills
    }

    case 'obsidian': {
      const pills: SlotContextualPill[] = []
      for (const v of obsidianVaults) {
        const latest = v.recentNotes?.[0]
        if (latest) {
          pills.push({
            id: `obs:${v.name}:${latest.relPath}`,
            text: `📚 ${v.name} · 📄 ${latest.name}`,
            tone: 'info',
            kind: 'note',
            vaultName: v.name,
            noteRelPath: latest.relPath
          })
        } else {
          pills.push({
            id: `obs-v:${v.name}`,
            text: `📚 ${v.name} 知识库在线`,
            tone: 'ok',
            kind: 'focus'
          })
        }
      }
      if (pills.length === 0) {
        pills.push({
          id: 'obs-fallback',
          text: '📚 Obsidian 双链知识中枢 · 情报卡片点「📥 入库」可直存 00-Inbox',
          tone: 'info',
          kind: 'focus'
        })
      }
      return pills.slice(0, 10)
    }

    case 'githubDesktop': {
      const pills: SlotContextualPill[] = []
      const dirtyRepos = repos.filter((r) => r.changes > 0 || r.ahead > 0 || r.behind > 0)
      for (const r of dirtyRepos) {
        const files =
          r.changedFiles && r.changedFiles.length > 0
            ? r.changedFiles
                .slice(0, 2)
                .map((f) => f.split(/[\\/]/).pop())
                .join(', ')
            : `待提交 ${r.changes} 项`
        pills.push({
          id: `ghd-file:${r.path}`,
          text: `✎ ${r.name}：${files}${r.ahead > 0 ? ` (↑${r.ahead}待推)` : ''}`,
          tone: r.behind > 0 ? 'danger' : 'warn',
          kind: 'git',
          repoPath: r.path
        })
      }
      if (pills.length === 0) {
        pills.push({
          id: 'ghd-clean',
          text: `✓ 全部 ${repos.length} 个本地工作区干净无未提交文件 · 点击随时审查历史 Diff`,
          tone: 'ok',
          kind: 'focus'
        })
      }
      return pills
    }

    case 'xList': {
      const pills: SlotContextualPill[] = [
        {
          id: 'cog-weekly',
          text: '📘 每周深度破界文（7天定时任务 + 长期防重记忆 + 3道开放检验思考题 + 一句话分享金句）运行中',
          tone: 'ok',
          kind: 'focus'
        },
        {
          id: 'cog-curiosity',
          text: '🎲 每3天未知奇闻（3天定时任务 · 探索你未曾留意的跨学科硬核真知 · 全部附真实权威来源链接）',
          tone: 'info',
          kind: 'focus'
        }
      ]
      const kws = radarSettings.keywords.slice(0, 6)
      if (kws.length > 0) {
        pills.push({
          id: 'x-kw',
          text: `🎯 焦点雷达追踪词：${kws.join(' / ')}`,
          tone: 'info',
          kind: 'focus'
        })
      }
      return pills
    }

    case 'trending': {
      const top = intel.trending.slice(0, 8)
      if (top.length === 0) {
        return [{ id: 'tr-wait', text: '⭐ 正在同步 GitHub Trending 今日飙升开源榜...', tone: 'info', kind: 'focus' }]
      }
      return top.map((it) => ({
        id: `tr:${it.id}`,
        text: `⭐ ${it.title} ${it.meta ? `(${it.meta})` : ''}`,
        tone: it.escalated ? 'warn' : 'info',
        kind: 'url',
        url: it.url
      }))
    }

    case 'radar': {
      const hot = intel.radar.filter((x) => x.escalated)
      const list = (hot.length > 0 ? hot : intel.radar).slice(0, 8)
      if (list.length === 0) {
        return [{ id: 'rd-wait', text: '📡 正在聚合 HN / HF 每日论文 / arXiv / 本地灵感卡...', tone: 'info', kind: 'focus' }]
      }
      return list.map((it) => ({
        id: `rd:${it.id}`,
        text: `${it.escalated ? '🔥' : '📡'} [${it.score}分] ${it.title}`,
        tone: it.escalated ? 'warn' : 'info',
        kind: 'url',
        url: it.url
      }))
    }

    case 'antigravity2':
    default: {
      const bound = resolveBoundRepos('antigravity2', repos, slotRepoBindings)
      if (bound.length > 0) {
        return bound.map((r) => {
          const al = repoShortAlert(r)
          return {
            id: `ag2:${r.path}`,
            text: `📌 并行副窗绑定：${al.text}`,
            tone: al.tone,
            kind: 'git',
            repoPath: r.path
          }
        })
      }
      return [
        {
          id: 'ag2-idle',
          text: '🛰 反重力并行第二窗口扩展槽 · 需要双工程并行开发时一键拉起',
          tone: 'info',
          kind: 'focus'
        }
      ]
    }
  }
}
