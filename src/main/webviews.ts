// 嵌入式网页视图管理器（WebContentsView + 独立持久登录会话 + 窄格响应式智能缩放 + 全域三主题色调自动融合）
import { BrowserWindow, Menu, nativeTheme, WebContentsView, shell } from 'electron'
import type { WebConfig } from './config'
import type {
  LayoutResult,
  ObsidianVaultInfo,
  Rect,
  ThemeId,
  TintShieldLevel,
  WebSlotNavInfo
} from '../shared/types'
import { SLOT_HEADER_H } from './dock/displays'

export type EmbeddedWebSlot = 'feishuWiki' | 'githubHome' | 'xList'
export type WebNavAction =
  | 'back'
  | 'forward'
  | 'reload'
  | 'home'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'toggle-web'
  | 'toggle-tint'

const PARTITIONS: Record<EmbeddedWebSlot, string> = {
  feishuWiki: 'persist:starbridge-feishu-wiki',
  githubHome: 'persist:starbridge-github-home',
  xList: 'persist:starbridge-x-list'
}

const THEME_WEB_TOKENS: Record<
  ThemeId,
  { bg: string; accent: string; border: string; tintOverlay: string }
> = {
  'deep-space': {
    bg: '#071022',
    accent: '#38bdf8',
    border: 'rgba(56, 189, 248, 0.34)',
    tintOverlay: 'rgba(8, 22, 48, 0.14)'
  },
  'cyber-mech': {
    bg: '#090f11',
    accent: '#00f5a0',
    border: 'rgba(0, 245, 160, 0.34)',
    tintOverlay: 'rgba(6, 24, 18, 0.15)'
  },
  'mars-outpost': {
    bg: '#160b08',
    accent: '#fb923c',
    border: 'rgba(251, 146, 60, 0.36)',
    tintOverlay: 'rgba(38, 16, 8, 0.16)'
  }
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

function buildThemeHarmonizeScript(
  theme: ThemeId,
  enableSmartDark: boolean
): string {
  const tk = THEME_WEB_TOKENS[theme] ?? THEME_WEB_TOKENS['deep-space']
  return `
(() => {
  try {
    let styleEl = document.getElementById('__starbridge_theme_skin');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = '__starbridge_theme_skin';
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = \`
      :root { color-scheme: dark !important; }
      ::-webkit-scrollbar { width: 6px !important; height: 6px !important; }
      ::-webkit-scrollbar-track { background: ${tk.bg} !important; }
      ::-webkit-scrollbar-thumb { background: ${tk.border} !important; border-radius: 99px !important; }
      ::-webkit-scrollbar-thumb:hover { background: ${tk.accent} !important; }
      ::selection { background: ${tk.accent} !important; color: #040812 !important; }
      html.__sb_harmonized_dark {
        filter: invert(0.91) hue-rotate(180deg) contrast(0.96) !important;
        background-color: #f4f6fb !important;
      }
      html.__sb_harmonized_dark img,
      html.__sb_harmonized_dark video,
      html.__sb_harmonized_dark picture,
      html.__sb_harmonized_dark canvas,
      html.__sb_harmonized_dark svg,
      html.__sb_harmonized_dark [style*="background-image"] {
        filter: invert(1) hue-rotate(180deg) !important;
      }
      #__starbridge_ambient_tint {
        position: fixed !important;
        inset: 0 !important;
        pointer-events: none !important;
        z-index: 2147483646 !important;
        background: ${tk.tintOverlay} !important;
        box-shadow: inset 0 0 24px ${tk.tintOverlay} !important;
      }
    \`;

    const parseRgbLum = (str) => {
      if (!str) return null;
      const m = str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
      if (!m) return null;
      const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
      if (a < 0.15) return null;
      return (parseInt(m[1], 10) * 299 + parseInt(m[2], 10) * 587 + parseInt(m[3], 10) * 114) / 1000;
    };

    const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
    const bodyBg = document.body ? getComputedStyle(document.body).backgroundColor : '';
    const lum = parseRgbLum(bodyBg) ?? parseRgbLum(htmlBg) ?? 255;
    const isBrightPage = lum > 195;

    if (${enableSmartDark ? 'true' : 'false'} && isBrightPage) {
      document.documentElement.classList.add('__sb_harmonized_dark');
    } else {
      document.documentElement.classList.remove('__sb_harmonized_dark');
    }

    let tintEl = document.getElementById('__starbridge_ambient_tint');
    if (${enableSmartDark ? 'true' : 'false'}) {
      if (!tintEl && document.body) {
        tintEl = document.createElement('div');
        tintEl.id = '__starbridge_ambient_tint';
        document.body.appendChild(tintEl);
      }
    } else if (tintEl) {
      tintEl.remove();
    }
  } catch (e) {}
})();
`
}

interface ManagedView {
  view: WebContentsView
  url: string
  hostWin: BrowserWindow | null
  appliedZoom: number
  nav: WebSlotNavInfo
}

export class WebViewManager {
  private views = new Map<EmbeddedWebSlot, ManagedView>()
  private overlayPaused = false
  // githubHome 默认走原生高清「我的主要仓库」总览舱，避免窄格嵌入 GitHub 网页变成大头像 Follow 页；可一键切换网页版
  private githubWebEnabled = false
  private zoomOverrides = new Map<EmbeddedWebSlot, number>()
  private smartTintOverrides = new Map<EmbeddedWebSlot, boolean>()
  private theme: ThemeId = 'deep-space'
  private tintShield: TintShieldLevel = 'soft'
  private lastShellArgs: {
    webCfg: WebConfig
    shells: Array<{ win: BrowserWindow; layout: LayoutResult }>
    booted: boolean
  } | null = null
  private onStateChange: (() => void) | null = null
  private contextHandlers: {
    getVaults: () => ObsidianVaultInfo[]
    onSaveToVault: (req: { title: string; url: string; summary: string; source: string; vaultPath: string }) => void
    onOpenIngestAdvisor?: (req: { title: string; url: string; summary: string; source: string }) => void
    onDispatchAi: (target: 'dual' | 'doubao' | 'gemini' | 'command', text: string, from: string) => void
    onAddTask: (title: string, text: string, url: string) => void
  } | null = null

  constructor() {
    try {
      nativeTheme.themeSource = 'dark'
    } catch {
      // ignore in headless unit test environments
    }
  }

  setOnStateChange(cb: (() => void) | null): void {
    this.onStateChange = cb
  }

  setGithubWebEnabled(enabled: boolean): void {
    if (this.githubWebEnabled === enabled) return
    this.githubWebEnabled = enabled
    if (this.lastShellArgs) {
      this.sync(this.lastShellArgs.webCfg, this.lastShellArgs.shells, this.lastShellArgs.booted)
    }
    this.onStateChange?.()
  }

  setContextHandlers(
    handlers: {
      getVaults: () => ObsidianVaultInfo[]
      onSaveToVault: (req: { title: string; url: string; summary: string; source: string; vaultPath: string }) => void
      onOpenIngestAdvisor?: (req: { title: string; url: string; summary: string; source: string }) => void
      onDispatchAi: (target: 'dual' | 'doubao' | 'gemini' | 'command', text: string, from: string) => void
      onAddTask: (title: string, text: string, url: string) => void
    } | null
  ): void {
    this.contextHandlers = handlers
  }

  private isSmartTintActive(slot: EmbeddedWebSlot): boolean {
    const manual = this.smartTintOverrides.get(slot)
    if (manual !== undefined) return manual
    return this.tintShield !== 'off'
  }

  setThemeAndTint(theme: ThemeId, tintShield: TintShieldLevel): void {
    const changed = this.theme !== theme || this.tintShield !== tintShield
    this.theme = theme
    this.tintShield = tintShield
    if (!changed) return
    const tk = THEME_WEB_TOKENS[theme] ?? THEME_WEB_TOKENS['deep-space']
    for (const [slot, mv] of this.views.entries()) {
      if (mv.view.webContents.isDestroyed()) continue
      try {
        mv.view.setBackgroundColor(tk.bg)
      } catch {
        // ignore
      }
      this.injectThemeIntoView(slot, mv)
    }
    this.onStateChange?.()
  }

  private injectThemeIntoView(slot: EmbeddedWebSlot, mv: ManagedView): void {
    if (mv.view.webContents.isDestroyed()) return
    const active = this.isSmartTintActive(slot)
    mv.nav = { ...mv.nav, smartTint: active }
    void mv.view.webContents
      .executeJavaScript(buildThemeHarmonizeScript(this.theme, active))
      .catch(() => {})
  }

  getNavState(): Partial<Record<EmbeddedWebSlot, WebSlotNavInfo>> {
    const out: Partial<Record<EmbeddedWebSlot, WebSlotNavInfo>> = {}
    for (const [slot, mv] of this.views.entries()) {
      out[slot] = {
        ...mv.nav,
        zoomFactor: mv.appliedZoom,
        smartTint: this.isSmartTintActive(slot),
        ...(slot === 'githubHome' ? { webEnabled: this.githubWebEnabled } : {})
      }
    }
    if (!out.githubHome) {
      out.githubHome = {
        canGoBack: false,
        canGoForward: false,
        webEnabled: this.githubWebEnabled,
        smartTint: this.isSmartTintActive('githubHome')
      }
    }
    return out
  }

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

  private computeEffectiveZoom(slot: EmbeddedWebSlot, slotWidthDip: number): number {
    const manual = this.zoomOverrides.get(slot)
    if (manual !== undefined) return manual
    if (slotWidthDip >= 560) return 1
    // 220~540px 窄格自动按 ~450px 舒适桌面视口等比缩放（最低 0.65），消除飞书二维码重叠与网页侧栏挤压
    const fitted = Math.max(0.65, Math.min(1, slotWidthDip / 450))
    return Number(fitted.toFixed(2))
  }

  private applyZoom(_slot: EmbeddedWebSlot, mv: ManagedView, zoom: number): void {
    if (mv.view.webContents.isDestroyed()) return
    const clamped = Number(Math.max(0.55, Math.min(1.4, zoom)).toFixed(2))
    if (Math.abs(mv.appliedZoom - clamped) < 0.01) return
    mv.appliedZoom = clamped
    mv.nav = { ...mv.nav, zoomFactor: clamped }
    try {
      mv.view.webContents.setZoomFactor(clamped)
    } catch {
      // ignore
    }
  }

  private getOrCreate(slot: EmbeddedWebSlot, url: string, initialZoom = 1): ManagedView {
    const existing = this.views.get(slot)
    if (existing) {
      if (existing.url !== url) {
        existing.url = url
        existing.nav = { ...existing.nav, error: undefined, loading: true, currentUrl: url }
        void existing.view.webContents.loadURL(url).catch(() => {})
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
    const tk = THEME_WEB_TOKENS[this.theme] ?? THEME_WEB_TOKENS['deep-space']
    view.setBackgroundColor(tk.bg)

    const managed: ManagedView = {
      view,
      url,
      hostWin: null,
      appliedZoom: 1,
      nav: {
        canGoBack: false,
        canGoForward: false,
        loading: true,
        currentUrl: url,
        zoomFactor: initialZoom,
        smartTint: this.isSmartTintActive(slot)
      }
    }

    const refreshNav = (patch?: Partial<WebSlotNavInfo>): void => {
      if (view.webContents.isDestroyed()) return
      const hist = view.webContents.navigationHistory
      managed.nav = {
        ...managed.nav,
        canGoBack: hist ? hist.canGoBack() : false,
        canGoForward: hist ? hist.canGoForward() : false,
        currentUrl: view.webContents.getURL() || managed.url,
        zoomFactor: managed.appliedZoom,
        smartTint: this.isSmartTintActive(slot),
        ...patch
      }
      this.onStateChange?.()
    }

    view.webContents.on('did-start-loading', () => refreshNav({ loading: true, error: undefined }))
    view.webContents.on('did-stop-loading', () => refreshNav({ loading: false }))
    view.webContents.on('did-finish-load', () => {
      try {
        view.webContents.setZoomFactor(managed.appliedZoom)
      } catch {
        // ignore
      }
      this.injectThemeIntoView(slot, managed)
      if (slot === 'xList') {
        void view.webContents.executeJavaScript(X_AUTOSCROLL_SCRIPT).catch(() => {})
      }
      refreshNav({ loading: false })
    })
    view.webContents.on('did-navigate', () => refreshNav({ error: undefined }))
    view.webContents.on('did-navigate-in-page', () => {
      this.injectThemeIntoView(slot, managed)
      refreshNav()
    })
    view.webContents.on('did-fail-load', (_e, errorCode, errorDesc, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return
      refreshNav({
        loading: false,
        error: `${errorDesc || '页面加载失败'} (${errorCode})`,
        currentUrl: validatedURL || managed.url
      })
    })

    view.webContents.on('will-navigate', (e, target) => {
      if (!/^https?:\/\//i.test(target)) {
        e.preventDefault()
      }
    })

    view.webContents.setWindowOpenHandler(({ url: target }) => {
      if (target.startsWith('http://') || target.startsWith('https://')) {
        void shell.openExternal(target)
      }
      return { action: 'deny' }
    })

    // 第 5 项：内嵌网页舱（飞书知识库 / X 关注列表 / GitHub）划词右键直投 8 大 Obsidian 库、双 AI 引擎与任务板
    view.webContents.on('context-menu', (_e, params) => {
      if (view.webContents.isDestroyed()) return
      const selected = (params.selectionText || '').trim()
      const pageUrl = params.linkURL || view.webContents.getURL() || managed.url
      const pageTitle = (view.webContents.getTitle() || slot).trim()
      const slotLabel = slot === 'feishuWiki' ? '飞书知识库' : slot === 'xList' ? 'X关注列表' : 'GitHub网页舱'
      const snippet = selected || pageTitle
      const dispatchPayload = selected
        ? `【来自${slotLabel}划词摘录】\n页面：${pageTitle} (${pageUrl})\n摘录内容：\n${selected.slice(0, 2400)}`
        : `【来自${slotLabel}链接解读】\n页面：${pageTitle}\n链接：${pageUrl}`

      const vaults = this.contextHandlers?.getVaults() ?? []
      const template: Electron.MenuItemConstructorOptions[] = []

      if (selected || params.linkURL) {
        if (this.contextHandlers?.onOpenIngestAdvisor) {
          template.push({
            label: selected
              ? '🧭 智能判断划词入库（中文提要 + 查重推荐 + 可选同步云端）'
              : '🧭 智能判断收藏此页入库（中文提要 + 查重推荐 + 可选同步云端）',
            click: () => {
              this.contextHandlers?.onOpenIngestAdvisor?.({
                title: `${slotLabel}摘录 · ${snippet.replace(/\s+/g, ' ').slice(0, 38)}`,
                url: pageUrl,
                source: slotLabel,
                summary: selected || `来自 ${pageTitle} 的网页链接摘录`
              })
            }
          })
        }
        if (vaults.length > 0 && this.contextHandlers) {
          template.push({
            label: selected ? '📥 划词直存 Obsidian 知识库' : '📥 收藏链接至 Obsidian 知识库',
            submenu: vaults.map((v) => ({
              label: `📚 ${v.name}`,
              click: () => {
                this.contextHandlers?.onSaveToVault({
                  title: `${slotLabel}摘录 · ${snippet.replace(/\s+/g, ' ').slice(0, 38)}`,
                  url: pageUrl,
                  source: slotLabel,
                  summary: selected || `来自 ${pageTitle} 的网页链接摘录`,
                  vaultPath: v.path
                })
              }
            }))
          })
        }
        template.push(
          {
            label: '⚡ 派给「豆包 + Gemini」双发对比解读',
            click: () => this.contextHandlers?.onDispatchAi('dual', dispatchPayload, slotLabel)
          },
          {
            label: '💬 派给「豆包」拆解润色',
            click: () => this.contextHandlers?.onDispatchAi('doubao', dispatchPayload, slotLabel)
          },
          {
            label: '💎 派给「Gemini」M8 苛刻审稿挑刺',
            click: () =>
              this.contextHandlers?.onDispatchAi(
                'gemini',
                `【M8 独立苛刻审稿】请按 P0/P1 审视以下内容：\n${dispatchPayload}`,
                slotLabel
              )
          },
          {
            label: '⚓ 派给「反重力 · 总控」推进落地',
            click: () => this.contextHandlers?.onDispatchAi('command', dispatchPayload, slotLabel)
          },
          {
            label: '📌 转为星桥任务板待办工单',
            click: () =>
              this.contextHandlers?.onAddTask(
                `${slotLabel}：${snippet.replace(/\s+/g, ' ').slice(0, 36)}`,
                dispatchPayload,
                pageUrl
              )
          },
          { type: 'separator' }
        )
      }

      if (selected) {
        template.push({ label: '复制选中文本', role: 'copy' })
      }
      if (params.isEditable) {
        template.push({ label: '粘贴', role: 'paste' })
      }
      template.push(
        {
          label: '← 后退',
          enabled: Boolean(view.webContents.navigationHistory?.canGoBack()),
          click: () => this.navigate(slot, 'back')
        },
        {
          label: '↻ 刷新当前网页舱',
          click: () => this.navigate(slot, 'reload')
        },
        {
          label: '↗ 在系统默认浏览器打开',
          click: () => {
            if (/^https?:\/\//i.test(pageUrl)) void shell.openExternal(pageUrl)
          }
        }
      )

      const menu = Menu.buildFromTemplate(template)
      menu.popup({ window: managed.hostWin ?? undefined })
    })

    this.applyZoom(slot, managed, initialZoom)
    void view.webContents.loadURL(url).catch(() => {})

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
    this.lastShellArgs = { webCfg, shells, booted }
    const urls: Record<EmbeddedWebSlot, string> = {
      feishuWiki: webCfg.feishuWiki,
      githubHome: webCfg.githubHome,
      xList: webCfg.xList
    }

    const targets = new Map<EmbeddedWebSlot, { win: BrowserWindow; rect: Rect }>()
    if (booted && !this.overlayPaused) {
      for (const s of shells) {
        if (s.win.isDestroyed()) continue
        for (const slot of ['feishuWiki', 'githubHome'] as EmbeddedWebSlot[]) {
          if (slot === 'githubHome' && !this.githubWebEnabled) continue
          // 三排手风琴态下，收窄至 < 280px 的紧凑副卡改由星桥原生高对比度活卡呈现（点击瞬间展开为 930px+ 完整网页）
          const rect = s.layout.slots[slot]
          if (rect && rect.w >= 280 && this.validUrl(urls[slot])) {
            targets.set(slot, { win: s.win, rect })
          }
        }
      }
    }

    for (const [slot, mv] of this.views.entries()) {
      const target = targets.get(slot)
      if (!target) {
        if (mv.hostWin && !mv.hostWin.isDestroyed()) {
          mv.hostWin.contentView.removeChildView(mv.view)
          mv.hostWin = null
        }
      }
    }

    for (const [slot, target] of targets.entries()) {
      const targetZoom = this.computeEffectiveZoom(slot, target.rect.w)
      const mv = this.getOrCreate(slot, urls[slot], targetZoom)
      this.applyZoom(slot, mv, targetZoom)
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
    this.navigate(slot, 'reload')
  }

  navigate(slot: EmbeddedWebSlot, action: WebNavAction): void {
    if (slot === 'githubHome' && action === 'toggle-web') {
      this.githubWebEnabled = !this.githubWebEnabled
      if (this.lastShellArgs) {
        this.sync(this.lastShellArgs.webCfg, this.lastShellArgs.shells, this.lastShellArgs.booted)
      }
      this.onStateChange?.()
      return
    }

    if (action === 'toggle-tint') {
      const next = !this.isSmartTintActive(slot)
      this.smartTintOverrides.set(slot, next)
      const mv = this.views.get(slot)
      if (mv) this.injectThemeIntoView(slot, mv)
      this.onStateChange?.()
      return
    }

    const mv = this.views.get(slot)
    if (!mv || mv.view.webContents.isDestroyed()) return
    const wc = mv.view.webContents
    const hist = wc.navigationHistory

    if (action === 'zoom-in') {
      const next = Number(Math.min(1.3, mv.appliedZoom + 0.1).toFixed(2))
      this.zoomOverrides.set(slot, next)
      this.applyZoom(slot, mv, next)
      this.onStateChange?.()
    } else if (action === 'zoom-out') {
      const next = Number(Math.max(0.6, mv.appliedZoom - 0.1).toFixed(2))
      this.zoomOverrides.set(slot, next)
      this.applyZoom(slot, mv, next)
      this.onStateChange?.()
    } else if (action === 'zoom-reset') {
      this.zoomOverrides.delete(slot)
      if (this.lastShellArgs) {
        this.sync(this.lastShellArgs.webCfg, this.lastShellArgs.shells, this.lastShellArgs.booted)
      }
      this.onStateChange?.()
    } else if (action === 'back') {
      if (hist?.canGoBack()) hist.goBack()
    } else if (action === 'forward') {
      if (hist?.canGoForward()) hist.goForward()
    } else if (action === 'home') {
      if (mv.url) void wc.loadURL(mv.url).catch(() => {})
    } else {
      mv.nav = { ...mv.nav, error: undefined, loading: true }
      this.onStateChange?.()
      wc.reload()
    }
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
