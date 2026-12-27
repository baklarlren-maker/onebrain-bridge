import React, { Suspense, lazy, useState } from 'react'
import {
  SLOT_LABELS,
  WORLD_LABELS,
  type NativeSlotId,
  type ObservatoryWorld
} from '@shared/types'
import { useBridgeStore } from '../store/useBridgeStore'
import { playSfx } from '../sound'
import {
  COSMIC_BODIES,
  COSMIC_MAX_S,
  COSMIC_MIN_S,
  COSMIC_PORTALS,
  COSMIC_SPEED_STEPS
} from './cosmic/cosmicData'
import { MARS_CHAPTERS } from './cosmic/marsColonyEngine'
import { MECH_STORY_CHAPTERS } from './cosmic/mechWorldEngine'
import {
  getCosmicController,
  getMarsController,
  getMechController
} from './StarfieldBg'

const MechAvatarStage3D = lazy(() => import('./cosmic/MechAvatarStage3D'))

const BEACON_SLOTS: NativeSlotId[] = [
  'command',
  'doubao',
  'gemini',
  'obsidian',
  'githubDesktop',
  'feishuMinutes'
]

/**
 * 三大独立交互世界操控与叙事工作台（v5.0 全量内容包升级）：
 * 1. 顶部居中：世界⇄主题 1:1 双向强联动切换器（告别撞色）；
 * 2. 左上角：对应世界的科学遥测仪 / 双脑神经同步仪 / 火星地球化与天气仪；
 * 3. 右上角：高质感叙事内容包卡片（深空科学百科 & Aha 直觉锚点 / 机甲五幕双主角故事包 & 3D 模型直挂仓 / 马斯克五纪殖民编年史 & 第一性原理工程卡）；
 * 4. 中下：6 工具在线信标与一键归位条；
 * 5. 底部：实时剧情/巡航字幕横幅 + 专属操控面板。
 */
export const CosmicHudOverlay: React.FC = React.memo(() => {
  const observatoryMode = useBridgeStore((s) => s.state?.observatoryMode ?? false)
  const observatoryWorld = useBridgeStore((s) => s.state?.observatoryWorld ?? 'cosmos')
  const hasActivatedDock = useBridgeStore((s) => s.state?.hasActivatedDock ?? false)
  const mode = useBridgeStore((s) => s.state?.mode ?? 'deck')
  const deck = useBridgeStore((s) => s.state?.deck ?? 1)
  const dock = useBridgeStore((s) => s.state?.dock ?? {})
  const layout = useBridgeStore((s) => s.state?.layout)
  const sound = useBridgeStore((s) => s.state?.sound ?? true)
  const sidebarCollapsed = useBridgeStore((s) => s.state?.sidebarCollapsed ?? false)
  const hasRail = useBridgeStore((s) => Boolean(s.state?.layout.regions.sidebarRail))
  const customAvatars = useBridgeStore((s) => s.state?.customAvatars)
  const worldProgress = useBridgeStore((s) => s.state?.worldProgress)
  const effectiveFxTier = useBridgeStore((s) => s.state?.effectiveFxTier ?? 'high')
  const boardTasks = useBridgeStore((s) => s.state?.board ?? [])
  const repos = useBridgeStore((s) => s.state?.repos ?? [])
  const vaults = useBridgeStore((s) => s.state?.obsidianVaults ?? [])

  const hud = useBridgeStore((s) => s.cosmicHud)
  const mechHud = useBridgeStore((s) => s.mechHud)
  const marsHud = useBridgeStore((s) => s.marsHud)
  const pureStargaze = useBridgeStore((s) => s.pureStargaze)
  const setPureStargaze = useBridgeStore((s) => s.setPureStargaze)
  const beaconCollapsed = useBridgeStore((s) => s.beaconCollapsed)
  const setBeaconCollapsed = useBridgeStore((s) => s.setBeaconCollapsed)
  const flashToast = useBridgeStore((s) => s.flashToast)

  const [cosmosCardOpen, setCosmosCardOpen] = useState(true)
  const [mechPanelTab, setMechPanelTab] = useState<'story' | 'avatars' | 'bay'>('story')
  const [marsPanelTab, setMarsPanelTab] = useState<'chronicle' | 'facility'>('chronicle')
  const [stage3dOpen, setStage3dOpen] = useState(true)

  if (!observatoryMode || !layout) return null

  const tickerH = layout.regions.ticker?.h ?? 34
  const statusH = layout.regions.status?.h ?? 40
  const sideW = layout.regions.sidebarProjects?.w ?? layout.regions.sidebarRail?.w ?? 0
  const rightPad = Math.min(360, sideW > 0 ? sideW + 10 : 10)

  const ctrl = getCosmicController()
  const mechCtrl = getMechController()
  const marsCtrl = getMarsController()

  const currentS = hud?.s ?? 0.55
  const portal = hud?.portal ?? COSMIC_PORTALS[1]
  const activeBodyKey = hud?.selectedBody ?? portal.body
  const bodyInfo = COSMIC_BODIES[activeBodyKey] ?? COSMIC_BODIES.earth
  const onlineCount = BEACON_SLOTS.filter((sid) => dock[sid] && dock[sid]?.status !== 'missing').length
  const timeDilation = hud?.timeDilation ?? 1

  const activeMechChapter = mechHud?.chapter ?? MECH_STORY_CHAPTERS[0]
  const activeMarsChapter = marsHud?.chapter ?? MARS_CHAPTERS[0]
  const openTasksCount = boardTasks.filter((t) => t.status !== 'done').length
  const latestWorkEvent = worldProgress?.recentWorkEvents?.[0]

  const renderFlywheelBadge = (): React.ReactElement | null => {
    if (!worldProgress) return null
    return (
      <div
        className="work-flywheel-strip"
        title={
          latestWorkEvent
            ? `最近现实工作增益：${latestWorkEvent.label} (${latestWorkEvent.reward})`
            : '真实 Git 提交、任务结案、Obsidian 沉淀与本地语音/文档入库将自动永久增益三大世界'
        }
      >
        <span>
          ⚡ 永久飞轮：Git <b>{worldProgress.gitCommitsCount}</b> · 结案{' '}
          <b>{worldProgress.tasksCompletedCount}</b> · 沉淀{' '}
          <b>{worldProgress.obsidianNotesSavedCount}</b> · 点亮恒星{' '}
          <b>{worldProgress.cosmosNamedBeacons.length}</b>
        </span>
      </div>
    )
  }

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
      {/* 顶部居中：三大世界 ⇄ 三大主题 1:1 双向同步切换器 */}
      <div className="world-switcher-dock" role="tablist" aria-label="三大独立交互世界切换器">
        {(['cosmos', 'cyber-mech', 'mars-colony'] as ObservatoryWorld[]).map((w) => (
          <button
            key={w}
            type="button"
            role="tab"
            aria-selected={observatoryWorld === w}
            className={`world-switcher-tab ${observatoryWorld === w ? 'active' : ''} w-${w}`}
            onClick={() => {
              playSfx('warp', sound)
              void window.starbridge.setObservatoryWorld(w)
            }}
          >
            <span className="world-tab-title">{WORLD_LABELS[w]}</span>
            <span className="world-tab-sub">
              {w === 'cosmos'
                ? '12尺度宇宙 · 黑洞与百科'
                : w === 'cyber-mech'
                  ? '指挥官·我 × 女AI分身 · 3D舱'
                  : '马斯克五纪史诗 · 星舰沙盘'}
            </span>
          </button>
        ))}
      </div>

      {/* 左上角：三世界专属硬核遥测仪表盘 */}
      {observatoryWorld === 'cosmos' && (
        <div className="cosmic-scale-card">
          <div className="cosmic-scale-top">
            <span className="cosmic-realm">{portal.name}</span>
            {mode === 'deck' ? (
              <button
                className={`mini-btn ${hud?.followDeck ? 'accent' : ''}`}
                onClick={() => ctrl?.setFollowDeck(!(hud?.followDeck ?? true), deck)}
              >
                {hud?.followDeck ? '🔄 甲板联动' : '🔒 手动视角'}
              </button>
            ) : (
              <button
                className="mini-btn accent"
                onClick={() => {
                  playSfx('click', sound)
                  const idx = COSMIC_PORTALS.findIndex((p) => p.id === portal.id)
                  const nextP = COSMIC_PORTALS[(idx + 1) % COSMIC_PORTALS.length]
                  ctrl?.jumpToPortal(nextP.id)
                }}
              >
                ⌨ 1~9/0/-/= 瞬移
              </button>
            )}
          </div>
          <div className="cosmic-span">{hud?.spanText ?? '约 80 万公里'}</div>
          <div className="cosmic-meta">{hud?.meta ?? '10^8.9 m · 光行 2.7 秒'}</div>
          <div className="cosmic-bar-track">
            <div
              className="cosmic-bar-fill"
              style={{ width: `${Math.min(100, Math.max(2, (currentS / COSMIC_MAX_S) * 100)).toFixed(1)}%` }}
            />
          </div>
          <div className="cosmic-telemetry-row">
            <span className="cosmic-stat-pill">💎 奇点 {hud?.anomaliesCollected ?? 0}</span>
            <span className="cosmic-stat-pill violet">🕳️ 虫洞 {hud?.wormholeCount ?? 0}</span>
            {timeDilation < 0.97 ? (
              <span className="cosmic-stat-pill gold">⏱ 膨胀 {timeDilation.toFixed(2)}×</span>
            ) : (
              <span className="cosmic-stat-pill">🛸 {hud?.shipSpeedKms ?? 74} km/s</span>
            )}
          </div>
          {hud?.wormholeActive && hud.wormholePhaseText && (
            <div className="cosmic-warp-tag wormhole">{hud.wormholePhaseText}</div>
          )}
          {renderFlywheelBadge()}
        </div>
      )}

      {observatoryWorld === 'cyber-mech' && (
        <div className="cosmic-scale-card mech-card">
          <div className="cosmic-scale-top">
            <span className="cosmic-realm">
              🤖 双脑神经同步 · Lv.{mechHud?.syncLevel ?? 2}
            </span>
            <button
              className="mini-btn accent"
              title="召唤女 AI 分身释放灵枢六翼浮游炮清剿全场熵增异常体 (快捷键 E)"
              onClick={() => mechCtrl?.triggerValkyrieSwarm()}
            >
              🦋 女分身清场 (E)
            </button>
          </div>
          <div className="cosmic-span">
            指挥官·我 × 女AI分身 ({mechHud?.syncChargePct ?? 62}%)
          </div>
          <div className="cosmic-meta">
            5仓联动 ({repos.length} Git · {vaults.length} 知识库) · 视场 {(mechHud?.zoom ?? 1).toFixed(2)}×
          </div>
          <div className="cosmic-bar-track">
            <div
              className="cosmic-bar-fill"
              style={{ width: `${mechHud?.syncChargePct ?? 62}%` }}
            />
          </div>
          <div className="cosmic-telemetry-row">
            <span className="cosmic-stat-pill">🔋 晶核 {mechHud?.coresCollected ?? 0}</span>
            <span className="cosmic-stat-pill violet">👾 净熵 {mechHud?.glitchesPurged ?? 0}</span>
            <span className="cosmic-stat-pill gold">⚡ 齐射 {mechHud?.salvoCount ?? 0}</span>
          </div>
          {renderFlywheelBadge()}
        </div>
      )}

      {observatoryWorld === 'cyber-mech' && effectiveFxTier === 'high' && stage3dOpen && !pureStargaze && (
        <Suspense fallback={null}>
          <MechAvatarStage3D
            salvoCount={(mechHud?.salvoCount ?? 0) + (mechHud?.glitchesPurged ?? 0)}
            syncLevel={mechHud?.syncLevel ?? 2}
            syncChargePct={mechHud?.syncChargePct ?? 62}
            openTasksCount={openTasksCount}
            femaleAiLine={mechHud?.femaleAiLine ?? activeMechChapter.femaleAiQuote}
            worldProgress={worldProgress}
            avatarDir={customAvatars?.avatarDir}
            onTriggerSalvo={() => mechCtrl?.triggerValkyrieSwarm()}
            onOpenAvatarDir={() => {
              if (customAvatars?.avatarDir) {
                void window.starbridge.openPathExternal(customAvatars.avatarDir)
                flashToast('📂 已在资源管理器打开 3D 双角色模型直挂仓 (.starbridge-state/avatars)')
              }
            }}
          />
        </Suspense>
      )}

      {observatoryWorld === 'mars-colony' && (
        <div className="cosmic-scale-card mars-card">
          <div className="cosmic-scale-top">
            <span className="cosmic-realm">
              🚀 火星殖民 · SOL {marsHud?.sol ?? 462}
            </span>
            <button
              className="mini-btn accent"
              title="切换火星动态天气：晴朗晨曦 / 全球赤色沙尘暴 / 人工磁层极光夜 (快捷键 G)"
              onClick={() => marsCtrl?.cycleWeather()}
            >
              {marsHud?.weather === 'dust-storm' ? '🌪 沙暴中(G)' : marsHud?.weather === 'polar-aurora' ? '🌌 极光夜(G)' : '☀ 切天气(G)'}
            </button>
          </div>
          <div className="cosmic-span">
            {(marsHud?.population ?? 92_400).toLocaleString()} / 1,000,000 公民
          </div>
          <div className="cosmic-meta">
            地球化 {marsHud?.terraformingPct ?? 26}% · {marsHud?.pressureKpa ?? 10.6} kPa · {marsHud?.tempC ?? -38}°C · O₂ {marsHud?.o2Pct ?? 5.2}%
          </div>
          <div className="cosmic-bar-track">
            <div
              className="cosmic-bar-fill"
              style={{ width: `${marsHud?.terraformingPct ?? 26}%` }}
            />
          </div>
          <div className="cosmic-telemetry-row">
            <span className="cosmic-stat-pill gold">⛽ CH₄ {(marsHud?.ch4Tons ?? 24_800).toLocaleString()}t</span>
            <span className="cosmic-stat-pill">⚡ {marsHud?.powerGw ?? 5.0} GW</span>
            <span className="cosmic-stat-pill violet">🤖 {(marsHud?.optimusBots ?? 2400).toLocaleString()} 台</span>
          </div>
          {renderFlywheelBadge()}
        </div>
      )}

      {/* 右上角：高信息密度叙事内容包、角色3D直挂仓与百科卡片 */}
      <div className="cosmic-topright-stack">
        <div className="cosmic-quick-pills">
          {observatoryWorld === 'cosmos' && !cosmosCardOpen && (
            <button className="hud-btn active" onClick={() => setCosmosCardOpen(true)}>
              🔭 展开星域百科卡
            </button>
          )}
          {observatoryWorld === 'cyber-mech' && effectiveFxTier === 'high' && (
            <button
              className={`hud-btn ${stage3dOpen ? 'active' : ''}`}
              onClick={() => setStage3dOpen((v) => !v)}
            >
              {stage3dOpen ? '🧊 真3D舞台:开' : '🧊 真3D舞台:关'}
            </button>
          )}
          {observatoryWorld === 'mars-colony' && (
            <button
              className="hud-btn active"
              onClick={() => marsCtrl?.toggleLayer()}
            >
              {marsHud?.layer === 'orbital' ? '🏗️ 俯冲火星城地表 (V)' : '🌍 升至地火轨道 (V)'}
            </button>
          )}
          <button
            className={`hud-btn ${pureStargaze ? 'active' : ''}`}
            onClick={() => {
              playSfx('click', sound)
              setPureStargaze(!pureStargaze)
            }}
          >
            {pureStargaze ? '📡 显示舰桥信标' : '✨ 纯净交互'}
          </button>
          <button
            className="hud-btn"
            onClick={() => void window.starbridge.setSidebarCollapsed(!(hasRail || sidebarCollapsed))}
          >
            {hasRail || sidebarCollapsed ? '◧ 展开侧栏' : '◨ 超宽全景'}
          </button>
        </div>

        {/* 1. 深空星海：天体硬核参数 KV + 💡 空间直觉锚点 + 当前尺度观察指南 */}
        {observatoryWorld === 'cosmos' && cosmosCardOpen && bodyInfo && (
          <div className="cosmic-body-card wide-lore-card">
            <div className="cosmic-body-head">
              <div>
                <strong>{bodyInfo.name}</strong>
                <span className="cosmic-body-type">{bodyInfo.type}</span>
              </div>
              <button
                className="mini-btn"
                onClick={() => {
                  if (hud?.selectedBody) ctrl?.selectBody(null)
                  else setCosmosCardOpen(false)
                }}
              >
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
            <div className="world-guide-note">
              <b>🔭 当前星域观察指南：</b>{portal.guide}
            </div>
            {bodyInfo.key === 'carrier' ? (
              <div className="cosmic-carrier-actions">
                <button
                  className={`mini-btn ${hud?.followMouse ? 'accent' : ''}`}
                  onClick={() => ctrl?.setCarrierFollowMouse(!(hud?.followMouse ?? false))}
                >
                  {hud?.followMouse ? '🎯 取消领航' : '🎯 光标领航'}
                </button>
                <button className="mini-btn accent" onClick={() => ctrl?.fireCarrierPulse()}>
                  🔫 脉冲激光
                </button>
                <button className="mini-btn wormhole-btn" onClick={() => ctrl?.triggerBlackHoleDive(false)}>
                  🕳️ 穿越黑洞
                </button>
              </div>
            ) : bodyInfo.key === 'blackhole' ? (
              <div className="cosmic-carrier-actions">
                <button className="mini-btn wormhole-btn" onClick={() => ctrl?.triggerBlackHoleDive(false)}>
                  🕳️ 冲入事件视界 · 穿越虫洞 (B)
                </button>
              </div>
            ) : (
              <div className="cosmic-carrier-actions">
                <button
                  className="mini-btn accent"
                  onClick={() => {
                    playSfx('beam', sound)
                    ctrl?.dispatchCarrierToBody(bodyInfo.key)
                    flashToast(`🛸 已派遣星桥号曲速星舰飞赴 ${bodyInfo.name} 护航`)
                  }}
                >
                  🛸 派遣曲速星舰护航此天体
                </button>
                <button className="mini-btn wormhole-btn" onClick={() => ctrl?.triggerBlackHoleDive(false)}>
                  🕳️ 黑洞跃迁 (B)
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2. 机甲纪元：五幕双主角赛博故事包 ⇄ 3D 双角色模型 (.glb/.vrm) 直挂仓 ⇄ 机械臂遥测 */}
        {observatoryWorld === 'cyber-mech' && (
          <div className="cosmic-body-card wide-lore-card">
            <div className="story-card-tabs">
              <button
                type="button"
                className={`mini-btn ${mechPanelTab === 'story' && !mechHud?.selectedBay ? 'accent' : ''}`}
                onClick={() => {
                  mechCtrl?.selectBay(null)
                  setMechPanelTab('story')
                }}
              >
                📖 五幕故事包
              </button>
              <button
                type="button"
                className={`mini-btn ${mechPanelTab === 'avatars' && !mechHud?.selectedBay ? 'accent' : ''}`}
                onClick={() => {
                  mechCtrl?.selectBay(null)
                  setMechPanelTab('avatars')
                }}
              >
                🧊 3D双角色仓
              </button>
              <button
                type="button"
                className={`mini-btn ${mechHud?.selectedBay || mechPanelTab === 'bay' ? 'accent' : ''}`}
                onClick={() => {
                  if (!mechHud?.selectedBay) mechCtrl?.selectBay('bay-command')
                  setMechPanelTab('bay')
                }}
              >
                🦿 机械臂遥测
              </button>
            </div>

            {mechHud?.selectedBay ? (
              <>
                <div className="cosmic-body-head">
                  <div>
                    <strong>{mechHud.selectedBay.name}</strong>
                    <span className="cosmic-body-type">
                      {mechHud.selectedBay.code} · {mechHud.selectedBay.online ? '🟢 实时联机运转' : '⚪ 待机状态'}
                    </span>
                  </div>
                  <button
                    className="mini-btn"
                    onClick={() => {
                      mechCtrl?.selectBay(null)
                      setMechPanelTab('story')
                    }}
                  >
                    返回剧情
                  </button>
                </div>
                <p className="cosmic-body-desc">{mechHud.selectedBay.role}</p>
                <div className="cosmic-kv-grid">
                  <div className="cosmic-kv">
                    <span>伺服转速</span>
                    <b>{mechHud.selectedBay.rpm} RPM</b>
                  </div>
                  <div className="cosmic-kv">
                    <span>关节扭矩</span>
                    <b>{mechHud.selectedBay.torqueNm} N·m</b>
                  </div>
                  <div className="cosmic-kv">
                    <span>神经同步率</span>
                    <b>{mechHud.selectedBay.syncPct}%</b>
                  </div>
                  <div className="cosmic-kv">
                    <span>映射真实槽位</span>
                    <b>{SLOT_LABELS[mechHud.selectedBay.slot]}</b>
                  </div>
                </div>
                <div className="cosmic-carrier-actions">
                  <button
                    className="mini-btn accent"
                    onClick={() => mechCtrl?.pulseBay(mechHud.selectedBay!.id)}
                  >
                    ⚡ 脉冲充能
                  </button>
                  <button
                    className="mini-btn"
                    onClick={async () => {
                      playSfx('click', sound)
                      const res = await window.starbridge.activateSingleTool(mechHud.selectedBay!.slot)
                      if (!res.ok && res.error) flashToast(res.error)
                    }}
                  >
                    🧲 直达真实工具
                  </button>
                </div>
              </>
            ) : mechPanelTab === 'avatars' ? (
              <>
                <div className="cosmic-body-head">
                  <div>
                    <strong>🧊 我与女AI分身 · 3D模型直挂仓</strong>
                    <span className="cosmic-body-type">支持 .glb / .gltf (Draco) / .vrm 标准人形骨骼</span>
                  </div>
                </div>
                <div className="avatar-dock-grid">
                  <div className="avatar-slot-box">
                    <div className="avatar-slot-hdr">
                      <span>🧑‍🚀 指挥官 · 我</span>
                      <b>{customAvatars?.commanderModel ? '🟢 3D已就绪' : '✨ 2.5D破晓态'}</b>
                    </div>
                    <div className="avatar-slot-meta">
                      {customAvatars?.commanderModel
                        ? `已识别：${customAvatars.commanderModel}`
                        : '待放入 commander_me.glb（建模完工拖入即自动识别）'}
                    </div>
                  </div>
                  <div className="avatar-slot-box female">
                    <div className="avatar-slot-hdr">
                      <span>🤖 女 AI 机器人分身</span>
                      <b>{customAvatars?.femaleAiModel ? '🟢 3D已就绪' : '✨ 2.5D女武神态'}</b>
                    </div>
                    <div className="avatar-slot-meta">
                      {customAvatars?.femaleAiModel
                        ? `已识别：${customAvatars.femaleAiModel}`
                        : '待放入 valkyrie_ai.vrm / .glb（支持六翼浮游炮与口型扩展）'}
                    </div>
                  </div>
                </div>
                <div className="cosmic-aha">
                  💡 <b>本地 RTX 5070 Ti 建模提速组合：</b>用 `mcp-for-blender` + `TRELLIS / TripoSG` 生成白模精修后，以 Draco 压缩导出 `.glb` 或 `UniVRM` 导出 `.vrm`。
                </div>
                <div className="cosmic-carrier-actions">
                  <button
                    className="mini-btn accent"
                    onClick={() => {
                      if (customAvatars?.avatarDir) {
                        void window.starbridge.openPathExternal(customAvatars.avatarDir)
                        flashToast('📂 已在资源管理器打开 3D 双角色模型直挂仓 (.starbridge-state/avatars)')
                      }
                    }}
                  >
                    📂 打开 3D 模型直挂目录
                  </button>
                  <button
                    className="mini-btn"
                    onClick={() => mechCtrl?.triggerValkyrieSwarm()}
                  >
                    🦋 预览双人连携
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="chapter-pills-row">
                  {MECH_STORY_CHAPTERS.map((ch) => (
                    <button
                      key={ch.index}
                      type="button"
                      className={`mini-btn ${activeMechChapter.index === ch.index ? 'accent' : ''}`}
                      onClick={() => mechCtrl?.selectChapter(ch.index)}
                    >
                      幕{ch.index + 1}
                    </button>
                  ))}
                </div>
                <div className="cosmic-body-head">
                  <div>
                    <strong>{activeMechChapter.title}</strong>
                    <span className="cosmic-body-type">{activeMechChapter.act}</span>
                  </div>
                </div>
                <p className="cosmic-body-desc">{activeMechChapter.story}</p>
                <div className="world-guide-note">
                  <b>🧑‍🚀 {activeMechChapter.commanderRole}</b>
                </div>
                <div className="cosmic-aha">{activeMechChapter.femaleAiQuote}</div>
                <div className="world-buff-tag">⚡ {activeMechChapter.workBuff}</div>
              </>
            )}
          </div>
        )}

        {/* 3. 火星殖民：五纪马斯克殖民编年史 ⇄ 6 大工程设施硬核参数与第一性原理洞察卡 */}
        {observatoryWorld === 'mars-colony' && (
          <div className="cosmic-body-card wide-lore-card">
            <div className="story-card-tabs">
              <button
                type="button"
                className={`mini-btn ${marsPanelTab === 'chronicle' ? 'accent' : ''}`}
                onClick={() => setMarsPanelTab('chronicle')}
              >
                📜 五纪殖民史诗
              </button>
              <button
                type="button"
                className={`mini-btn ${marsPanelTab === 'facility' ? 'accent' : ''}`}
                onClick={() => {
                  if (!marsHud?.selectedFacility) marsCtrl?.selectFacility('starbase-tower')
                  setMarsPanelTab('facility')
                }}
              >
                🏗️ 第一性原理设施 ({marsHud?.selectedFacility?.code ?? 'PAD-01'})
              </button>
            </div>

            {marsPanelTab === 'facility' && marsHud?.selectedFacility ? (
              <>
                <div className="cosmic-body-head">
                  <div>
                    <strong>
                      {marsHud.selectedFacility.name} (Lv.{marsHud.selectedFacility.level}/{marsHud.selectedFacility.maxLevel})
                    </strong>
                    <span className="cosmic-body-type">
                      {marsHud.selectedFacility.code} · {marsHud.selectedFacility.category}
                    </span>
                  </div>
                </div>
                <p className="cosmic-body-desc">{marsHud.selectedFacility.desc}</p>
                <div className="cosmic-kv-grid">
                  {marsHud.selectedFacility.kv.map(([k, v]) => (
                    <div key={k} className="cosmic-kv">
                      <span>{k}</span>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
                <div className="cosmic-aha">💡 {marsHud.selectedFacility.aha}</div>
                <div className="cosmic-carrier-actions">
                  <button
                    className="mini-btn accent"
                    onClick={() => marsCtrl?.upgradeFacility(marsHud.selectedFacility!.id)}
                  >
                    {marsHud.selectedFacility.level < marsHud.selectedFacility.maxLevel
                      ? `🏗️ 扩建至 Lv.${marsHud.selectedFacility.level + 1}`
                      : '⚡ 第一性原理极限超频'}
                  </button>
                  <button className="mini-btn" onClick={() => marsCtrl?.triggerStarshipAction()}>
                    🔥 星舰起降 (Space)
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="chapter-pills-row">
                  {MARS_CHAPTERS.map((ch) => (
                    <button
                      key={ch.index}
                      type="button"
                      className={`mini-btn ${activeMarsChapter.index === ch.index ? 'accent' : ''}`}
                      onClick={() => marsCtrl?.selectChapter(ch.index)}
                    >
                      第{['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'][ch.index]}纪
                    </button>
                  ))}
                </div>
                <div className="cosmic-body-head">
                  <div>
                    <strong>{activeMarsChapter.title}</strong>
                    <span className="cosmic-body-type">
                      {activeMarsChapter.era} · {activeMarsChapter.solRange}
                    </span>
                  </div>
                </div>
                <p className="cosmic-body-desc">{activeMarsChapter.story}</p>
                <div className="cosmic-aha">🚀 {activeMarsChapter.muskPrinciple}</div>
                <div className="world-guide-note">🪐 {activeMarsChapter.scifiRef}</div>
                <div className="cosmic-carrier-actions">
                  <button
                    className="mini-btn accent"
                    onClick={() => marsCtrl?.advanceTerraformingMilestone()}
                  >
                    🌱 推进地球化里程碑 (T)
                  </button>
                  <button
                    className="mini-btn"
                    onClick={() => marsCtrl?.cycleWeather()}
                  >
                    🌪 沙尘暴/极光演练 (G)
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* 中下：三世界通用 6 工具在线信标与一键归位条 */}
      {!pureStargaze && (
        <div className={`cosmic-beacon-deck compact ${beaconCollapsed ? 'collapsed' : ''}`}>
          {beaconCollapsed ? (
            <button
              className="cosmic-beacon-collapsed-pill"
              onClick={() => {
                playSfx('click', sound)
                setBeaconCollapsed(false)
              }}
            >
              <span>🛰 舰桥信标 ({onlineCount}/{BEACON_SLOTS.length} 在线)</span>
              <span>▴ 展开</span>
            </button>
          ) : (
            <div className="cosmic-beacon-single-bar">
              {BEACON_SLOTS.map((sid) => {
                const st = dock[sid]
                const online = Boolean(st && st.status !== 'missing')
                return (
                  <button
                    key={sid}
                    className={`cosmic-beacon-pill ${online ? 'online' : ''}`}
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

              <span className="cosmic-beacon-divider" aria-hidden="true" />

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
                    className="mini-btn"
                    onClick={async () => {
                      playSfx('click', sound)
                      const res = await window.starbridge.assembleBridge({ launchMissing: true })
                      flashToast(`🧲 已归位 ${res.summonedCount} 个在线工具`)
                    }}
                  >
                    🧲 重归位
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
                          ? `🧲 已吸附 ${res.summonedCount} 个在线工具，并自动拉起 ${res.missingCount} 个核心工具...`
                          : `🧲 全部 ${res.summonedCount} 个工具已精准归位`
                      )
                    }}
                  >
                    🧲 启动并归位全部工具 ({onlineCount}/{BEACON_SLOTS.length} 在线)
                  </button>
                  {onlineCount > 0 && (
                    <button
                      className="mini-btn"
                      onClick={async () => {
                        playSfx('click', sound)
                        const res = await window.starbridge.assembleBridge({ launchMissing: false })
                        flashToast(`🧲 已仅吸附本机已开的 ${res.summonedCount} 个工具`)
                      }}
                    >
                      仅吸已开({onlineCount})
                    </button>
                  )}
                </>
              )}

              <button
                className="cosmic-beacon-fold-btn"
                onClick={() => {
                  playSfx('click', sound)
                  setBeaconCollapsed(true)
                }}
              >
                ▾
              </button>
            </div>
          )}
        </div>
      )}

      {/* 底部：实时剧情/科学巡航字幕横幅 + 专属可玩操控台 */}
      {observatoryWorld === 'cosmos' && (
        <div className="cosmic-bottom-dock">
          <div className="world-story-banner">
            🌌 <b>{portal.name}：</b>{portal.guide}
          </div>
          <div className="cosmic-slider-row">
            <span className="cosmic-end-lbl green">🔎 极光近轨</span>
            <input
              type="range"
              min={COSMIC_MIN_S}
              max={COSMIC_MAX_S}
              step={0.01}
              value={Number(currentS.toFixed(2))}
              onChange={(e) => ctrl?.setScale(parseFloat(e.target.value), true)}
              aria-label="宇宙 12 尺度无级缩放滑条"
            />
            <span className="cosmic-end-lbl gold">🌐 930亿光年宇宙网</span>
          </div>

          <div className="cosmic-dock-footer">
            <div className="cosmic-portal-chips">
              {COSMIC_PORTALS.map((p) => (
                <button
                  key={p.id}
                  className={`mini-btn ${portal.id === p.id ? 'accent' : ''} ${p.id === 'black-hole' ? 'bh-chip' : ''}`}
                  title={`${p.name} · ${p.sub}`}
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
                className={`mini-btn wormhole-btn ${hud?.wormholeActive ? 'accent' : ''}`}
                onClick={() => ctrl?.triggerBlackHoleDive(false)}
              >
                🕳️ 穿越黑洞
              </button>
              <button
                className={`mini-btn ${hud?.tourActive && hud.tourDir < 0 ? 'accent' : ''}`}
                onClick={() => ctrl?.toggleTour(-1)}
              >
                {hud?.tourActive && hud.tourDir < 0 ? '⏸ 暂停俯冲' : '🚀 宇宙网→近轨'}
              </button>
              <button
                className={`mini-btn ${hud?.tourActive && hud.tourDir > 0 ? 'accent' : ''}`}
                onClick={() => ctrl?.toggleTour(1)}
              >
                {hud?.tourActive && hud.tourDir > 0 ? '⏸ 暂停飞升' : '🔁 近轨→宇宙网'}
              </button>
              <button
                className={`mini-btn ${hud?.followMouse ? 'accent' : ''}`}
                onClick={() => ctrl?.setCarrierFollowMouse(!(hud?.followMouse ?? false))}
              >
                {hud?.followMouse ? '🎯 领航中' : '🎯 跟随'}
              </button>
              <button className="mini-btn" onClick={() => ctrl?.fireCarrierPulse()}>
                🔫 脉冲
              </button>
              <button
                className="mini-btn"
                onClick={() => {
                  playSfx('warp', sound)
                  ctrl?.triggerWarpJump()
                }}
              >
                🌀 曲速
              </button>
              <div className="cosmic-speed-group" role="group">
                {COSMIC_SPEED_STEPS.map((sp) => (
                  <button
                    key={sp}
                    className={`mini-btn ${(hud?.timeSpeed ?? 1) === sp ? 'accent' : ''}`}
                    onClick={() => ctrl?.setTimeSpeed(sp)}
                  >
                    {sp === 0 ? '⏸' : `${sp}×`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="cosmic-gesture-hint">
            <span>✦ WASD 手驾星舰 · Space 脉冲采奇点 · Shift 加力 · B 穿越黑洞 · F 光标领航 · 滚轮跨越 12 尺度</span>
            <span>🛸 点击任意行星、黑洞或曲速星舰实时切换右侧天体物理百科与空间直觉锚点</span>
          </div>
        </div>
      )}

      {observatoryWorld === 'cyber-mech' && (
        <div className="cosmic-bottom-dock">
          <div className="world-story-banner mech">
            🤖 <b>女 AI 分身 [AURA-02]：</b>{mechHud?.femaleAiLine ?? activeMechChapter.femaleAiQuote}
          </div>
          <div className="cosmic-dock-footer">
            <div className="cosmic-portal-chips">
              {(mechHud?.bays ?? []).map((b) => (
                <button
                  key={b.id}
                  className={`mini-btn ${mechHud?.selectedBay?.id === b.id ? 'accent' : ''}`}
                  onClick={() => {
                    playSfx('click', sound)
                    setMechPanelTab('bay')
                    mechCtrl?.selectBay(b.id)
                    mechCtrl?.pulseBay(b.id)
                  }}
                >
                  {b.online ? '🟢' : '⚪'} {b.code} {b.name.split(' · ')[0]}
                </button>
              ))}
            </div>
            <div className="cosmic-tour-controls">
              <button
                className="mini-btn accent"
                onClick={() => mechCtrl?.fireCalibrationLaser()}
              >
                🔫 双人合击光矛 (Space)
              </button>
              <button
                className="mini-btn accent"
                onClick={() => mechCtrl?.triggerValkyrieSwarm()}
              >
                🦋 女分身六翼清场 (E)
              </button>
              <button
                className="mini-btn accent"
                onClick={() => mechCtrl?.triggerOverclockSalvo()}
              >
                ⚡ 八路超频齐射 (O)
              </button>
              <button
                className={`mini-btn ${mechHud?.followMouse ? 'accent' : ''}`}
                onClick={() => mechCtrl?.setFollowMouse(!(mechHud?.followMouse ?? false))}
              >
                {mechHud?.followMouse ? '🎯 领航中 (F)' : '🎯 光标领航 (F)'}
              </button>
            </div>
          </div>
          <div className="cosmic-gesture-hint">
            <span>
              ✦ WASD 操控「指挥官·我 (CMD-PRIME)」，「女 AI 分身 (AURA-02)」自动神经同步伴飞 · Space 双人合击光矛 · E 女分身六翼清剿熵增体 · O 八路齐射
            </span>
            <span>🧊 右上可切「五幕赛博故事包」或打开 `.starbridge-state/avatars` 直挂你的真 3D 建模角色</span>
          </div>
        </div>
      )}

      {observatoryWorld === 'mars-colony' && (
        <div className="cosmic-bottom-dock">
          <div className="world-story-banner mars">
            🚀 <b>{activeMarsChapter.era}《{activeMarsChapter.title}》：</b>{activeMarsChapter.story}
          </div>
          <div className="cosmic-dock-footer">
            <div className="cosmic-portal-chips">
              <button
                className={`mini-btn ${marsHud?.layer === 'orbital' ? 'accent' : ''}`}
                onClick={() => marsCtrl?.setLayer('orbital')}
              >
                🌍 地火霍曼轨道
              </button>
              <button
                className={`mini-btn ${marsHud?.layer === 'surface' ? 'accent' : ''}`}
                onClick={() => marsCtrl?.setLayer('surface')}
              >
                🏗️ 阿卡迪亚星舰城
              </button>
              {(marsHud?.facilities ?? []).map((f) => (
                <button
                  key={f.id}
                  className={`mini-btn ${marsHud?.selectedFacility?.id === f.id && marsPanelTab === 'facility' ? 'accent' : ''}`}
                  onClick={() => {
                    playSfx('click', sound)
                    setMarsPanelTab('facility')
                    marsCtrl?.setLayer('surface')
                    marsCtrl?.selectFacility(f.id)
                  }}
                >
                  {f.code} {f.name.split(' · ')[1]?.slice(0, 5) ?? f.name.slice(0, 5)} Lv.{f.level}
                </button>
              ))}
            </div>
            <div className="cosmic-tour-controls">
              <button
                className="mini-btn accent"
                onClick={() => marsCtrl?.triggerStarshipAction()}
              >
                {marsHud?.layer === 'orbital'
                  ? '🚀 百舰窗口齐发 (Space)'
                  : '🥢 星舰着陆 & 筷子捕获 (Space)'}
              </button>
              <button
                className="mini-btn"
                onClick={() => {
                  setMarsPanelTab('facility')
                  marsCtrl?.upgradeFacility()
                }}
              >
                🏗️ 扩建当前设施
              </button>
              <button
                className="mini-btn"
                onClick={() => marsCtrl?.cycleWeather()}
              >
                🌪 沙暴/极光 (G)
              </button>
              <button
                className="mini-btn accent"
                onClick={() => marsCtrl?.advanceTerraformingMilestone()}
              >
                🌱 推进地球化 (T)
              </button>
            </div>
          </div>
          <div className="cosmic-gesture-hint">
            <span>
              ✦ Space 实操 SpaceX Starship 猛禽蓝焰反推着陆与筷子塔夹取 · WASD 驾驶 Cybertruck 采水冰与抢修沙暴信标 · G 切换沙尘暴/极光 · V 切轨道/地表
            </span>
            <span>🚀 右上可自由检阅「五纪殖民史诗（马斯克五步法 & 硬科幻）」与 6 大工程设施硬核参数</span>
          </div>
        </div>
      )}
    </div>
  )
})
