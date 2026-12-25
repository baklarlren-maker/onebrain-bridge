import React from 'react'
import { SLOT_LABELS, type NativeSlotId } from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'
import {
  COSMIC_BODIES,
  COSMIC_MAX_S,
  COSMIC_MIN_S,
  COSMIC_PORTALS,
  COSMIC_SPEED_STEPS
} from './cosmic/cosmicData'
import { getCosmicController } from './StarfieldBg'

const BEACON_SLOTS: NativeSlotId[] = [
  'command',
  'doubao',
  'gemini',
  'obsidian',
  'githubDesktop',
  'feishuMinutes'
]

/**
 * 深空观景 / 开机待命交互浮层（挂载于单画布宇宙视口之上，绝不挡顶栏/右侧栏/底栏）：
 * - 左上航天尺度仪（当前星域、等效物理跨度、光行时间、甲板联动开关）；
 * - 右上「纯净观星 / 星桥信标」切换 + 点击天体弹出的精简百科卡片；
 * - 中景可选星桥轨道信标（6 工具在线 LED 直飞 + 🧲 一键启动并归位全部工具主引导）；
 * - 底部 6 级对数无级缩放滑条 + 瞬移胶囊 + 银河→地月自动巡航。
 */
export const CosmicHudOverlay: React.FC = React.memo(() => {
  const observatoryMode = useBridgeStore((s) => s.state?.observatoryMode ?? false)
  const hasActivatedDock = useBridgeStore((s) => s.state?.hasActivatedDock ?? false)
  const deck = useBridgeStore((s) => s.state?.deck ?? 1)
  const dock = useBridgeStore((s) => s.state?.dock ?? {})
  const layout = useBridgeStore((s) => s.state?.layout)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const sidebarCollapsed = useBridgeStore((s) => s.state?.sidebarCollapsed ?? false)
  const hasRail = useBridgeStore((s) => Boolean(s.state?.layout.regions.sidebarRail))

  const hud = useBridgeStore((s) => s.cosmicHud)
  const pureStargaze = useBridgeStore((s) => s.pureStargaze)
  const setPureStargaze = useBridgeStore((s) => s.setPureStargaze)
  const flashToast = useBridgeStore((s) => s.flashToast)

  if (!observatoryMode || !layout) return null

  const tickerH = layout.regions.ticker?.h ?? 34
  const statusH = layout.regions.status?.h ?? 40
  const sideW = layout.regions.sidebarProjects?.w ?? layout.regions.sidebarRail?.w ?? 0
  const rightPad = Math.min(360, sideW > 0 ? sideW + 10 : 10)

  const ctrl = getCosmicController()
  const currentS = hud?.s ?? 0.45
  const portal = hud?.portal ?? COSMIC_PORTALS[0]
  const bodyInfo = hud?.selectedBody ? COSMIC_BODIES[hud.selectedBody] : null
  const onlineCount = BEACON_SLOTS.filter((sid) => dock[sid] && dock[sid]?.status !== 'missing').length

  return (
    <div
      className="cosmic-hud-layer"
      style={{
        top: tickerH + 6,
        bottom: statusH + 6,
        left: 8,
        right: rightPad
      }}
    >
      {/* 左上：航天精密实时尺度仪 */}
      <div className="cosmic-scale-card">
        <div className="cosmic-scale-top">
          <span className="cosmic-realm">{portal.name}</span>
          <button
            className={`mini-btn ${hud?.followDeck ? 'accent' : ''}`}
            title="开启后切换 1~4 甲板自动推拉宇宙镜头；滚轮或拖滑条后自动锁定手动视角"
            onClick={() => ctrl?.setFollowDeck(!(hud?.followDeck ?? true), deck)}
          >
            {hud?.followDeck ? '🔄 甲板联动' : '🔒 手动视角'}
          </button>
        </div>
        <div className="cosmic-span">{hud?.spanText ?? '约 80 万公里'}</div>
        <div className="cosmic-meta">{hud?.meta ?? '10^8.9 m · 光行 2.7 秒'}</div>
        <div className="cosmic-bar-track">
          <div
            className="cosmic-bar-fill"
            style={{ width: `${Math.min(100, Math.max(2, (currentS / COSMIC_MAX_S) * 100)).toFixed(1)}%` }}
          />
        </div>
        {hud?.entryWarpActive && (
          <div className="cosmic-warp-tag">✦ 正在从银河系跃迁降落至地月轨道...</div>
        )}
      </div>

      {/* 右上：纯净观星切换 + 点击天体精简百科卡 */}
      <div className="cosmic-topright-stack">
        <div className="cosmic-quick-pills">
          <button
            className={`hud-btn ${pureStargaze ? 'active' : ''}`}
            title="隐藏星桥轨道信标，100% 沉浸观赏银河系与太阳系"
            onClick={() => {
              playSfx('click', sound)
              setPureStargaze(!pureStargaze)
            }}
          >
            {pureStargaze ? '📡 显示舰桥信标' : '✨ 纯净观星'}
          </button>
          <button
            className="hud-btn"
            title={hasRail || sidebarCollapsed ? '展开右侧栏' : '收折右侧栏享受超宽全景深空'}
            onClick={() => void window.starbridge.setSidebarCollapsed(!(hasRail || sidebarCollapsed))}
          >
            {hasRail || sidebarCollapsed ? '◧ 展开侧栏' : '◨ 超宽全景'}
          </button>
        </div>

        {bodyInfo && (
          <div className="cosmic-body-card">
            <div className="cosmic-body-head">
              <div>
                <strong>{bodyInfo.name}</strong>
                <span className="cosmic-body-type">{bodyInfo.type}</span>
              </div>
              <button className="mini-btn" onClick={() => ctrl?.selectBody(null)}>
                ×
              </button>
            </div>
            <p className="cosmic-body-desc">{bodyInfo.desc}</p>
            <div className="cosmic-kv-grid">
              {bodyInfo.kv.map(([k, v]) => (
                <div key={k} className="cosmic-kv">
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <div className="cosmic-aha">💡 {bodyInfo.aha}</div>
            {bodyInfo.key === 'carrier' ? (
              <div className="cosmic-carrier-actions">
                <button
                  className={`mini-btn ${hud?.followMouse ? 'accent' : ''}`}
                  onClick={() => {
                    playSfx('click', sound)
                    const next = !(hud?.followMouse ?? false)
                    ctrl?.setCarrierFollowMouse(next)
                    flashToast(next ? '🎯 已开启鼠标伴飞：星桥号航母实时追随你的光标' : '已退出鼠标伴飞，左键点击星海仍可指哪飞哪')
                  }}
                >
                  {hud?.followMouse ? '🎯 取消跟随' : '🎯 跟随鼠标'}
                </button>
                <button
                  className="mini-btn accent"
                  onClick={() => {
                    playSfx('beam', sound)
                    ctrl?.launchCarrierSquadron()
                    flashToast('⚡ 星桥号全甲板电磁弹射！6 架 AI 护航截击机呼啸升空')
                  }}
                >
                  ⚡ 弹射齐飞
                </button>
                <button
                  className="mini-btn"
                  onClick={async () => {
                    playSfx('warp', sound)
                    ctrl?.launchCarrierSquadron()
                    const res = await window.starbridge.assembleBridge({ launchMissing: true })
                    flashToast(`🧲 舰队全员归位：${res.summonedCount} 个在线工具已入槽`)
                  }}
                >
                  🧲 归位星桥
                </button>
              </div>
            ) : (
              <div className="cosmic-carrier-actions">
                <button
                  className="mini-btn accent"
                  onClick={() => {
                    playSfx('beam', sound)
                    ctrl?.dispatchCarrierToBody(bodyInfo.key)
                    flashToast(`🛸 已派遣星桥号航母飞赴 ${bodyInfo.name} 旁巡弋护航`)
                  }}
                >
                  🛸 派遣星桥号护航此星
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 中下：星桥轨道信标层（可一键切换纯净观星隐藏） */}
      {!pureStargaze && (
        <div className="cosmic-beacon-deck">
          <div className="cosmic-beacon-row">
            {BEACON_SLOTS.map((sid) => {
              const st = dock[sid]
              const online = Boolean(st && st.status !== 'missing')
              return (
                <button
                  key={sid}
                  className={`cosmic-beacon-pill ${online ? 'online' : ''}`}
                  title={
                    online
                      ? `${SLOT_LABELS[sid]} 已在线，点击立即进入工作区并聚焦`
                      : `${SLOT_LABELS[sid]} 待启动，点击立即拉起并吸附入位`
                  }
                  onClick={async () => {
                    playSfx('click', sound)
                    const res = await window.starbridge.activateSingleTool(sid)
                    if (!res.ok && res.error) flashToast(res.error)
                  }}
                >
                  <span className={`led ${online ? 'ok' : 'info'}`} />
                  <span>{SLOT_LABELS[sid].replace(' · 实时转写', '')}</span>
                  <span className="beacon-state">{online ? '在线' : '待启'}</span>
                </button>
              )
            })}
          </div>

          <div className="cosmic-cta-row">
            {hasActivatedDock ? (
              <>
                <button
                  className="hud-btn primary cosmic-cta-main"
                  onClick={() => {
                    playSfx('click', sound)
                    void window.starbridge.setObservatoryMode(false)
                  }}
                >
                  ↩ 0ms 返回工作区 (Esc)
                </button>
                <button
                  className="hud-btn"
                  title="重新召回并自动启动全部缺失核心工具"
                  onClick={async () => {
                    playSfx('click', sound)
                    const res = await window.starbridge.assembleBridge({ launchMissing: true })
                    flashToast(`🧲 已归位 ${res.summonedCount} 个在线工具${res.missingCount > 0 ? `，正在补齐 ${res.missingCount} 个工具...` : ''}`)
                  }}
                >
                  🧲 重新归位全舰
                </button>
              </>
            ) : (
              <>
                <button
                  className="hud-btn primary cosmic-cta-main"
                  onClick={async () => {
                    playSfx('click', sound)
                    const res = await window.starbridge.assembleBridge({ launchMissing: true })
                    flashToast(
                      res.missingCount > 0
                        ? `🧲 已吸附 ${res.summonedCount} 个在线工具，并自动拉起 ${res.missingCount} 个核心工具渐进入位...`
                        : `🧲 全部 ${res.summonedCount} 个工具已精准归位`
                    )
                  }}
                >
                  🧲 启动并归位全部工具 ({onlineCount}/{BEACON_SLOTS.length} 已在线 · Ctrl+Alt+Home)
                </button>
                {onlineCount > 0 && (
                  <button
                    className="hud-btn"
                    title="只吸附当前已经打开的软件，不自动启动未开软件"
                    onClick={async () => {
                      playSfx('click', sound)
                      const res = await window.starbridge.assembleBridge({ launchMissing: false })
                      flashToast(`🧲 已仅吸附本机已开的 ${res.summonedCount} 个工具`)
                    }}
                  >
                    仅吸已开 ({onlineCount})
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 底部：6 级无级宇宙缩放控制台 */}
      <div className="cosmic-bottom-dock">
        <div className="cosmic-slider-row">
          <span className="cosmic-end-lbl green">🔎 地球/月球</span>
          <input
            type="range"
            min={COSMIC_MIN_S}
            max={COSMIC_MAX_S}
            step={0.01}
            value={Number(currentS.toFixed(2))}
            onChange={(e) => ctrl?.setScale(parseFloat(e.target.value), true)}
            aria-label="宇宙全尺度缩放滑条（地月到银河系）"
          />
          <span className="cosmic-end-lbl gold">🌌 银河系</span>
        </div>

        <div className="cosmic-dock-footer">
          <div className="cosmic-portal-chips">
            {COSMIC_PORTALS.map((p) => (
              <button
                key={p.id}
                className={`mini-btn ${portal.id === p.id ? 'accent' : ''}`}
                onClick={() => {
                  playSfx('click', sound)
                  ctrl?.jumpToPortal(p.id)
                }}
              >
                {p.shortLabel}
              </button>
            ))}
          </div>

          <div className="cosmic-tour-controls">
            <button
              className={`mini-btn ${hud?.tourActive && hud.tourDir < 0 ? 'accent' : ''}`}
              title="从银河系全景平滑巡航放大至地球与月球"
              onClick={() => ctrl?.toggleTour(-1)}
            >
              {hud?.tourActive && hud.tourDir < 0 ? '⏸ 暂停巡航' : '🚀 银河→地月'}
            </button>
            <button
              className={`mini-btn ${hud?.tourActive && hud.tourDir > 0 ? 'accent' : ''}`}
              title="从地球月球飞升俯瞰太阳系与银河系"
              onClick={() => ctrl?.toggleTour(1)}
            >
              {hud?.tourActive && hud.tourDir > 0 ? '⏸ 暂停飞升' : '🔁 地月→银河'}
            </button>
            <button
              className={`mini-btn ${hud?.showCarrier !== false ? 'accent' : ''}`}
              title="显示或隐藏「星桥号」深空航空母舰（CVN-01）与 6 架 AI 护航截击机"
              onClick={() => {
                playSfx('click', sound)
                ctrl?.setShowCarrier(!(hud?.showCarrier ?? true))
              }}
            >
              🛸 母舰
            </button>
            <button
              className={`mini-btn ${hud?.followMouse ? 'accent' : ''}`}
              title="开启后母舰实时侧倾追随鼠标光标飞行（快捷键 F）；关闭时左键点击空域同样指哪飞哪"
              onClick={() => {
                playSfx('click', sound)
                const next = !(hud?.followMouse ?? false)
                ctrl?.setCarrierFollowMouse(next)
                flashToast(next ? '🎯 鼠标伴飞已启动：移动光标即可驾驶星桥号巡弋深空（按 F 退出）' : '已切换为点击导航：左键点哪母舰飞哪')
              }}
            >
              {hud?.followMouse ? '🎯 跟随中' : '🎯 跟随'}
            </button>
            <button
              className="mini-btn"
              title="触发星桥号双斜角甲板电磁弹射，令 6 架 AI 舰载机依次呼啸起飞"
              onClick={() => {
                playSfx('beam', sound)
                ctrl?.launchCarrierSquadron()
                flashToast('⚡ 星桥号电磁弹射启动！6 架 AI 护航截击机依次升空')
              }}
            >
              ⚡ 弹射
            </button>
            <button
              className="mini-btn"
              title="曲速引擎跃迁至下一个核心星域（伴随超空间星轨特效）"
              onClick={() => {
                playSfx('warp', sound)
                ctrl?.triggerWarpJump()
              }}
            >
              🌀 曲速
            </button>
            <button
              className={`mini-btn ${hud?.showOrbits !== false ? 'accent' : ''}`}
              onClick={() => ctrl?.setShowOrbits(!(hud?.showOrbits ?? true))}
            >
              轨道
            </button>
            <button
              className={`mini-btn ${hud?.showLabels !== false ? 'accent' : ''}`}
              onClick={() => ctrl?.setShowLabels(!(hud?.showLabels ?? true))}
            >
              标注
            </button>
            <div className="cosmic-speed-group" role="group" aria-label="时间倍速档位（暂停与 1× 至 5×）">
              {COSMIC_SPEED_STEPS.map((sp) => (
                <button
                  key={sp}
                  className={`mini-btn ${(hud?.timeSpeed ?? 1) === sp ? 'accent' : ''}`}
                  title={sp === 0 ? '暂停星体公转、自转与巡航' : `切换至 ${sp} 倍速运行`}
                  onClick={() => {
                    playSfx('click', sound)
                    ctrl?.setTimeSpeed(sp)
                  }}
                >
                  {sp === 0 ? '⏸' : `${sp}×`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="cosmic-gesture-hint">
          <span>✦ 左键点哪航母飞哪 · 拖拽 360° 旋转 · 按 F 开启鼠标实时伴飞 · 右键侦察航点 · 滚轮缩放 · 双击曲速</span>
          <span>
            {hud?.followMouse
              ? '🎯 星桥号正实时跟随你的鼠标光标...'
              : hud?.hasWaypoint
                ? '◎ 星桥号正加力飞赴目标航点...'
                : '🛸 点击航母或任意星球打开战术/百科卡'}
          </span>
        </div>
      </div>
    </div>
  )
})
