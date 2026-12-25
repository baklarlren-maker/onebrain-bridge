import React, { useCallback, useEffect, useRef } from 'react'
import type { DeckId, FxEvent } from '@shared/types'
import { AstronautCursor } from './components/AstronautCursor'
import { BootOverlay } from './components/BootOverlay'
import { BridgeDemoPlayer } from './components/BridgeDemoPlayer'
import { CosmicHudOverlay } from './components/CosmicHudOverlay'
import { GitActionModal } from './components/GitActionModal'
import { GitPopover } from './components/GitPopover'
import { NoiseDrawer } from './components/NoiseDrawer'
import { RightSidebar } from './components/RightSidebar'
import { SettingsModal } from './components/SettingsModal'
import { SlotGrid } from './components/SlotGrid'
import { StarfieldBg } from './components/StarfieldBg'
import { StatusBar } from './components/StatusBar'
import { TaskConfirmPopover } from './components/TaskConfirmPopover'
import { TopologyGraph } from './components/TopologyGraph'
import { TopTickerBar } from './components/TopTickerBar'
import { playSfx } from './sound'
import { useBridgeStore } from './store/useBridgeStore'

export default function App(): React.ReactElement {
  // 仅订阅原子/顶级切片，严禁订阅整个 s.state（彻底消除 150ms 轮询引发的整树重渲染）
  const hasState = useBridgeStore((s) => s.state !== null)
  const theme = useBridgeStore((s) => s.state?.theme ?? 'deep-space')
  const deck = useBridgeStore((s) => s.state?.deck ?? 1)
  const effectiveFxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'mid')
  const effectiveCompanion = useBridgeStore((s) => s.state?.effectiveCompanion ?? 'astronaut')
  const booted = useBridgeStore((s) => s.state?.booted ?? false)
  const observatoryMode = useBridgeStore((s) => s.state?.observatoryMode ?? false)
  const hasActivatedDock = useBridgeStore((s) => s.state?.hasActivatedDock ?? false)
  const tickerRect = useBridgeStore((s) => s.state?.layout.regions.ticker)
  const statusRect = useBridgeStore((s) => s.state?.layout.regions.status)

  const setShellState = useBridgeStore((s) => s.setShellState)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const gitOpen = useBridgeStore((s) => s.gitOpen)
  const setGitOpen = useBridgeStore((s) => s.setGitOpen)
  const gitModalRepoPath = useBridgeStore((s) => s.gitModalRepoPath)
  const setGitModalRepoPath = useBridgeStore((s) => s.setGitModalRepoPath)
  const activeTaskEntryId = useBridgeStore((s) => s.activeTaskEntryId)
  const setActiveTaskEntryId = useBridgeStore((s) => s.setActiveTaskEntryId)
  const topoExpanded = useBridgeStore((s) => s.topoExpanded)
  const setTopoExpanded = useBridgeStore((s) => s.setTopoExpanded)
  const settingsOpen = useBridgeStore((s) => s.settingsOpen)
  const setSettingsOpen = useBridgeStore((s) => s.setSettingsOpen)
  const noiseOpen = useBridgeStore((s) => s.noiseOpen)
  const setNoiseOpen = useBridgeStore((s) => s.setNoiseOpen)
  const sidebarDrawerOpen = useBridgeStore((s) => s.sidebarDrawerOpen)
  const setSidebarDrawerOpen = useBridgeStore((s) => s.setSidebarDrawerOpen)
  const demoOpen = useBridgeStore((s) => s.demoOpen)
  const setDemoOpen = useBridgeStore((s) => s.setDemoOpen)
  const closeAllOverlays = useBridgeStore((s) => s.closeAllOverlays)
  const hasSidebarRail = useBridgeStore((s) => Boolean(s.state?.layout.regions.sidebarRail))
  const effectiveSidebarDrawer = sidebarDrawerOpen && hasSidebarRail

  const anyModalOpen =
    gitOpen ||
    Boolean(gitModalRepoPath) ||
    Boolean(activeTaskEntryId) ||
    topoExpanded ||
    settingsOpen ||
    noiseOpen ||
    effectiveSidebarDrawer ||
    demoOpen

  const prevBootedRef = useRef(false)

  useEffect(() => {
    void window.starbridge.getState().then((s) => {
      if (s) setShellState(s)
    })
    const offState = window.starbridge.onState((next) => {
      setShellState(next)
      if (!prevBootedRef.current && next.booted) {
        prevBootedRef.current = true
        if (next.role !== 'secondary') playSfx('boot', next.sound)
      }
    })
    const offFx = window.starbridge.onFx((fx: FxEvent) => {
      const cur = useBridgeStore.getState().state
      if (cur && cur.role !== 'secondary') playSfx(fx.type, cur.sound)
    })
    const offCloseOverlays = window.starbridge.onCloseOverlays(() => {
      closeAllOverlays()
    })
    return () => {
      offState()
      offFx()
      offCloseOverlays()
    }
  }, [setShellState, closeAllOverlays])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.setAttribute('data-fx', effectiveFxTier)
  }, [effectiveFxTier])

  useEffect(() => {
    if (!hasSidebarRail && sidebarDrawerOpen) {
      setSidebarDrawerOpen(false)
    }
  }, [hasSidebarRail, sidebarDrawerOpen, setSidebarDrawerOpen])

  useEffect(() => {
    void window.starbridge.setOverlayPaused(anyModalOpen)
  }, [anyModalOpen])

  // HUD 本地快捷键：Esc 逐层退出（含 0ms 退出深空观景返回工作区）；非输入态单键 1~4 快速切甲板
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const target = e.target
      const inEditable = Boolean(
        target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')
      )

      if (e.key === 'Escape') {
        if (gitModalRepoPath) setGitModalRepoPath(null)
        else if (activeTaskEntryId) setActiveTaskEntryId(null)
        else if (demoOpen) setDemoOpen(false)
        else if (settingsOpen) setSettingsOpen(false)
        else if (topoExpanded) setTopoExpanded(false)
        else if (sidebarDrawerOpen) setSidebarDrawerOpen(false)
        else if (noiseOpen) setNoiseOpen(false)
        else if (gitOpen) setGitOpen(false)
        else if (observatoryMode && hasActivatedDock) void window.starbridge.setObservatoryMode(false)
        else if (useBridgeStore.getState().state?.popoutSlot) void window.starbridge.popoutPortal(null)
        else if (useBridgeStore.getState().state?.focus) void window.starbridge.toggleFocus(null)
        return
      }

      if (
        !inEditable &&
        !anyModalOpen &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !e.shiftKey &&
        useBridgeStore.getState().state?.mode === 'deck' &&
        ['1', '2', '3', '4'].includes(e.key)
      ) {
        void window.starbridge.setDeck(Number(e.key) as DeckId)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    anyModalOpen,
    gitModalRepoPath,
    activeTaskEntryId,
    demoOpen,
    settingsOpen,
    topoExpanded,
    sidebarDrawerOpen,
    noiseOpen,
    gitOpen,
    observatoryMode,
    hasActivatedDock,
    setGitModalRepoPath,
    setActiveTaskEntryId,
    setDemoOpen,
    setSettingsOpen,
    setTopoExpanded,
    setSidebarDrawerOpen,
    setNoiseOpen,
    setGitOpen
  ])

  const onLowFps = useCallback((low: boolean) => {
    void window.starbridge.reportLowFps(low)
  }, [])

  if (!hasState) {
    return (
      <div className="hud-root" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
          正在初始化星桥深空舰桥 v4.6...
        </div>
      </div>
    )
  }

  return (
    <div className={`hud-root ${effectiveFxTier !== 'low' ? 'scanlines' : ''}`}>
      <StarfieldBg
        theme={theme}
        tier={effectiveFxTier}
        companion={effectiveCompanion}
        deck={deck}
        booted={booted}
        observatoryMode={observatoryMode}
        modalOpen={anyModalOpen}
        onLowFps={onLowFps}
      />
      <AstronautCursor
        theme={theme}
        tier={effectiveFxTier}
        companion={effectiveCompanion}
      />

      {tickerRect && <TopTickerBar rect={tickerRect} />}
      <SlotGrid />
      <CosmicHudOverlay />
      <RightSidebar />
      {statusRect && <StatusBar rect={statusRect} />}

      {gitOpen && <GitPopover />}
      {noiseOpen && <NoiseDrawer />}
      <GitActionModal />
      <TaskConfirmPopover />

      {settingsOpen && (
        <SettingsModal onClose={() => setSettingsOpen(false)} onToast={flashToast} />
      )}

      {topoExpanded && (
        <div className="modal-backdrop" onClick={() => setTopoExpanded(false)}>
          <div className="modal-card topo-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ color: 'var(--accent)', fontSize: 14 }}>
                ✦ 星桥全链路力导向拓扑图（METR 编队边捆绑视图）
              </strong>
              <button className="hud-btn" onClick={() => setTopoExpanded(false)}>
                关闭 (Esc)
              </button>
            </div>
            <TopologyGraph
              expanded
              onJumpDeck={(d) => {
                setTopoExpanded(false)
                void window.starbridge.setDeck(d)
              }}
            />
          </div>
        </div>
      )}

      {demoOpen && <BridgeDemoPlayer onClose={() => setDemoOpen(false)} />}

      {!booted && <BootOverlay />}
    </div>
  )
}
