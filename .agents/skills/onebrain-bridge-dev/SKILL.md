---
name: onebrain-bridge-dev
description: "星桥·多工具统一工作台（OneBrain Bridge）专项架构研发、跨屏UI精雕、深空宇宙/航母引擎升级与真机验收技能。当在本项目工作区开发新功能、优化原生窗口磁吸停靠、调整手提小屏与台式机大屏自适应布局、升级深空星球/航母交互或执行发布前真机排雷验收时激活。"
---

# 星桥 · OneBrain Bridge 专项研发与真机验收技能（v4.6 基线）

本技能沉淀了【星桥 · 多工具统一工作台】截至 v4.6 的完整工程架构、核心避坑经验、台式机/手提跨屏适配机制与自动化真机排雷标准。在新电脑（如台式机）打开本专项文件夹后，加载本技能即可无缝延续完全一致的研发水准。

---

## 一、核心架构图谱与关键模块职责

1. **主进程混合停靠与系统编排（`src/main/`）**
   - `index.ts`：应用生命周期、全局零冲突热键（`Ctrl+Alt+*`，严禁抢占 `Ctrl+Alt+S` 等常用办公热键；紧急唤回统一用 `Ctrl+Alt+End` / `Ctrl+Alt+Home` / `Ctrl+Alt+Space` / `Ctrl+Alt+Shift+G`）、系统托盘与开机冷启动待命态（`observatoryMode = true`，开机零弹窗、零自动抢屏）。
   - **关键防回弹守卫**：在 `observatoryMode === true` 期间，`scheduleZGuard` 必须直接跳过 `ensureBridgeZOrder()` 并清理 `focusRaiseTimer`，绝不允许后台定时器把已暂退的外部原生窗口重新拉回顶层。
   - `dock/engine.ts` & `dock/win32.ts`：基于 `koffi` 的 Win32 零 Owner 窗口吸附、跨格位磁吸互换（`≤110 DIP` 双环预览）、`🧲 归位星桥`（左键自动拉起缺失工具并渐进吸附，右键仅吸已开工具）、弹起实窗顶部永不遮挡的 `↩ 缩回星桥` 横幅（`y >= topBar + 38`），以及缩回前 1 帧 `desktopCapturer` 高清 PNG 快照保底（彻底消除 Chromium 后台停绘导致的空白框）。
   - `obsidian.ts`：扫描当前 Obsidian 库最近修改的 5 篇关键 `.md` 笔记；当 Obsidian 处于 `<540px` 三并排窄槽时，自动跳过 DWM 白底缩略图注册，改显「最近关键笔记直达卡 + `⤢ 宽窗全貌` 切换」。
   - `git/status.ts`：统一传入 `-c core.quotePath=false` 保证中文文件名原样 UTF-8 输出，支撑各智能体框顶栏滚动的 `COMMIT / PUSH / PULL / FETCH` 提醒与公开仓敏感文件提交拦截。
   - `board.ts` & `dispatch/bridge.ts`：5 状态共享任务板（120s 防刷屏去重）+ 本地随机端口 Bearer Token 鉴权 HTTP Bridge（描述符动态写入 `%LOCALAPPDATA%\OneBrainBridge\bridge.json`）。

2. **单画布六尺度深空宇宙 + NASA 写实星球 + CVN-01 旗舰航母（`src/renderer/src/components/cosmic/`）**
   - `cosmicData.ts`：6 级连续对数尺度（`0.0` 近地特写 ↔ `0.45` 地月 ↔ `1.45` 太阳 ↔ `2.65` 内太阳系 ↔ `3.90` 外太阳系 ↔ `4.95` 近邻 12 颗真实恒星 ↔ `5.85` 银河系 4 旋臂 & 人马座 A*）、`COSMIC_SPEED_STEPS = [0, 1, 2, 3, 4, 5]` 倍速档位与天体/航母百科字典。**注意**：此文件被 `tests/cosmic.test.ts` 直接引用，顶部类型导入必须保持相对路径 `../../../../shared/types`。
   - `planetTextures.ts`：离线打包 `src/renderer/src/assets/planets/*.jpg` 的 8 张 `1024×512` 真实 NASA / Solar System Scope 等距柱状贴图（含地球昼面、一次性 3×3 高斯柔化 MODIS 云层、Black Marble 暗面黄金城市夜灯、海洋高光遮罩、LRO 月球、火星、木星、土星），配合 `240×240` 特写（带水平双线性插值与亚像素抗锯齿边缘）+ `96×96` 远景双档预计算球面查找表与 `toneSoft()` 电影级柔光映射，零 WebGL 单帧 `<0.7ms`。
   - `carrierFleet.ts`：`480×240` 2× 超采样离屏预烘焙双体斜角超级航母「星桥号 CVN-01」（双电磁弹射槽、`-13°` 斜角拦阻跑道、暖光机库、三升降机、三层雷达舰岛、四角近防炮塔、四联马赫冲击钻离子尾焰、转向侧倾 Banking Roll、暗色半透明遥测铭牌）+ 6 架实时映射 6 大工具在线状态的前掠翼 AI 护航截击机。
   - **鼠标全直觉交互契约**（`cosmicEngine.ts` + `StarfieldBg.tsx`）：
     - 画布 `pointerdown` 必须记录 `downOnCanvas = true`，防止点击 HUD 按钮的 `pointerup` 冒泡误触画布航点；
     - 左键单击空域（位移 `<6px`）：指哪飞哪（锁定青色 `◎ 目标航点`）；左键拖拽（`≥6px`）：360° 旋转宇宙，绝不误触航点；
     - `🎯 跟随` 按钮或快捷键 `F`：母舰与护航机实时侧倾追随光标（此时左键空域触发加力脉冲而不退出跟随）；
     - 右键空域：黄金侦察航点 + 雷达扩散扫描波；双击天体/深空或点 `🌀 曲速`：径向曲速星轨流光跃迁。
   - **三维投影居中法则**：右侧栏展开时，所有 `proj3()` 与 `drawOrbit3D()` 必须统一使用 `usableW = W - (interactive ? rightInset : 0)`，严禁混用 `this.W` 导致轨道与星球错位。

3. **Z-Index 严格分层阶梯（修改样式时严禁破坏）**
   - `StarfieldBg`（工作态）= `0`
   - `SlotGrid` = `5`
   - `StarfieldBg.interactive`（深空观景/待命态）= `6`
   - `CosmicHudOverlay` = `8`（外层 `pointer-events: none`，仅卡片/控台 `auto`；右侧退让 `rightPad = Math.min(360, sideW + 10)`，严禁用 `window.innerWidth - sideLeft` 反算防瞬时挤压）
   - `RightSidebar` = `9`
   - `TopTickerBar` / `StatusBar` = `10`
   - `edge-rail-strip` = `12`
   - `popout-return-banner` = `25`
   - 各类模态确认框（`GitActionModal` / `TaskConfirmPopover` / `SettingsModal` / `BridgeDemoPlayer`）= `45`
   - `AstronautCursor` = `99`

---

## 二、手提小屏 vs 台式机大屏跨机适配要点

- **手提电脑（如 1536×912 @ 200% DPI）**：默认 `standard/compact` 聚焦流布局，右侧栏支持一键收折为 `22px` 磁吸边轨（`◨ 超宽全景`），核显在重负载时自动按 `FxTier` 降级保护。
- **台式机大屏（2K 2560×1440 / 4K 3840×2160 / 双屏）**：
  - `layout.ts` 在宽度 `≥ config.ui.panoramaMinWidth`（默认 `2560`）时自动切换至 **`panorama` 全景舰桥模式**，支持多原生工具并排 1:1 宽窗同屏展开；
  - 若台式机配备独立显卡或高刷大屏，可在 `config.local.<台式机名>.json` 或「⚙ 配置」中将 `ui.fxTier` 设为 `"high"`、`ui.modeOverride` 保持 `"auto"` 或强制 `"panorama"`。
- **新机器首次落地**：优先运行 `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-new-pc.ps1`，自动探测新电脑上的软件安装路径生成 `config.local.<COMPUTERNAME>.json`、安装依赖、同步全局派单技能并创建桌面快捷方式。

---

## 三、开发改动后的标准验证与排雷 SOP

1. **静态与单测闭环**：
   ```powershell
   npm.cmd run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm.cmd test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm.cmd run build
   ```
2. **无打扰 CDP 真机离屏截屏与交互排雷**：
   - 使用 `--remote-debugging-port=9232` 启动构建产物，通过 WebSocket 连接 CDP，开启 `Emulation.setFocusEmulationEnabled({ enabled: true })` 与 `Page.captureScreenshot`（不抢占用户当前前景窗口）；
   - 监听 `Runtime.exceptionThrown` 与 `Runtime.consoleAPICalled(error)`，确保 `pageErrors === 0` 且 `consoleErrors === 0`（键盘监听中访问 DOM 方法务必先做 `e.target instanceof Element` 校验）；
   - 用 `read_file` 高分辨率逐张目视检查截图（排查按钮折行、文字重叠、过曝、白框或错位）。
3. **提交前公开仓零泄露扫描**：
   ```powershell
   $files = git status --porcelain | ForEach-Object { $_.Substring(3).Trim() } | Where-Object { $_ -match '\.(ts|tsx|css|json|md|ps1|bat|html|d\.ts)$' }
   Select-String -Path $files -Pattern 'LAPTOP-|DESKTOP-|feishu\.cn/(?!wiki|minutes/home)|config\.local\.' -CaseSensitive:$false
   ```
   确认零私密匹配后再提交推送，并重启桌面快捷方式更新运行实例。
