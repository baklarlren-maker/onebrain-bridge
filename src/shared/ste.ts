// STE 精准版 V2 内置提词引擎（7 大模板 + 4 大内置引擎脾气卡 + 模糊废词实时检测替换）
import type { NativeSlotId } from './types'

export interface SteTemplate {
  id: string
  code: string
  name: string
  summary: string
  body: string
}

export interface AiTemperament {
  key: string
  name: string
  persona: string
  bestMove: string
  pitfall: string
}

export interface SteLintHit {
  bad: string
  suggestion: string
  reason: string
}

export const STE_TEMPLATES: SteTemplate[] = [
  {
    id: 'm1',
    code: 'M1',
    name: '基础 5 要素',
    summary: '日常 80% 稳妥通用',
    body: `【目标】我要达成：[一句话核心结果]
【背景】面向人群/场景：[给谁看、在哪用]
【格式】交付形态：[表格/清单/限多少字]
【禁区】绝对不要：[空话套话或雷区]
【验收】满足以下 3 条算 OK：[具体可核对标准]`
  },
  {
    id: 'm2',
    code: 'M2',
    name: '双要素反述确认',
    summary: '外行最推荐，防返工',
    body: `我的核心目的是：[只说最根本目的]；做到这样算 OK：[一句话验收底线]。
先别直接动手！请按 4 步极简对齐（5 字说清不用 10 字）：
1. 反述确认：1 句话复述你理解的目的；
2. 借专业词：交 8 个该领域专业/审美词与 3 条行家建议；
3. 执行计划：步骤、禁区与交付格式；
4. 验收清单：哪几条达标算完工。等我确认后再动工。`
  },
  {
    id: 'm3',
    code: 'M3',
    name: '借专业/审美词',
    summary: '外行秒变行家，破平庸',
    body: `针对【主题】：先别直接出成品。
1. 交出该领域顶级行家常用的 8 个专业/审美词（附 5 字白话解释）；
2. 列出普通人最常犯的 5 个低级毛病（设为本次禁区）；
3. 用这组词把我的需求升级成精准版，我确认后再执行。`
  },
  {
    id: 'm4',
    code: 'M4',
    name: '10x 上限筛选',
    summary: '破保守俗套，逼出猛料',
    body: `别只给常规保守答案。针对【主题】：
1. 按 5 个不同维度先穷举 50 个不重复候选思路；
2. 删掉所有“放之四海而皆准”的空话凑数；
3. 挑出最具落地价值的 Top 5 深度展开。`
  },
  {
    id: 'm5',
    code: 'M5',
    name: 'STE 短动词压缩',
    summary: '砍废话、压字数、去 AI 味',
    body: `删掉全部客套和重复句，压到 300 字内；改用短句和主动短动词开头；禁止出现“赋能/抓手/不仅如此/总而言之”。原文如下：\n`
  },
  {
    id: 'm67',
    code: 'M6+M7',
    name: '结果不教路 + 破坏自验',
    summary: '2026 L4 自治闭环',
    body: `【量化结果】[明确最终可测目标]
【可用资料】[文件/目录/日志范围]
【少管步骤】不限死你的具体做法，请选最彻底的高效解法。
【强制自验】做完必须亲自实跑，故意用空值、超长乱码、极端边界尝试搞坏它；修到全绿再交并附真实检查日志。`
  },
  {
    id: 'm8',
    code: 'M8',
    name: '独立苛刻审稿',
    summary: '另开窗口/换 AI 挑刺防自夸',
    body: `忘记你是助手，现在你是极其苛刻的第三方独立审稿人（不准夸奖）。
从【逻辑漏洞 / 事实核验风险 / 遗漏边界 / 废话与平庸感】4 维逐条挑刺下方成品，输出：
1. P0 必改致命问题；2. P1 建议改问题；3. 可直接复制替换的改法。\n`
  }
]

export const AI_TEMPERAMENTS: Record<string, AiTemperament> = {
  command: {
    key: 'command',
    name: '反重力 · 总控',
    persona: '能直接改文件的全能搭档',
    bestMove: '用 @ 点名范围 + 说清结果/禁区/验收 + 大事先 /plan 对齐',
    pitfall: '别丢一句模糊大空话让它一口气乱改整个目录'
  },
  antigravity2: {
    key: 'antigravity2',
    name: '反重力 · 窗口 2',
    persona: '并行独立审稿/子会话搭档',
    bestMove: '适合拿来做 M8 独立苛刻审稿或并行专项执行',
    pitfall: '保持与主控职责隔离，明确交代本次只审不改或只改某文件'
  },
  doubao: {
    key: 'doubao',
    name: '豆包',
    persona: '懂中文、极听话的角色派助手',
    bestMove: '把要做的事放第一句 + 派具体身份 + 规定没写就直说没写',
    pitfall: '画图带文字必须用双引号包起来；要表格直接给表头样板'
  },
  gemini: {
    key: 'gemini',
    name: 'Gemini',
    persona: '记性超好的大胃王学霸',
    bestMove: '长资料/录音直接放最前面 + 小标题隔开要求 + 给 1 个好样板',
    pitfall: '别把参考资料和指令混成一坨不分段'
  }
}

export function getTemperamentForSlot(slot: NativeSlotId): AiTemperament {
  return AI_TEMPERAMENTS[slot] ?? AI_TEMPERAMENTS.command
}

const VAGUE_RULES: Array<{ pattern: RegExp; bad: string; suggestion: string; reason: string }> = [
  {
    pattern: /帮我优化一下|深度润色|润色优化/g,
    bad: '帮我优化一下 / 深度润色',
    suggestion: '删掉客套和重复句，压缩到 300 字内',
    reason: '缺少具体删改动作与字数边界'
  },
  {
    pattern: /高端大气|高大上|更有质感|好看一点/g,
    bad: '高端大气 / 有质感',
    suggestion: '给出客观配色/1px细框/留白与禁止清单（如禁紫蓝渐变）',
    reason: '玄学形容词易触发 AI 平庸默认模板'
  },
  {
    pattern: /随便给(我)?几个|随便来几个|给点建议/g,
    bad: '随便给几个点子',
    suggestion: '按 5 个维度列 50 条不重复，再挑 Top 5',
    reason: '保守数量上限会只拿到最俗套的前 3 个答案'
  },
  {
    pattern: /尽量准确|大概准确|别胡编/g,
    bad: '尽量准确 / 别胡编',
    suggestion: '实测抓取真实数据；资料没写就直答“未注明”',
    reason: '“尽量”留给模型编造退路'
  },
  {
    pattern: /看看有没有问题|觉得怎么样/g,
    bad: '看看有没有问题',
    suggestion: '按【P0 必改 / P1 建议改】逐条挑刺，不准夸奖',
    reason: '同窗口客套问法易引发 AI 自夸'
  },
  {
    pattern: /专业一点|写得专业|有深度一点/g,
    bad: '写得专业有深度',
    suggestion: '先交 8 个该领域行话与审美词，再用行家视角重写',
    reason: '缺少行业专业词汇锚点'
  }
]

/** STE 模糊废词实时检测（纯函数，支持极端超长或特殊字符输入不崩溃） */
export function lintStePrompt(text: string): SteLintHit[] {
  if (!text || typeof text !== 'string') return []
  const sample = text.slice(0, 4000)
  const hits: SteLintHit[] = []
  for (const rule of VAGUE_RULES) {
    rule.pattern.lastIndex = 0
    if (rule.pattern.test(sample)) {
      hits.push({ bad: rule.bad, suggestion: rule.suggestion, reason: rule.reason })
    }
  }
  return hits
}

/** 一键将命中的模糊废词替换为 STE 精准短动词表述 */
export function applySteQuickFix(text: string, hit: SteLintHit): string {
  const rule = VAGUE_RULES.find((r) => r.bad === hit.bad)
  if (!rule) return text
  rule.pattern.lastIndex = 0
  return text.replace(rule.pattern, hit.suggestion)
}
