# 星桥 · 多工具统一工作台（OneBrain Bridge）

> **一键点火，全链路就绪——你的 AI 舰队指挥舰桥。**

**星桥（OneBrain Bridge）** 是面向个人多 AI 引擎与全知识链路的 Windows 混合停靠指挥工作台（Electron 科幻 HUD 外壳 + 原生桌面窗口吸附）。

- **保留原生体验**：反重力（Antigravity）、豆包、Gemini、飞书、Obsidian、GitHub Desktop 全部以**原生桌面窗口**吸附进格位——各家的模型选择、聊天记录切换完整保留，从桌面单独点开也不冲突。
- **分辨率自适应**：
  - 台式大屏（可用宽度 ≥ 2560）：自动进入 **全景平铺**，所有模块一屏可见；
  - 手提屏幕（< 2560）：自动进入 **舰桥 + 甲板**（`Ctrl+1~4` 秒切 4 块甲板）；
  - 双屏环境：自动进入 **主/副双舰桥分布**。
- **安全与多设备隔离**：所有本机路径、代理密钥、仓库目录都存放在 `.gitignore` 忽略的 `config.local.<电脑名>.json` 中，公开仓库绝不包含任何个人敏感信息。

---

## 系统架构

```mermaid
flowchart LR
  D1["桌面图标：星桥"] --> M["Electron 主进程编排器"]
  D2["桌面图标：飞书妙记"] --> FS["飞书原生窗口 / 妙记主页"]
  M --> DK["Win32 停靠引擎 koffi / user32"]
  M --> VPN["Clash Verge 代理控制 UK2→UK1"]
  M --> GIT["Git 只读状态扫描"]
  M --> HUD["React 科幻 HUD 外壳"]
  DK --> Native["反重力 / 豆包 / Gemini / 飞书 / Obsidian / GitHub Desktop"]
```

---

## 分期路线图

| 阶段 | 目标 | 当前状态 |
|---|---|---|
| **P1 · 骨架可用** | Electron HUD 外壳 + 点火自检 + Win32 原生窗口吸附 + 三档分辨率自适应 + Clash 英国节点优先链 + 底栏 Git 只读角标 + 双桌面快捷方式 + 专业术语表 Excel | **已完成** |
| **P2 · 全链路联动** | 本地派单 Bridge（随机端口 + Bearer 令牌）+ 反重力派单插件 + 写小说/清清 IP 深度进度卡与【立即继续】+ METR 共享任务留言板 + 飞书知识库/GitHub 主页/X 列表持久 `WebContentsView` + GitHub Trending/7日飙升/HN/HF/arXiv/本地 04-Insight 实时雷达与价值分级降噪 + 迷你框 ⇄ 互换 | **已完成** |
| **P3 · 视觉拉满** | 深空舰桥 / 全息蓝图 / 火星基地三主题 + 宇航员光标/探测准星/飞船粒子尾焰 + 透明穿透 FX 层（曲率跃迁、派单贝塞尔光束、传送门互换、外星人握手）+ METR 风格力导向边捆绑星桥拓扑图 + 合成科幻声效 + 核显/电池自动性能降级 | **已完成** |

---

## 快速上手（Windows）

```powershell
# 1. 安装依赖
npm install

# 2. 复制示例配置并按本机路径改名为 config.local.<你的电脑名>.json
Copy-Item config.example.json "config.local.$($env:COMPUTERNAME).json"

# 3. 类型检查、单元测试与构建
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

- [操作指引与快捷键](docs/guide.md)
- [工作流脉络图（Mermaid）](docs/workflow.mmd)
- [星桥 100 条专业术语表（Excel）](docs/星桥专业术语表.xlsx)
