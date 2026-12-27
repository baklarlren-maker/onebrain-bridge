import React, { useMemo } from 'react'
import {
  DECK_LABELS,
  SLOT_LABELS,
  WORLD_LABELS,
  type DeckId,
  type IntelItem,
  type ObservatoryWorld,
  type Rect
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'

const MODE_LABELS = {
  deck: '舰桥 + 甲板',
  panorama: '全景平铺',
  dual: '双屏舰桥'
} as const

const SOURCE_LABELS: Record<IntelItem['source'], string> = {
  trending: 'GH Trending',
  'github-rising': 'GH 7日飙升',
  hn: 'HN',
  hf: 'HF 论文',
  arxiv: 'arXiv',
  'local-insight': '写作灵感卡'
}

interface Props {
  rect: Rect
}

export const TopTickerBar: React.FC<Props> = React.memo(({ rect }) => {
  const mode = useBridgeStore((s) => s.state?.mode ?? 'deck')
  const deck = useBridgeStore((s) => s.state?.deck ?? 1)
  const preset = useBridgeStore((s) => s.state?.preset ?? 'default')
  const focus = useBridgeStore((s) => s.state?.focus ?? null)
  const popoutSlot = useBridgeStore((s) => s.state?.popoutSlot ?? null)
  const hasMaximizedApp = useBridgeStore((s) => s.state?.hasMaximizedApp ?? false)
  const intel = useBridgeStore((s) => s.state?.intel)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const sidebarCollapsed = useBridgeStore((s) => s.state?.sidebarCollapsed ?? false)
  const observatoryMode = useBridgeStore((s) => s.state?.observatoryMode ?? false)
  const observatoryWorld = useBridgeStore((s) => s.state?.observatoryWorld ?? 'cosmos')
  const hasActivatedDock = useBridgeStore((s) => s.state?.hasActivatedDock ?? false)
  const hasRail = useBridgeStore((s) => Boolean(s.state?.layout.regions.sidebarRail))
  const setSettingsOpen = useBridgeStore((s) => s.setSettingsOpen)
  const setDemoOpen = useBridgeStore((s) => s.setDemoOpen)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const tickerItems = useMemo(() => {
    if (!intel) return []
    const hot = [
      ...intel.trending.filter((x) => x.escalated),
      ...intel.radar.filter((x) => x.escalated)
    ]
    return (hot.length > 0 ? hot : [...intel.trending.slice(0, 4), ...intel.radar.slice(0, 4)]).slice(0, 12)
  }, [intel])

  return (
    <header
      className="ticker-bar"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    >
      <div className="brand-chip">
        <span className="brand-mark">✦</span>
        <span>星桥 ONE-BRAIN BRIDGE</span>
        {observatoryMode ? (
          <span className="mode-pill">深空观景</span>
        ) : (
          <button
            type="button"
            className="mode-pill mode-switch-btn no-drag"
            title={
              mode === 'panorama'
                ? '当前：12格全景满血融合态｜点击 0ms 切换至「舰桥 + 四甲板」宽窗流'
                : '当前：舰桥 + 四甲板宽窗流｜点击 0ms 切换至「12格全景满血舰桥」'
            }
            onClick={() => {
              playSfx('click', sound)
              const nextMode = mode === 'panorama' ? 'deck' : 'panorama'
              void window.starbridge.setModeOverride(nextMode)
              flashToast(
                nextMode === 'panorama'
                  ? '⊞ 已切换至 12 格全景满血融合舰桥'
                  : '◫ 已切换至四甲板 1:1 宽窗聚焦舰桥'
              )
            }}
          >
            {mode === 'panorama' ? '⊞ 全景12格 ⇄ 甲板' : mode === 'deck' ? '◫ 宽窗甲板 ⇄ 全景' : MODE_LABELS[mode]}
          </button>
        )}
      </div>

      {!observatoryMode && (popoutSlot !== null || focus !== null || hasMaximizedApp) && (
        <button
          type="button"
          className="hud-btn primary topbar-return-btn no-drag"
          title="一键将弹起实窗 / 单框全屏 / 最大化外部软件缩回星桥网格 (Esc / Ctrl+Alt+End)"
          onClick={() => {
            playSfx('click', sound)
            if (popoutSlot !== null && focus === null && !hasMaximizedApp) {
              void window.starbridge.popoutPortal(null)
            } else {
              void window.starbridge.restoreToBridge()
            }
          }}
        >
          {popoutSlot !== null
            ? `↩ 缩回星桥 (${SLOT_LABELS[popoutSlot]})`
            : focus !== null
              ? `↩ 缩回星桥 (退出单窗)`
              : '↩ 缩回星桥'}
        </button>
      )}

      {mode === 'deck' && (
        <nav className="deck-tabs no-drag" aria-label="星桥四块甲板">
          {([1, 2, 3, 4] as DeckId[]).map((d) => (
            <button
              key={d}
              className={`deck-tab ${deck === d && preset === 'default' ? 'active' : ''}`}
              title={`切换至甲板 ${d}（全局 Ctrl+Alt+${d}，舰桥聚焦时按 ${d}）`}
              onClick={() => {
                playSfx('click', sound)
                void window.starbridge.setDeck(d)
              }}
            >
              <kbd>{d}</kbd>
              <span>{DECK_LABELS[d]}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="ticker-marquee-wrap no-drag">
        {tickerItems.length > 0 ? (
          <div className="ticker-marquee-track">
            {[...tickerItems, ...tickerItems].map((it, idx) => (
              <button
                key={`${it.id}-${idx}`}
                className="ticker-item"
                tabIndex={-1}
                onClick={() => void window.starbridge.openPathExternal(it.url)}
                title={`${it.title} — ${it.meta ?? ''}`}
              >
                <span className="ticker-badge">{SOURCE_LABELS[it.source]}</span>
                <span>{it.title}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="ticker-loading">
            正在采集实时情报（GitHub 飙升 / HN / HF 论文 / arXiv / 本地灵感卡）...
          </div>
        )}
      </div>

      <div className="win-controls no-drag">
        <button
          className="hud-btn demo-trigger-btn"
          title="播放类似 Obsidian 关系图谱的星桥全链路生长演示动画（未开外部软件也能完整演示）"
          onClick={() => {
            playSfx('click', sound)
            setDemoOpen(true)
          }}
        >
          ▶ 演示
        </button>
        <button
          className="hud-btn primary assemble-btn"
          title="左键：自动启动全部缺失核心工具并一键吸附归位 (Ctrl+Alt+Home)｜右键：仅吸附当前已打开的工具"
          onClick={async () => {
            playSfx('click', sound)
            const res = await window.starbridge.assembleBridge({ launchMissing: true })
            flashToast(
              res.missingCount > 0
                ? `🧲 已吸附 ${res.summonedCount} 个在线工具，并自动拉起 ${res.missingCount} 个核心工具渐进入位...`
                : `🧲 全部 ${res.summonedCount} 个工具已精准归位`
            )
          }}
          onContextMenu={async (e) => {
            e.preventDefault()
            playSfx('click', sound)
            const res = await window.starbridge.assembleBridge({ launchMissing: false })
            flashToast(`🧲 右键模式：已仅召回并归位本机已开的 ${res.summonedCount} 个工具`)
          }}
        >
          🧲 归位星桥
        </button>
        <div className="world-quick-group">
          <button
            className={`hud-btn ${observatoryMode ? 'active' : ''}`}
            title={
              observatoryMode
                ? hasActivatedDock
                  ? '退出交互世界，0ms 恢复原工作区 (Esc / Ctrl+Alt+Shift+G)'
                  : '当前处于开机待命交互世界，点击即启动并归位全部工具'
                : `进入全屏「${WORLD_LABELS[observatoryWorld]}」独立可交互世界（可在星海 / 机甲纪元 / 火星殖民三世界间自由切换 · Esc 0ms 瞬回）`
            }
            onClick={() => {
              playSfx('click', sound)
              void window.starbridge.setObservatoryMode(!observatoryMode)
            }}
          >
            {observatoryMode && hasActivatedDock ? '↩ 返回舰桥' : WORLD_LABELS[observatoryWorld]}
          </button>
          {observatoryMode && (
            <div className="world-tab-pills" role="tablist" aria-label="三大独立可交互世界切换">
              {(['cosmos', 'cyber-mech', 'mars-colony'] as ObservatoryWorld[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  role="tab"
                  aria-selected={observatoryWorld === w}
                  className={`mini-btn ${observatoryWorld === w ? 'accent' : ''}`}
                  title={`切换至「${WORLD_LABELS[w]}」独立可交互世界`}
                  onClick={() => {
                    playSfx('click', sound)
                    void window.starbridge.setObservatoryWorld(w)
                  }}
                >
                  {w === 'cosmos' ? '🌌 星海' : w === 'cyber-mech' ? '🤖 机甲纪元' : '🚀 火星殖民'}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          className="hud-btn"
          title={hasRail || sidebarCollapsed ? '展开固定右侧栏' : '将右侧栏收折为磁吸边轨（腾出更大主舞台）'}
          onClick={() => void window.starbridge.setSidebarCollapsed(!(hasRail || sidebarCollapsed))}
        >
          {hasRail || sidebarCollapsed ? '◧' : '◨'}
        </button>
        <button
          className="hud-btn"
          title="舰桥配置中心（雷达关键词 / X 列表 / 子项目排序 / 伴飞风格）"
          onClick={() => {
            playSfx('click', sound)
            setSettingsOpen(true)
          }}
        >
          ⚙ 配置
        </button>
        <button
          className="hud-btn"
          title="刷新六路情报雷达"
          onClick={() => {
            playSfx('click', sound)
            flashToast('正在同步六路情报雷达...')
            void window.starbridge.refreshIntel()
          }}
        >
          📡
        </button>
        <button
          className="hud-btn"
          title="重新运行点火自检"
          onClick={() => void window.starbridge.rerunBoot()}
        >
          自检
        </button>
        <button
          className="hud-btn"
          title="最小化窗口"
          onClick={() => void window.starbridge.windowAction('minimize')}
        >
          ─
        </button>
        <button
          className="hud-btn"
          title="最大化 / 还原星桥壳"
          onClick={() => void window.starbridge.windowAction('maximize')}
        >
          □
        </button>
        <button
          className="hud-btn danger"
          title="收进右下角系统托盘（不杀原生软件，Ctrl+Alt+Space 0.1s 唤回；右键托盘可彻底退出）"
          onClick={() => void window.starbridge.windowAction('close')}
        >
          ✕
        </button>
      </div>
    </header>
  )
})
