# 星桥 · 多工具统一工作台（OneBrain Bridge）专项工作区规范 (AGENTS.md)

本目录为 **【星桥 · 多工具统一工作台（OneBrain Bridge）】** 的唯一自包含专项工程目录。任何电脑上的 Antigravity 打开本目录时，必须严格遵守以下工作区规范，保持与原开发机完全一致的交付水准、目录契约与安全红线。

---

## 1. 专项边界与存储契约（严禁跨项目串味）

- **项目严格隔离**：本工作区仅服务于「星桥 · OneBrain Bridge」桌面端混合停靠工作台及其配套插件/脚本。严禁混入任何其他无关项目的术语、业务逻辑或文件。
- **固定目录归档（所有产物不出本专项文件夹）**：
  - `src/main/`：Electron 主进程（Win32/koffi 零 Owner 跨格磁吸引擎、Clash 代理联动、Git Porcelain v2 扫描与操作、5 状态任务板、本地 Bearer 鉴权环回 Bridge、情报雷达）。
  - `src/preload/` & `src/shared/`：IPC 安全桥接契约与前后端共享 TypeScript 类型（改接口必先改 `src/shared/types.ts`）。
  - `src/renderer/src/`：React 19 + Zustand HUD 界面、三套主题、双光标伴随体，以及 `components/cosmic/` 纯 Canvas 2D 六尺度深空引擎（`1024×512` 离线 NASA 星球球面着色器 + `480×240` 2× 超采样「星桥号 CVN-01」深空航母编队）。
  - `.agents/skills/`：**随项目走的自包含 Antigravity 专项技能库**（`onebrain-bridge-dev` 专项研发技能 + `onebrain-bridge-dispatch` 总控派单与任务板三级自治技能）。新电脑打开本工作区即可被 Antigravity 自动识别加载。
  - `scripts/`：跨机一键初始化（`setup-new-pc.ps1`）、桌面快捷方式生成（`create-shortcuts.ps1`）、冒烟巡检与术语表脚本。
  - `docs/`：操作手册、架构脉络图与商务标准 `.xlsx` 专业术语表。
  - `config.local.<COMPUTERNAME>.json` & `.starbridge-state/`：**仅限本机私密配置与运行时持久化状态**（已由 `.gitignore` 严格忽略，跨机复制后通过 `scripts/setup-new-pc.ps1` 自动适配新电脑主机名与软件路径）。

---

## 2. 公开仓库零敏感泄露红线（ZERO LEAKS）

本仓库同步关联公开 MIT 仓库（`onebrain-bridge`）。在执行任何 `git add` / `git commit` / `git push` 之前，**必须对所有待提交文本文件执行零泄露扫描**，严禁入库以下任何内容：
1. 本机主机名（如 `LAPTOP-*`、`DESKTOP-*`）或 Windows 个人用户名路径；
2. 任何私人子项目名称、私有仓库路径或个人飞书租户域名（`*.feishu.cn` 真实租户前缀）；
3. 代理控制器密钥、Bearer Token、`config.local*.json` 或 `.starbridge-state/*`。

---

## 3. Windows 环境、命令与性能红线

- **Shell 语法**：Windows PowerShell 5.1 环境下严禁使用 `&&` 或 `||` 拼接命令，统一使用 `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`，Node 包管理器统一调用 `npm.cmd`。
- **Python 调用**：严禁裸调系统商店空壳 `python`，统一使用 `uv run --python 3.12 --with <依赖> python ...`。
- **显卡与多屏自适应纪律**：
  - **轻薄本 / 2GB 核显保护**：宇宙背景与特效坚持**纯 Canvas 2D + 离线预烘焙贴图/查找表（零 WebGL、零运行时外网图源）**；工作态自动降载至 `0.5×` 半分辨率 `20fps`、失焦 `0% GPU` 停帧；深空观景态 `40fps`。
  - **手提小屏 vs 台式机大屏自适应**：手提屏（`<1920 DIP`）默认启用三合一聚焦流与磁吸窄边轨，保障 Obsidian `≥540×240 DIP` 可读底线与窄格关键笔记卡；台式机 2K/4K 大屏或双屏（`≥2560px`）自动解锁 `panorama` 全景宽幅并排多格位满血实窗布局。

---

## 4. 代码交付与真机验收标准

- **表达与代码完整性**：默认使用简洁、结论先行、高信息密度的简体中文（专业术语与命令保留英文）；严禁任何 `TODO`、`其余略` 或占位符偷懒。
- **四步必检闭环**：每次功能或 UI 改动交付前，必须依次通过：
  1. `npm.cmd run typecheck`（`tsconfig.node.json` 与 `tsconfig.web.json` 零报错；被 `tests/` 引用的文件严禁用 `@shared/*` 别名，须用相对路径）；
  2. `npm.cmd test`（Vitest 全量单测与 M7 混沌模糊测试 100% 全绿）；
  3. `npm.cmd run build`（`electron-vite` 主进程、预加载与渲染进程生产构建通过）；
  4. **真机实操与离屏高清截图核验**：通过 Chromium CDP `Page.captureScreenshot` 实测点击、拖拽、缩放、弹窗层级与快捷键，确认 `0 consoleErrors / 0 pageErrors` 且视觉无挤压、无遮挡后再提交。
