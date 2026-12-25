# 星桥 · 多工具统一工作台（OneBrain Bridge）

> **一键点火，全链路就绪——你的 AI 舰队指挥舰桥。**

**星桥（OneBrain Bridge）** 是面向个人多 AI 引擎与全知识链路的 Windows 混合停靠指挥工作台（Electron 科幻 HUD 外壳 + 原生桌面窗口零冲突吸附）。

- **保留原生体验**：反重力（Antigravity）、豆包、Gemini、飞书妙记、Obsidian、GitHub Desktop 全部以**原生桌面窗口**零 Owner 吸附进格位——保留完整模型切换与聊天记录，自由全屏放大或拖出独立使用均零冲突。
- **跨格位磁吸与系统托盘**：拖近自家格位 `≤110 DIP` 青色双环归位，拖近相邻格位金色双环**互换格位**，拖远自动自由脱壳；点 `✕` 收进系统托盘不杀原生进程，`Ctrl+Alt+Space` 0.1s 唤回。
- **METR 编队协同 + STE V2 内置提词器**：4 大珊瑚红共享编队一键触发 + 5 状态共享任务板 + `M1`–`M8` 模板与模糊废词实时检出替换 + 交互式 Verlet 力导向拓扑星图 + 「🔇 降噪池」。
- **1+2 航天精密视觉与双风格伴随体**：深空舰桥（星轨行星）/ 全息蓝图（双层 CAD 网格 + 实时 DIP 坐标）/ 火星基地（拉丝暗铁）三套完整主题，搭配「🧑‍🚀 分体关节太空步 EVA 宇航员」与「🤖 矢量追踪战术机器人」双风格光标伴飞（严守 0ms 原生指针与 2GB 核显红线）。
- **安全与多设备隔离**：所有本机路径、代理密钥、仓库目录与租户链接均保存在 `.gitignore` 忽略的 `config.local.<电脑名>.json` 与 `.starbridge-state/`，公开仓库零泄露。

---

## 系统架构

```mermaid
flowchart LR
  D1["桌面图标 / 系统托盘：星桥"] --> M["Electron 主进程（IPC / Shortcuts / Tray）"]
  D2["桌面图标：飞书妙记"] --> FS["飞书原生窗口 / 妙记主页"]
  M --> DK["Win32 零 Owner 跨格磁吸引擎 (koffi)"]
  M --> VPN["Clash Verge 代理控制 UK2→UK1"]
  M --> GIT["Git Porcelain v2 只读扫描"]
  M --> STE["METR 共享编队 + 5状态任务板 + 原子持久化"]
  M --> HUD["React 19 + Zustand 切片 HUD（3 主题 + 双伴随体）"]
  DK --> Native["反重力 / 豆包 / Gemini / 飞书 / Obsidian / GitHub Desktop"]
```

---

## 演进路线图

| 版本 / 阶段 | 核心交付 | 状态 |
|---|---|---|
| **P1 · 骨架可用** | Electron HUD 外壳 + 点火自检 + Win32 原生窗口吸附 + 三档分辨率自适应 + Clash 英国节点优先链 + Git 只读角标 + 双桌面快捷方式 + 术语表 Excel | **已完成** |
| **P2 · 全链路联动** | 本地环回派单 Bridge（Bearer 令牌）+ 反重力派单插件 + 深度项目进度卡与【立即继续】+ 持久 `WebContentsView` + 6 路真实情报雷达与价值降噪 | **已完成** |
| **P3 · 视觉拉满** | 三主题基础 + 透明穿透 FX 层（贝塞尔光束 / 曲率跃迁 / 传送门 / 握手）+ 合成科幻声效 + 核显/电池自动性能降级 | **已完成** |
| **v4 · 旗舰精雕与 METR 深度进化** | 零冲突热键隔离 (`Ctrl+Alt+*`) + 系统托盘常驻 + 跨格位磁吸互换 + Zustand 切片解耦 + 原子持久化自愈 + 4 珊瑚红 Shared 编队 + 5 状态任务板 + STE V2 内置提词器 + Verlet 交互力导向星图 + 降噪池抽屉 + 三套独立主题视觉语言 + 太空步宇航员/战术机器人双伴随体 + 三联文档 + M7 混沌压测 + M8 独立审稿 | **已完成** |

---

## 快速上手（Windows）

```powershell
# 1. 安装依赖
npm install

# 2. 复制示例配置并按本机路径改名为 config.local.<你的电脑名>.json
Copy-Item config.example.json "config.local.$($env:COMPUTERNAME).json"

# 3. 类型检查、单元测试（含 M7 混沌压测）与构建
npm run typecheck
npm test
npm run build

# 4. 启动星桥
npm start

# 5. 生成桌面快捷方式（「星桥 OneBrain Bridge」与「飞书妙记」）
powershell -ExecutionPolicy Bypass -File scripts/create-shortcuts.ps1
```

---

## 文档导航

- [产品定位与机制（PRODUCT.md）](PRODUCT.md)
- [视觉语言与核显性能规范（DESIGN.md）](DESIGN.md)
- [安全边界与零泄露红线（SECURITY.md）](SECURITY.md)
- [操作指引与零冲突快捷键（docs/guide.md）](docs/guide.md)
- [工作流脉络图（Mermaid）](docs/workflow.mmd)
- [星桥 105 条专业术语表（Excel）](docs/星桥专业术语表.xlsx)
