import React, { useMemo, useRef, useState } from 'react'
import {
  STE_TEMPLATES,
  applySteQuickFix,
  getTemperamentForSlot,
  lintStePrompt
} from '@shared/ste'
import type { NativeSlotId } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

type SteTargetChoice = NativeSlotId | 'dual'

/**
 * STE 精准版 V2 内置交互派单器（v4.8 支持「⚡ 豆包 + Gemini 双发对比」与单仓库上下文显式附加）：
 * 7 套方法模板一键插入 + 目标 AI 脾气提示 + 模糊废词实时红线检测与一键短动词替换。
 * 严格区分「派发中」与「成功已粘贴」，失败绝不清空输入且保留剪贴板兜底。
 */
export const SteComposer: React.FC = () => {
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const projects = useBridgeStore((s) => s.state?.projects ?? [])
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [target, setTarget] = useState<SteTargetChoice>('doubao')
  const [repoScope, setRepoScope] = useState<string>('')
  const [text, setText] = useState('')
  const [showTip, setShowTip] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentOk, setSentOk] = useState(false)
  const okTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const temperament = useMemo(
    () => getTemperamentForSlot(target === 'dual' ? 'gemini' : target),
    [target]
  )
  const lintHits = useMemo(() => lintStePrompt(text), [text])

  const sendDisabled = !text.trim() || sending || sentOk

  const handleDispatch = async (): Promise<void> => {
    const clean = text.trim()
    if (!clean || sending || sentOk) return
    setSending(true)
    playSfx('click', sound)
    try {
      const pickedRepo = projects.find((p) => p.repoPath === repoScope)
      const finalPrompt = pickedRepo
        ? `【限定关联仓库：${pickedRepo.name}（分支 ${pickedRepo.branch ?? 'main'}，严禁混入其他项目）】\n${clean}`
        : clean
      const fromLabel = pickedRepo ? `STE 派单器(${pickedRepo.name})` : 'STE 派单器'

      const res =
        target === 'dual'
          ? await window.starbridge.dispatchDualAi({ text: finalPrompt, from: fromLabel })
          : await window.starbridge.dispatchText({
              to: target,
              text: finalPrompt,
              from: fromLabel,
              ensembleId: target,
              kind: 'dispatch'
            })
      if (res.ok) {
        setText('')
        setSentOk(true)
        if (okTimerRef.current) clearTimeout(okTimerRef.current)
        okTimerRef.current = setTimeout(() => {
          okTimerRef.current = null
          setSentOk(false)
        }, 1800)
      }
      flashToast(res.detail ?? (res.ok ? '已粘贴至目标窗口（按回车确认）' : '派单未置前，文本已保留在剪贴板与输入框'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="ste-composer">
      <div className="ste-row-top">
        <select
          className="hud-select"
          value={target}
          onChange={(e) => setTarget(e.target.value as SteTargetChoice)}
          title="选择目标 AI 引擎（支持豆包 + Gemini 双发赛马对比）"
        >
          <option value="doubao">豆包</option>
          <option value="gemini">Gemini</option>
          <option value="dual">⚡ 双发:豆包+Gemini</option>
          <option value="command">反重力总控</option>
          <option value="antigravity2">反重力 2</option>
        </select>
        {projects.length > 0 && (
          <select
            className="hud-select"
            style={{ maxWidth: 112 }}
            value={repoScope}
            onChange={(e) => setRepoScope(e.target.value)}
            title="可选：显式附带单个 GitHub 仓库上下文（默认不附带，防止多仓库串味）"
          >
            <option value="">仓:不限</option>
            {projects.map((p) => (
              <option key={p.repoPath} value={p.repoPath}>
                📁 {p.name}
              </option>
            ))}
          </select>
        )}
        <button
          className="ste-temper-pill"
          onClick={() => setShowTip((v) => !v)}
          title={
            target === 'dual'
              ? '双发赛马对比：同一问题同时投递给豆包（中文生成）与 Gemini（严谨挑刺）'
              : `${temperament.name} · ${temperament.persona}（点击查看最佳喂法与避坑）`
          }
        >
          💡 {target === 'dual' ? '双引擎赛马' : temperament.persona}
        </button>
      </div>

      {showTip && (
        <div className="ste-tip-card">
          {target === 'dual' ? (
            <div>
              <b>双发对比策略：</b>自动依次唤醒并粘贴至「豆包」与「Gemini」，剪贴板保留指令兜底，两边各自按回车即可交叉核验结论。
            </div>
          ) : (
            <>
              <div>
                <b>最佳喂法：</b>
                {temperament.bestMove}
              </div>
              <div style={{ color: 'var(--warn)', marginTop: 2 }}>
                <b>避坑：</b>
                {temperament.pitfall}
              </div>
            </>
          )}
        </div>
      )}

      <div className="ste-template-bar" role="group" aria-label="STE 快捷模板">
        {STE_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            className="ste-tpl-chip"
            title={`${tpl.code} ${tpl.name}：${tpl.summary}`}
            onClick={() => {
              playSfx('click', sound)
              setText((cur) => (cur.trim() ? `${tpl.body}\n${cur}` : tpl.body))
            }}
          >
            {tpl.code}
          </button>
        ))}
      </div>

      <textarea
        className="hud-textarea"
        rows={3}
        placeholder="输入 STE 指令（未开工具自动拉起，粘贴后保留剪贴板兜底，Ctrl+Enter 发射）..."
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            void handleDispatch()
          }
        }}
      />

      {lintHits.length > 0 && (
        <div className="ste-lint-box">
          {lintHits.slice(0, 2).map((hit) => (
            <div key={hit.bad} className="ste-lint-row">
              <span title={hit.reason}>
                ⚠ 模糊词 <b>{hit.bad}</b>
              </span>
              <button
                className="mini-btn accent"
                title={`一键替换为：${hit.suggestion}`}
                onClick={() => setText((cur) => applySteQuickFix(cur, hit))}
              >
                ⚡ 精炼替换
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="ste-actions">
        <span className="ste-hint">
          {lintHits.length === 0 ? '✓ STE 清晰度正常' : `检出 ${lintHits.length} 处模糊废词`}
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          {text && (
            <button className="mini-btn" onClick={() => setText('')}>
              清空
            </button>
          )}
          <button
            className="mini-btn accent"
            disabled={sendDisabled}
            onClick={() => void handleDispatch()}
          >
            {sending ? '派发中...' : sentOk ? '✓ 已粘贴' : target === 'dual' ? '⚡ 双发对比' : '🚀 发射派单'}
          </button>
        </div>
      </div>
    </div>
  )
}
