// 嵌入式网页视图管理器（WebContentsView + 独立持久登录会话 + X 列表悬停暂停自动滚屏）
import { BrowserWindow, WebContentsView, shell } from 'electron'
import type { WebConfig } from './config'
import type { LayoutResult, Rect } from '../shared/types'
import { SLOT_HEADER_H } from './dock/displays'

export type EmbeddedWebSlot = 'feishuWiki' | 'githubHome' | 'xList'

const PARTITIONS: Record<EmbeddedWebSlot, string> = {
  feishuWiki: 'persist:starbridge-feishu-wiki',
  githubHome: 'persist:starbridge-github-home',
  xList: 'persist:starbridge-x-list'
}

const X_AUTOSCROLL_SCRIPT = `
(() => {
  if (window.__starbridgeAutoScroll) return;
  window.__starbridgeAutoScroll = true;
  let paused = false;
  let resumeTimer = null;
  const pause = () => {
    paused = true;
    if (resumeTimer) clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { paused = false; }, 2400);
  };
  window.addEventListener('mouseenter', () => { paused = true; });
  window.addEventListener('mouseleave', () => { paused = false; });
  window.addEventListener('wheel', pause, { passive: true });
  window.addEventListener('keydown', pause, { passive: true });
  setInterval(() => {
    if (paused || document.hidden) return;
    if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollBy(0, 1);
    }
  }, 42);
})();
`

interface ManagedView {
  view: WebContentsView
  url: string
  hostWin: BrowserWindow | null
}

export class WebViewManager {
  private views = new Map<EmbeddedWebSlot, ManagedView>()
  private overlayPaused = false

  setOverlayPaused(paused: boolean): void {
    this.overlayPaused = paused
    if (paused) {
      for (const mv of this.views.values()) {
        if (mv.hostWin && !mv.hostWin.isDestroyed()) {
          mv.hostWin.contentView.removeChildView(mv.view)
          mv.hostWin = null
        }
      }
    }
  }

  private getOrCreate(slot: EmbeddedWebSlot, url: string): ManagedView {
    const existing = this.views.get(slot)
    if (existing) {
      if (existing.url !== url) {
        existing.url = url
        void existing.view.webContents.loadURL(url)
      }
      return existing
    }

    const view = new WebContentsView({
      webPreferences: {
        partition: PARTITIONS[slot],
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    view.setBackgroundColor('#071022')

    view.webContents.on('will-navigate', (e, target) => {
      if (!/^https?:\/\//i.test(target)) {
        e.preventDefault()
      }
    })

    // 外部弹窗改在默认浏览器打开，避免把外壳顶乱
    view.webContents.setWindowOpenHandler(({ url: target }) => {
      if (target.startsWith('http://') || target.startsWith('https://')) {
        void shell.openExternal(target)
      }
      return { action: 'deny' }
    })

    if (slot === 'xList') {
      view.webContents.on('did-finish-load', () => {
        void view.webContents.executeJavaScript(X_AUTOSCROLL_SCRIPT).catch(() => {})
      })
    }

    void view.webContents.loadURL(url).catch(() => {})

    const managed: ManagedView = { view, url, hostWin: null }
    this.views.set(slot, managed)
    return managed
  }

  private validUrl(url: string): boolean {
    return Boolean(url && /^https?:\/\//i.test(url) && !url.includes('<your-tenant>'))
  }

  sync(
    webCfg: WebConfig,
    shells: Array<{ win: BrowserWindow; layout: LayoutResult }>,
    booted: boolean
  ): void {
    const urls: Record<EmbeddedWebSlot, string> = {
      feishuWiki: webCfg.feishuWiki,
      githubHome: webCfg.githubHome,
      xList: webCfg.xList
    }

    const targets = new Map<EmbeddedWebSlot, { win: BrowserWindow; rect: Rect }>()
    if (booted && !this.overlayPaused) {
      for (const s of shells) {
        if (s.win.isDestroyed()) continue
        for (const slot of ['feishuWiki', 'githubHome', 'xList'] as EmbeddedWebSlot[]) {
          const rect = s.layout.slots[slot]
          if (rect && this.validUrl(urls[slot])) {
            targets.set(slot, { win: s.win, rect })
          }
        }
      }
    }

    // 隐藏不需要显示的视图
    for (const [slot, mv] of this.views.entries()) {
      const target = targets.get(slot)
      if (!target) {
        if (mv.hostWin && !mv.hostWin.isDestroyed()) {
          mv.hostWin.contentView.removeChildView(mv.view)
          mv.hostWin = null
        }
      }
    }

    // 挂载并定位可见视图
    for (const [slot, target] of targets.entries()) {
      const mv = this.getOrCreate(slot, urls[slot])
      if (mv.hostWin !== target.win) {
        if (mv.hostWin && !mv.hostWin.isDestroyed()) {
          mv.hostWin.contentView.removeChildView(mv.view)
        }
        target.win.contentView.addChildView(mv.view)
        mv.hostWin = target.win
      }
      const inset = Math.min(SLOT_HEADER_H, Math.max(0, target.rect.h - 40))
      mv.view.setBounds({
        x: Math.round(target.rect.x + 1),
        y: Math.round(target.rect.y + inset),
        width: Math.max(80, Math.round(target.rect.w - 2)),
        height: Math.max(60, Math.round(target.rect.h - inset - 1))
      })
    }
  }

  reload(slot: EmbeddedWebSlot): void {
    const mv = this.views.get(slot)
    if (mv) mv.view.webContents.reload()
  }

  destroyAll(): void {
    for (const mv of this.views.values()) {
      if (mv.hostWin && !mv.hostWin.isDestroyed()) {
        mv.hostWin.contentView.removeChildView(mv.view)
      }
      mv.view.webContents.close()
    }
    this.views.clear()
  }
}
