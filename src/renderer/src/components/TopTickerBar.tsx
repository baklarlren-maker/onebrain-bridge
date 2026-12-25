import React, { useMemo } from 'react'
import { DECK_LABELS, type DeckId, type IntelItem, type Rect } from '@shared/types'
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
  const intel = useBridgeStore((s) => s.state?.intel)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const setSettingsOpen = useBridgeStore((s) => s.setSettingsOpen)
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
        <span className="mode-pill">{MODE_LABELS[mode]}</span>
      </div>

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
          title="强制重新吸附全部原生窗口 (Ctrl+Alt+Shift+R)"
          onClick={() => {
            playSfx('click', sound)
            void window.starbridge.redockAll()
            flashToast('已重新对齐全部吸附窗口')
          }}
        >
          重吸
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
