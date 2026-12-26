# 星桥 · 多工具统一工作台（OneBrain Bridge）

> **一键点火，全链路就绪——你的 AI 舰队指挥舰桥。**

**星桥（OneBrain Bridge）** 是面向个人多 AI 引擎与全知识链路的 Windows 混合停靠指挥工作台（Electron 科幻 HUD 外壳 + 原生桌面窗口零冲突磁吸停靠），同时已将所有架构规范与 Antigravity 专项技能**自包含沉淀于本目录内**，支持在手提电脑与台式机大屏之间复制即用、同水平无缝接管。

---

## 一、核心能力全景（v4.6 基线）

1. **原生窗口零冲突磁吸与一键归位**
   - **保留完整原生体验**：反重力（Antigravity）、豆包、Gemini、飞书妙记、Obsidian、GitHub Desktop 均以**原生桌面窗口**零 Owner 吸附入格——保留完整模型选择与历史会话，放大聚焦或拖出独立使用均零冲突。
   - **跨格磁吸与零空白保底**：拖近格位 `≤110 DIP` 青色双环吸附归位，拖近邻格金色双环互换；左键 **`🧲 归位星桥`**（`Ctrl+Alt+Home`）自动补齐启动缺失工具并渐进入位（右键仅吸已开工具）；弹起实窗顶部常显不遮挡的 `↩ 缩回星桥` 横幅，缩回前自动抓拍高清 PNG 快照彻底杜绝后台空白框；Obsidian 在窄格自动展示「最近 5 篇关键笔记直达卡 + `⤢ 宽窗全貌` 切换」。
2. **开机零抢屏待命 + 真实 NASA 六尺度深空宇宙 +「星桥号 CVN-01」深空航母**
   - **开机零打扰**：启动默认进入深空观景待命态（绝不自动狂弹外部软件或抢占当前桌面焦点），播放 2.2s「银河系 → 太阳系 → 地月」跃迁降落；工作中按 **`🌌 星海`**（`Ctrl+Alt+Shift+G`）0ms 暂退原生窗赏景，`Esc` 0ms 原样返回。
   - **离线 NASA 实拍球面引擎**：纯 Canvas 2D（零 WebGL、零运行时外网图源、2GB 核显双档护航），内嵌 `1024×512` NASA Blue Marble 地球昼面、柔化 MODIS 卫星云层、Black Marble 黄金城市夜灯、海洋高光、LRO 月球、火星、木星、土星贴图（见 [ATTRIBUTION.md](src/renderer/src/assets/planets/ATTRIBUTION.md)），搭配 `240px` 抗锯齿双线性球面着色器与 **`⏸ / 1× / 2× / 3× / 4× / 5×`** 六档倍速控台。
   - **可驾驶旗舰航母编队**：`480×240` 2× 超采样「星桥号 CVN-01」双体斜角超级航母 + 6 架实时映射工具在线状态的 AI 护航截击机——支持**左键点哪飞哪**、**`🎯 跟随`（快捷键 `F`）实时侧倾跟随鼠标**、**右键黄金侦察扫描波**、**`⚡ 弹射` 双跑道电磁齐飞**与**双击曲速星轨突进**。
3. **框顶 Git 同步滚动提醒 + 任务板三级自治闭环**
   - **框顶 Git 联控**：各智能体格位顶栏实时滚动关联仓库 `待COMMIT / 待PUSH / 待PULL / 待FETCH` 提醒，点击即弹零遮挡确认面板（直通 GitHub Desktop，内置公开仓敏感文件零泄露拦截）。
   - **任务板主 Agent 自治**：底栏实时滚动待办任务条（点击即弹确认卡），配合 4 大珊瑚红共享编队、STE V2 提词器与本地 Bearer 鉴权 Bridge，支持反重力总控按 **L1 全自动结案 / L2 跨引擎半自动派单 / L3 外发动作留人工确认** 闭环处理。
4. **手提小屏 × 台式机大屏自动适配**
   - **手提小屏（`<1920 DIP`）**：默认启用三合一聚焦流、磁吸窄边轨与核显省电护航；
   - **台式机大屏 / 双屏（`≥2560px`）**：自动解锁 `panorama` 全景宽幅模式，多工具宽窗同屏并排展开。

---

## 二、自包含专项目录结构（开箱全齐）

本目录内已完整收敛所有源码、离线星球资源、Antigravity 工作区规则与专项技能，**无需依赖外部散落文件**：

```text
多工具统一工作台/
├── AGENTS.md                                 # Antigravity 打开本目录自动加载的工作区全局规范与安全红线
├── .agents/
│   └── skills/                               # 随文件夹迁移的自包含专项技能库（Antigravity 自动识别）
│       ├── onebrain-bridge-dev/SKILL.md      # 专项架构研发、跨屏适配、深空/航母引擎与 CDP 真机验收技能
│       └── onebrain-bridge-dispatch/         # 总控跨引擎派单、Git 汇总与任务板 L1/L2/L3 自治闭环技能
│           ├── SKILL.md
│           └── starbridge.ps1
├── scripts/
│   ├── setup-new-pc.ps1                      # 新电脑 / 台式机一键自适应初始化脚本（自动探路径+建配置+建快捷方式）
│   ├── create-shortcuts.ps1                  # 生成桌面「星桥 OneBrain Bridge」与「飞书妙记」双快捷方式
│   └── smoke.ps1                             # 冒烟巡检脚本
├── src/
│   ├── main/                                 # Electron 主进程（Win32 磁吸 / Clash / Git / 任务板 / 鉴权 Bridge / 雷达）
│   ├── preload/ & shared/                    # IPC 预加载桥接与前后端共享 TypeScript 类型契约
│   └── renderer/src/                         # React 19 + Zustand 界面、三套主题、双伴随体、六尺度 NASA 深空与航母引擎
├── tests/                                    # 12 套 Vitest 单元测试与 M7 混沌模糊压测（48 项断言）
├── docs/                                     # 操作指引、工作流脉络图与商务标准专业术语表 (.xlsx)
├── config.example.json                       # 公开脱敏配置模板
├── config.local.<电脑名>.json                 # 【仅本机私密，Git 忽略】当前电脑软件路径、仓库与代理配置
└── .starbridge-state/                        # 【仅本机运行态，Git 忽略】布局偏好、窗口快照与任务板原子持久化
```

---

## 三、本机快速上手与日常开发命令（Windows PowerShell）

```powershell
# 1. 安装依赖
npm.cmd install

# 2. 一键初始化本机配置、同步全局派单技能、跑通单测构建并生成桌面双快捷方式
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-new-pc.ps1

# 3. 日常开发修改后的标准三联校验
npm.cmd run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run build

# 4. 启动星桥（或直接双击桌面「星桥 OneBrain Bridge」图标）
npm.cmd start
```

---

## 四、跨电脑迁移指南（从手提电脑迁移至台式机大屏）

只需 **3 步（约 2 分钟）**，即可在新台式机上获得与原电脑 **100% 一致的星桥工作台体验与 Antigravity 专项研发水准**：

### 第 1 步：把专项文件夹放到台式机工作目录
- **方式 A（整包复制，最省心）**：将整个专项文件夹连同里面的 `config.local.<原手提电脑名>.json` 一起复制到台式机的 Antigravity 工作目录（可跳过复制体积较大的 `node_modules`，由台式机重新安装更干净）。
- **方式 B（Git 拉取 + 拷配置文件）**：在台式机 `git clone` 仓库后，仅把手提电脑目录下的 `config.local.<原手提电脑名>.json` 拷入台式机该目录（以便直接继承你的子项目清单与飞书链接，无需重填）。

### 第 2 步：在台式机的 Antigravity 打开该文件夹并运行一键初始化
在台式机打开 Antigravity → `Open Folder` 选择该专项文件夹。此时 Antigravity 会**自动发现并挂载**根目录的 `AGENTS.md` 以及 `.agents/skills/` 下的 `onebrain-bridge-dev` 与 `onebrain-bridge-dispatch` 两个专项技能。

直接在台式机终端或让 Antigravity 执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-new-pc.ps1
```

该脚本会自动完成：
1. 读取随文件夹带过来的配置，结合台式机真实主机名生成专属 `config.local.<台式机名>.json`；
2. 自动扫描台式机 `C:/D:` 盘、AppData 与开始菜单，重映射 `Antigravity / 豆包 / Gemini / 飞书 / Obsidian / GitHub Desktop / Clash Verge` 的真实 `.exe` 路径与兄弟 Git 仓库路径；
3. 将 `onebrain-bridge-dispatch` 同步一份到台式机全局 `~/.agents/skills/`（让你在台式机打开其他项目窗口时也能跨窗操控星桥）；
4. 自动完成依赖检查、TypeScript 类型校验、48 项单元测试、生产构建，并在台式机桌面生成「星桥 OneBrain Bridge」与「飞书妙记」快捷方式。

### 第 3 步：台式机大屏参数微调（可选）
- 台式机 2K/4K 大屏（宽度 `≥2560px`）启动后会自动进入 **全景舰桥模式（`panorama`）**；若台式机为 `1920×1080` 希望同样开启全景多窗宽幅，可在星桥底栏切换布局或将 `config.local.<台式机名>.json` 中的 `"panoramaMinWidth"` 调为 `1920`、`"fxTier"` 设为 `"high"`。

---

## 五、演进里程碑

| 版本 | 核心交付 | 状态 |
|---|---|---|
| **P1–P3** | Electron 科幻外壳 + Win32 原生窗口零 Owner 磁吸 + Clash 英国节点优先链 + 本地 Bearer 鉴权派单 Bridge + 6 路情报雷达 + 三主题光束声效 | **已完成** |
| **v4.0–v4.3** | `Ctrl+Alt+*` 零冲突热键 + 系统托盘常驻 + 跨格磁吸互换 + METR 4 大共享编队 + STE V2 提词器 + Verlet 拓扑星图 + 图谱生长演示器 + M7 混沌压测（107/107） | **已完成** |
| **v4.4** | 单画布 6 级深空宇宙背景（银河系⇄地月）+ 开机零抢屏待命态 + 底栏滚动任务确认条 + 各框顶 Git 同步提醒与 GitHub Desktop 联控 + 缩回快照零空白 + Obsidian 窄格关键笔记卡 + 任务板 L1/L2/L3 自治 | **已完成** |
| **v4.5–v4.6** | 离线 `1024×512` 真实 NASA 星球贴图与 `240px` 抗锯齿双线性球面着色器 + `⏸ / 1×~5×` 倍速控台 + `480×240` 2× 超采样「星桥号 CVN-01」航母编队（左键直飞 / `F` 鼠标实时伴飞 / 右键侦察扫描 / 双跑道弹射）+ 自包含双技能与跨电脑一键迁移体系 | **已完成** |

---

## 六、配套文档导航

- [专项工作区规范（AGENTS.md）](AGENTS.md)
- [产品定位与核心机制（PRODUCT.md）](PRODUCT.md)
- [视觉语言与核显性能规范（DESIGN.md）](DESIGN.md)
- [安全边界与公开仓零泄露红线（SECURITY.md）](SECURITY.md)
- [操作指引与零冲突快捷键（docs/guide.md）](docs/guide.md)
- [NASA / Solar System Scope 星球贴图合规署名（ATTRIBUTION.md）](src/renderer/src/assets/planets/ATTRIBUTION.md)
- [工作流脉络图（Mermaid）](docs/workflow.mmd)
- [星桥 105 条专业术语表（Excel）](docs/星桥专业术语表.xlsx)
