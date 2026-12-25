import React, { useEffect, useRef } from 'react'
import type { DeckId, EffectiveCompanion, FxTier, ThemeId } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'
import { CosmicRenderer } from './cosmic/cosmicEngine'

let activeRenderer: CosmicRenderer | null = null

export function getCosmicController(): CosmicRenderer | null {
  return activeRenderer
}

interface Props {
  theme: ThemeId
  tier: FxTier
  companion: EffectiveCompanion
  deck: DeckId
  booted: boolean
  observatoryMode: boolean
  modalOpen: boolean
  onLowFps: (low: boolean) => void
}

/**
 * 全局唯一单画布双态宇宙背景（纯 Canvas 2D、零 WebGL、Intel Arc 2GB 核显分级保护）：
 * - 工作态 (!observatoryMode)：0.5× 半分辨率 + 20fps + 随 1~4 甲板自动推拉镜头 + 失焦 0% GPU 停帧；
 * - 深空待命/观景态 (observatoryMode)：同一画布无缝升档至 40fps 高清可交互，支持滚轮无级缩放（银河系⇄地月）与 360° 拖拽；
 * - 开机点火完成自动播放 2.2s 电影级「银河系 → 太阳系 → 地月」跃迁降落入场，随时礼让用户手势。
 */
export const StarfieldBg: React.FC<Props> = ({
  theme,
  tier,
  deck,
  booted,
  observatoryMode,
  modalOpen,
  onLowFps
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<CosmicRenderer | null>(null)
  const entryPlayedRef = useRef(false)
  const setCosmicHud = useBridgeStore((s) => s.setCosmicHud)
  const dock = useBridgeStore((s) => s.state?.dock)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const sidebarW = useBridgeStore((s) => s.state?.layout.regions.sidebarProjects?.w ?? s.state?.layout.regions.sidebarRail?.w ?? 0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new CosmicRenderer(canvas, {
      onHudUpdate: (snap) => setCosmicHud(snap),
      onLowFps
    })
    rendererRef.current = renderer
    activeRenderer = renderer

    const onResize = (): void => renderer.resize()
    const onBlur = (): void => renderer.setPaused(true)
    const onFocus = (): void => renderer.setPaused(false)
    const onVis = (): void => renderer.setPaused(document.hidden)
    window.addEventListener('resize', onResize)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVis)

    renderer.setPaused(document.hidden)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVis)
      renderer.destroy()
      if (activeRenderer === renderer) activeRenderer = null
      rendererRef.current = null
    }
  }, [onLowFps, setCosmicHud])

  useEffect(() => {
    const r = rendererRef.current
    if (!r) return
    r.configure({
      theme,
      tier,
      interactive: observatoryMode,
      rightInset: sidebarW > 24 ? sidebarW + 12 : 0
    })
  }, [theme, tier, observatoryMode, sidebarW])

  // 开机完成触发一次 2.2s「银河系 → 太阳系 → 地球月球」跃迁降落
  useEffect(() => {
    if (!booted || entryPlayedRef.current || !rendererRef.current) return
    entryPlayedRef.current = true
    const toS = theme === 'mars-outpost' ? 2.72 : 0.45
    rendererRef.current.playEntryWarp(5.85, toS, 2200)
  }, [booted, theme])

  // 工作态或观景联动态下，切换 1~4 甲板平滑推拉宇宙尺度
  useEffect(() => {
    if (!booted || !rendererRef.current) return
    rendererRef.current.applyDeckTarget(deck)
  }, [deck, booted])

  // 同步在线工具清单至「星桥号」航母 6 架护航舰载机编队
  useEffect(() => {
    const r = rendererRef.current
    if (!r || !dock) return
    const online = Object.entries(dock)
      .filter(([, st]) => st && st.status !== 'missing')
      .map(([sid]) => sid)
    r.setOnlineSlots(online)
  }, [dock])

  // 仅在深空观景/待命态且无模态弹窗遮挡时，为画布开启滚轮缩放、360° 拖拽、右键航点与双击曲速交互
  useEffect(() => {
    const canvas = canvasRef.current
    const r = rendererRef.current
    if (!canvas || !r || !observatoryMode || modalOpen) return

    let downOnCanvas = false
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      r.zoomBy(e.deltaY > 0 ? 0.24 : -0.24)
    }
    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return
      downOnCanvas = true
      r.onPointerDown(e.clientX, e.clientY)
    }
    const onMove = (e: PointerEvent): void => {
      r.onPointerMove(e.clientX, e.clientY)
    }
    const onUp = (e: PointerEvent): void => {
      if (!downOnCanvas) return
      downOnCanvas = false
      const hit = r.onPointerUp(e.clientX, e.clientY)
      if (hit === 'waypoint') playSfx('beam', sound)
      else if (hit) playSfx('click', sound)
    }
    const onContextMenu = (e: MouseEvent): void => {
      e.preventDefault()
      r.setCarrierWaypoint(e.clientX, e.clientY, true)
      playSfx('beam', sound)
    }
    const onDblClick = (e: MouseEvent): void => {
      r.onDoubleClick(e.clientX, e.clientY)
      playSfx('warp', sound)
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'f' || e.key === 'F') {
        const next = !r.getSnapshot().followMouse
        r.setCarrierFollowMouse(next)
        playSfx('click', sound)
      }
    }

    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('contextmenu', onContextMenu)
    canvas.addEventListener('dblclick', onDblClick)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('contextmenu', onContextMenu)
      canvas.removeEventListener('dblclick', onDblClick)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [observatoryMode, modalOpen, sound])

  return (
    <canvas
      ref={canvasRef}
      className={`starfield-canvas ${observatoryMode && !modalOpen ? 'interactive' : ''}`}
    />
  )
}
