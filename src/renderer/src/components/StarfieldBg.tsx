import React, { useEffect, useRef } from 'react'
import type {
  DeckId,
  EffectiveCompanion,
  FxTier,
  ObservatoryWorld,
  ThemeId
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'
import { CosmicRenderer } from './cosmic/cosmicEngine'
import { MechWorldRenderer } from './cosmic/mechWorldEngine'
import { MarsColonyRenderer } from './cosmic/marsColonyEngine'
import type { ManualFlightKey } from './cosmic/carrierFleet'

let activeCosmic: CosmicRenderer | null = null
let activeMech: MechWorldRenderer | null = null
let activeMars: MarsColonyRenderer | null = null

export function getCosmicController(): CosmicRenderer | null {
  return activeCosmic
}

export function getMechController(): MechWorldRenderer | null {
  return activeMech
}

export function getMarsController(): MarsColonyRenderer | null {
  return activeMars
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

function mapFlightKey(key: string): ManualFlightKey | null {
  switch (key) {
    case 'w':
    case 'W':
    case 'ArrowUp':
      return 'up'
    case 's':
    case 'S':
    case 'ArrowDown':
      return 'down'
    case 'a':
    case 'A':
    case 'ArrowLeft':
      return 'left'
    case 'd':
    case 'D':
    case 'ArrowRight':
      return 'right'
    case 'Shift':
      return 'boost'
    default:
      return null
  }
}

/**
 * 全局唯一单画布三世界宇宙/机甲/火星引擎宿主（纯 Canvas 2D、零 WebGL、严格单活跃 rAF 循环）：
 * - 工作态 (!observatoryMode)：0.5× 半分辨率 20fps 背景微动效，失焦 0% GPU 停帧；
 * - 观景交互态 (observatoryMode)：按 observatoryWorld 在「🌌 深空星海 / 🤖 机甲纪元 / 🚀 火星殖民」三套独立可交互世界间 0ms 切换！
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
  const cosmicRef = useRef<CosmicRenderer | null>(null)
  const mechRef = useRef<MechWorldRenderer | null>(null)
  const marsRef = useRef<MarsColonyRenderer | null>(null)
  const entryPlayedRef = useRef(false)

  const observatoryWorld = useBridgeStore((s) => s.state?.observatoryWorld ?? 'cosmos')
  const setCosmicHud = useBridgeStore((s) => s.setCosmicHud)
  const setMechHud = useBridgeStore((s) => s.setMechHud)
  const setMarsHud = useBridgeStore((s) => s.setMarsHud)
  const dock = useBridgeStore((s) => s.state?.dock)
  const worldProgress = useBridgeStore((s) => s.state?.worldProgress)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const sidebarW = useBridgeStore(
    (s) => s.state?.layout.regions.sidebarProjects?.w ?? s.state?.layout.regions.sidebarRail?.w ?? 0
  )

  const activeWorld: ObservatoryWorld = observatoryMode ? observatoryWorld : 'cosmos'

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const cosmic = new CosmicRenderer(canvas, {
      onHudUpdate: (snap) => setCosmicHud(snap),
      onLowFps,
      onPlayEvent: (evt, detail) => {
        const st = useBridgeStore.getState()
        const snd = st.state?.sound ?? true
        if (evt === 'pulse-fire') playSfx('beam', snd)
        else if (evt === 'anomaly-hit') playSfx('teleport', snd)
        else if (evt === 'wormhole-enter') {
          playSfx('warp', snd)
          st.flashToast(`🕳️ 星桥号已跨越事件视界！正在穿越爱因斯坦-罗森虫洞 → ${detail ?? '深空彼岸'}`)
        } else if (evt === 'wormhole-exit') {
          playSfx('handoff', snd)
          st.flashToast(`✦ 白洞喷发跃出成功：已抵达 ${detail ?? '新宇宙尺度'}！`)
        }
      }
    })

    const mech = new MechWorldRenderer(canvas, {
      onHudUpdate: (snap) => setMechHud(snap),
      onPlayEvent: (evt, detail) => {
        const st = useBridgeStore.getState()
        const snd = st.state?.sound ?? true
        if (evt === 'laser-fire' || evt === 'bay-pulse') playSfx('beam', snd)
        else if (evt === 'core-hit') playSfx('teleport', snd)
        else if (evt === 'valkyrie-swarm') {
          playSfx('handoff', snd)
          if (detail) st.flashToast(detail)
        } else if (evt === 'chapter-switch') {
          playSfx('click', snd)
          if (detail) st.flashToast(detail)
        } else if (evt === 'salvo-blast') {
          playSfx('warp', snd)
          if (detail) st.flashToast(detail)
        }
      }
    })
    mech.setPaused(true)

    const mars = new MarsColonyRenderer(canvas, {
      onHudUpdate: (snap) => setMarsHud(snap),
      onPlayEvent: (evt, detail) => {
        const st = useBridgeStore.getState()
        const snd = st.state?.sound ?? true
        if (evt === 'starship-launch' || evt === 'layer-switch' || evt === 'weather-shift') {
          playSfx('warp', snd)
          if (detail) st.flashToast(detail)
        } else if (evt === 'starship-catch' || evt === 'chapter-unlock') {
          playSfx('handoff', snd)
          if (detail) st.flashToast(detail)
        } else if (evt === 'facility-upgrade') {
          playSfx('teleport', snd)
          if (detail) st.flashToast(detail)
        } else if (evt === 'ice-mined') {
          playSfx('beam', snd)
        }
      }
    })
    mars.setPaused(true)

    cosmicRef.current = cosmic
    mechRef.current = mech
    marsRef.current = mars
    activeCosmic = cosmic
    activeMech = mech
    activeMars = mars

    const syncVisibilityPause = (forcePause?: boolean): void => {
      const st = useBridgeStore.getState().state
      const obs = Boolean(st?.observatoryMode)
      const w: ObservatoryWorld = obs ? (st?.observatoryWorld ?? 'cosmos') : 'cosmos'
      const p = forcePause ?? document.hidden
      cosmic.setPaused(p || w !== 'cosmos')
      mech.setPaused(p || !obs || w !== 'cyber-mech')
      mars.setPaused(p || !obs || w !== 'mars-colony')
    }

    const onResize = (): void => {
      cosmic.resize()
      mech.resize()
      mars.resize()
    }
    const onBlur = (): void => syncVisibilityPause(true)
    const onFocus = (): void => syncVisibilityPause(false)
    const onVis = (): void => syncVisibilityPause(document.hidden)
    window.addEventListener('resize', onResize)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVis)

    syncVisibilityPause(document.hidden)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVis)
      cosmic.destroy()
      mech.destroy()
      mars.destroy()
      if (activeCosmic === cosmic) activeCosmic = null
      if (activeMech === mech) activeMech = null
      if (activeMars === mars) activeMars = null
      cosmicRef.current = null
      mechRef.current = null
      marsRef.current = null
    }
  }, [onLowFps, setCosmicHud, setMechHud, setMarsHud])

  // 单画布严格互斥调度：同一时刻绝不允许两个世界同时跑 rAF
  useEffect(() => {
    const rightInset = sidebarW > 24 ? sidebarW + 12 : 0
    const hidden = document.hidden

    if (cosmicRef.current) {
      cosmicRef.current.configure({
        theme,
        tier,
        interactive: observatoryMode && activeWorld === 'cosmos',
        rightInset
      })
      cosmicRef.current.setPaused(hidden || activeWorld !== 'cosmos')
    }
    if (mechRef.current) {
      mechRef.current.configure({ tier, rightInset })
      mechRef.current.setPaused(hidden || !observatoryMode || activeWorld !== 'cyber-mech')
    }
    if (marsRef.current) {
      marsRef.current.configure({ tier, rightInset })
      marsRef.current.setPaused(hidden || !observatoryMode || activeWorld !== 'mars-colony')
    }
  }, [theme, tier, observatoryMode, activeWorld, sidebarW])

  useEffect(() => {
    if (!booted || entryPlayedRef.current || !cosmicRef.current) return
    entryPlayedRef.current = true
    const toS = theme === 'mars-outpost' ? 2.72 : 0.55
    cosmicRef.current.playEntryWarp(7.9, toS, 2200)
  }, [booted, theme])

  useEffect(() => {
    if (!booted || !cosmicRef.current) return
    cosmicRef.current.applyDeckTarget(deck)
  }, [deck, booted])

  useEffect(() => {
    if (!dock) return
    const online = Object.entries(dock)
      .filter(([, st]) => st && st.status !== 'missing')
      .map(([sid]) => sid)
    cosmicRef.current?.setOnlineSlots(online)
    mechRef.current?.setOnlineSlots(online)
  }, [dock])

  useEffect(() => {
    if (!worldProgress) return
    cosmicRef.current?.setNamedBeacons(worldProgress.cosmosNamedBeacons ?? [])
    mechRef.current?.applyWorldProgress(worldProgress)
    marsRef.current?.applyWorldProgress(worldProgress)
  }, [worldProgress])

  // 三世界统一输入分发（滚轮、点击、右键、双击、WASD/Space/Shift/F/B/O/T/Tab）
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !observatoryMode || modalOpen) return

    let downOnCanvas = false
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      if (activeWorld === 'cosmos') {
        cosmicRef.current?.zoomBy(e.deltaY > 0 ? 0.28 : -0.28)
      } else if (activeWorld === 'cyber-mech') {
        mechRef.current?.zoomBy(e.deltaY > 0 ? 0.22 : -0.22)
      } else {
        marsRef.current?.onWheel(e.deltaY)
      }
    }
    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return
      downOnCanvas = true
      if (activeWorld === 'cosmos') cosmicRef.current?.onPointerDown(e.clientX, e.clientY)
    }
    const onMove = (e: PointerEvent): void => {
      if (activeWorld === 'cosmos') cosmicRef.current?.onPointerMove(e.clientX, e.clientY)
      else if (activeWorld === 'cyber-mech') mechRef.current?.onPointerMove(e.clientX, e.clientY)
    }
    const onUp = (e: PointerEvent): void => {
      if (!downOnCanvas) return
      downOnCanvas = false
      if (activeWorld === 'cosmos') {
        const hit = cosmicRef.current?.onPointerUp(e.clientX, e.clientY)
        if (hit === 'waypoint') playSfx('beam', sound)
        else if (hit) playSfx('click', sound)
      } else if (activeWorld === 'cyber-mech') {
        const hit = mechRef.current?.onClick(e.clientX, e.clientY)
        if (hit) playSfx('click', sound)
      } else {
        const hit = marsRef.current?.onClick(e.clientX, e.clientY)
        if (hit) playSfx('click', sound)
      }
    }
    const onContextMenu = (e: MouseEvent): void => {
      e.preventDefault()
      if (activeWorld === 'cosmos') {
        cosmicRef.current?.setCarrierWaypoint(e.clientX, e.clientY, true)
        playSfx('beam', sound)
      } else if (activeWorld === 'cyber-mech') {
        mechRef.current?.triggerOverclockSalvo()
      } else {
        marsRef.current?.toggleLayer()
      }
    }
    const onDblClick = (e: MouseEvent): void => {
      if (activeWorld === 'cosmos') {
        cosmicRef.current?.onDoubleClick(e.clientX, e.clientY)
        playSfx('warp', sound)
      } else if (activeWorld === 'cyber-mech') {
        mechRef.current?.triggerOverclockSalvo()
      } else {
        marsRef.current?.toggleLayer()
      }
    }
    const isInputTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false
      const tag = target.tagName
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (target as HTMLElement).isContentEditable
      )
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isInputTarget(e.target)) return
      if (e.ctrlKey || e.altKey || e.metaKey) return

      const fk = mapFlightKey(e.key)
      if (fk) {
        if (e.key.startsWith('Arrow')) e.preventDefault()
        if (activeWorld === 'cosmos') cosmicRef.current?.setManualFlightKey(fk, true)
        else if (activeWorld === 'cyber-mech') mechRef.current?.setManualKey(fk, true)
        else marsRef.current?.setManualKey(fk, true)
        return
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault()
        if (e.repeat) return
        if (activeWorld === 'cosmos') cosmicRef.current?.fireCarrierPulse()
        else if (activeWorld === 'cyber-mech') mechRef.current?.fireCalibrationLaser()
        else marsRef.current?.triggerStarshipAction()
        return
      }
      if (!e.repeat && (e.key === 'f' || e.key === 'F')) {
        if (activeWorld === 'cosmos' && cosmicRef.current) {
          cosmicRef.current.setCarrierFollowMouse(!cosmicRef.current.getSnapshot().followMouse)
          playSfx('click', sound)
        } else if (activeWorld === 'cyber-mech' && mechRef.current) {
          mechRef.current.setFollowMouse(!mechRef.current.getSnapshot().followMouse)
          playSfx('click', sound)
        }
        return
      }
      if (!e.repeat && (e.key === 'b' || e.key === 'B') && activeWorld === 'cosmos') {
        cosmicRef.current?.triggerBlackHoleDive(false)
        return
      }
      if (!e.repeat && (e.key === 'o' || e.key === 'O') && activeWorld === 'cyber-mech') {
        mechRef.current?.triggerOverclockSalvo()
        return
      }
      if (!e.repeat && (e.key === 'e' || e.key === 'E') && activeWorld === 'cyber-mech') {
        mechRef.current?.triggerValkyrieSwarm()
        return
      }
      if (!e.repeat && (e.key === 't' || e.key === 'T') && activeWorld === 'mars-colony') {
        marsRef.current?.advanceTerraformingMilestone()
        return
      }
      if (!e.repeat && (e.key === 'g' || e.key === 'G') && activeWorld === 'mars-colony') {
        marsRef.current?.cycleWeather()
        return
      }
      if (!e.repeat && (e.key === 'v' || e.key === 'V') && activeWorld === 'mars-colony') {
        marsRef.current?.toggleLayer()
      }
    }
    const onKeyUp = (e: KeyboardEvent): void => {
      const fk = mapFlightKey(e.key)
      if (fk) {
        cosmicRef.current?.setManualFlightKey(fk, false)
        mechRef.current?.setManualKey(fk, false)
        marsRef.current?.setManualKey(fk, false)
      }
    }

    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('contextmenu', onContextMenu)
    canvas.addEventListener('dblclick', onDblClick)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('contextmenu', onContextMenu)
      canvas.removeEventListener('dblclick', onDblClick)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [observatoryMode, modalOpen, activeWorld, sound])

  return (
    <canvas
      ref={canvasRef}
      className={`starfield-canvas ${observatoryMode && !modalOpen ? 'interactive' : ''}`}
    />
  )
}
