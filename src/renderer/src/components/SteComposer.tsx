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

/**
 * STE 精准版 V2 内置交互派单器：
 * 7 套方法模板一键插入 + 目标 AI 脾气提示 + 模糊废词实时红线检测与一键短动词替换。
 * 严格区分「派发中」与「成功已粘贴」，失败绝不误报成功。
 */
export const SteComposer: React.FC = () => {
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [target, setTarget] = useState<NativeSlotId>('doubao')
  const [text, setText] = useState('')
  const [showTip, setShowTip] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentOk, setSentOk] = useState(false)
  const okTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const temperament = useMemo(() => getTemperamentForSlot(target), [target])
  const lintHits = useMemo(() => lintStePrompt(text), [text])

  const sendDisabled = !text.trim() || sending || sentOk

  const handleDispatch = async (): Promise<void> => {
    const clean = text.trim()
    if (!clean || sending || sentOk) return
    setSending(true)
    playSfx('click', sound)
    try {
      const res = await window.starbridge.dispatchText({
        to: target,
        text: clean,
        from: 'STE 派单器',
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
      flashToast(res.detail ?? (res.ok ? '已粘贴至目标窗口（按回车确认）' : '派单失败，请检查目标窗口'))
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
          onChange={(e) => setTarget(e.target.value as NativeSlotId)}
          title="选择目标 AI 引擎"
        >
          <option value="doubao">豆包</option>
          <option value="gemini">Gemini</option>
          <option value="command">反重力总控</option>
          <option value="antigravity2">反重力 2</option>
        </select>
        <button
          className="ste-temper-pill"
          onClick={() => setShowTip((v) => !v)}
          title={`${temperament.name} · ${temperament.persona}（点击查看最佳喂法与避坑）`}
        >
          💡 {temperament.persona}
        </button>
      </div>

      {showTip && (
        <div className="ste-tip-card">
          <div>
            <b>最佳喂法：</b>
            {temperament.bestMove}
          </div>
          <div style={{ color: 'var(--warn)', marginTop: 2 }}>
            <b>避坑：</b>
            {temperament.pitfall}
          </div>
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
        placeholder="输入 STE 指令（仅粘贴不自动回车，Ctrl+Enter 发射）..."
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
            {sending ? '派发中...' : sentOk ? '✓ 已粘贴' : '🚀 发射派单'}
          </button>
        </div>
      </div>
    </div>
  )
}
