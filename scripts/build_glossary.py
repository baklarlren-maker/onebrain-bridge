# -*- coding: utf-8 -*-
"""生成《星桥 · 多工具统一工作台（OneBrain Bridge）专业术语表》Excel 文件。"""

from pathlib import Path
from openpyxl import Workbook
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
OUT_XLSX = ROOT / "docs" / "星桥专业术语表.xlsx"

# (分类, 中文术语, 英文原名, 白话解释, 在星桥中对应位置, 重要度1-5, 落地阶段, 官方/权威参考URL)
TERMS: list[tuple[str, str, str, str, str, int, str, str]] = [
    # 1. 架构与桌面工程 (13)
    ("架构与桌面工程", "混合停靠架构", "Hybrid Docking Architecture", "自研外壳负责指挥、背景与状态，外部原生桌面软件直接吸附进格位，保留原生全部能力。", "整个星桥的底层形态", 5, "P1 已落地", "https://www.electronjs.org/docs/latest"),
    ("架构与桌面工程", "外壳宿主程序", "Shell Host Application", "包裹并管理各子工具的统一桌面主窗口，提供导航、背景、状态栏和快捷键。", "Electron 主外壳", 5, "P1 已落地", "https://www.electronjs.org/docs/latest/api/browser-window"),
    ("架构与桌面工程", "主进程 / 渲染进程", "Main / Renderer Process", "桌面程序拆成两部分：主进程管系统权限与窗口调度，渲染进程专心画界面和动效。", "src/main 与 src/renderer", 5, "P1 已落地", "https://www.electronjs.org/docs/latest/tutorial/process-model"),
    ("架构与桌面工程", "进程间通信", "Inter-Process Communication (IPC)", "界面按钮点击后，安全通知后台主进程执行系统操作（如切换 VPN、吸附窗口）的桥梁。", "src/preload/index.ts", 5, "P1 已落地", "https://www.electronjs.org/docs/latest/tutorial/ipc"),
    ("架构与桌面工程", "上下文隔离", "Context Isolation", "禁止网页界面直接碰电脑底层文件，只能通过白名单桥接函数调用，防注入更安全。", "preload contextBridge", 4, "P1 已落地", "https://www.electronjs.org/docs/latest/tutorial/context-isolation"),
    ("架构与桌面工程", "网页视图嵌入", "WebContentsView", "在 Electron 窗口里无边框嵌一块真实浏览器视图，能独立持久登录飞书、GitHub、X。", "飞书知识库/GitHub主页/X列表", 5, "P2 规划", "https://www.electronjs.org/docs/latest/api/web-contents-view"),
    ("架构与桌面工程", "持久会话分区", "Persistent Session Partition", "给每个嵌入网页分配独立 Cookie 隔离区，登录一次后下次打开免重登。", "WebContentsView partition", 4, "P2 规划", "https://www.electronjs.org/docs/latest/api/session"),
    ("架构与桌面工程", "外部函数接口", "Foreign Function Interface (FFI)", "让 Node.js 直接调用 Windows 系统 DLL（如 user32.dll），无需安装 C++ 编译器。", "koffi 调用 Win32 接口", 5, "P1 已落地", "https://koffi.dev/"),
    ("架构与桌面工程", "单实例锁", "Single Instance Lock", "多次双击桌面图标只唤回现有星桥窗口，不会重复开出两套工作台。", "app.requestSingleInstanceLock", 4, "P1 已落地", "https://www.electronjs.org/docs/latest/api/app"),
    ("架构与桌面工程", "无边框窗口", "Frameless Window", "隐藏系统自带标题栏，换上科幻一体化顶部栏，还能在 1536×960 小屏省出垂直空间。", "BrowserWindow frame:false", 4, "P1 已落地", "https://www.electronjs.org/docs/latest/tutorial/custom-title-bar"),
    ("架构与桌面工程", "本地环回桥接服务", "Localhost Loopback Bridge", "仅在本机 127.0.0.1 监听的微型 HTTP 接口，让反重力插件给星桥发派单和动画指令。", "P2 派单 Bridge 服务", 5, "P2 规划", "https://nodejs.org/api/http.html"),
    ("架构与桌面工程", "分层配置与主机覆盖", "Layered Machine-Scoped Config", "公共模板入库，本机路径/节点/屏幕偏好放在按电脑名命名的本地文件里，多设备互不冲突。", "config.local.<电脑名>.json", 5, "P1 已落地", "https://12factor.net/config"),
    ("架构与桌面工程", "冒烟测试", "Smoke Testing", "自动启动程序跑一遍关键路径（窗口探测、吸附、VPN、Git），确认没崩再交付。", "scripts/smoke.ps1", 4, "P1 已落地", "https://vitest.dev/"),

    # 2. 窗口管理与多屏停靠 (13)
    ("窗口管理与多屏停靠", "窗口句柄", "Window Handle (HWND)", "Windows 给每个打开的窗口发的唯一身份证号，星桥靠它精准定位并移动原生应用。", "src/main/dock/win32.ts", 5, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/winmsg/about-windows"),
    ("窗口管理与多屏停靠", "窗口归属关系", "Owner Window (GWLP_HWNDPARENT)", "把原生窗口设为星桥外壳的「附属窗」：始终叠在外壳上方、随外壳最小化，退出自动解绑。", "setWindowOwner / releaseAll", 5, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features"),
    ("窗口管理与多屏停靠", "无侵入窗口定位", "SetWindowPos", "按物理像素精确摆放窗口位置与宽高，不修改目标软件内部代码。", "dockWindowRect", 5, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos"),
    ("窗口管理与多屏停靠", "设备无关像素", "Device-Independent Pixels (DIP)", "逻辑尺寸单位；你的手提 3072×1920 开 200% 缩放后，逻辑工作区是 1536×960 DIP。", "src/shared/layout.ts", 5, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/hidpi/high-dpi-desktop-application-development-on-windows"),
    ("窗口管理与多屏停靠", "DPI 缩放换算", "Per-Monitor DPI Scaling", "不同显示器缩放倍率不同（手提 200%、台式可能 100%/125%），逐屏独立换算防错位。", "dipSlotToPhysical", 5, "P1 已落地", "https://www.electronjs.org/docs/latest/api/screen"),
    ("窗口管理与多屏停靠", "隐形阴影边距补偿", "DWM Extended Frame Bounds", "Windows 10/11 窗口自带约 7px 透明阴影边，补偿后吸附窗口边缘严丝合缝。", "getInvisibleBorderInsets", 4, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/api/dwmapi/nf-dwmapi-dwmgetwindowattribute"),
    ("窗口管理与多屏停靠", "隐身遮罩窗口过滤", "DWM Cloaked Window Filter", "跳过系统后台隐藏的 UWP/辅助窗口，避免把看不见的系统窗误当成目标应用。", "isWindowCloaked", 4, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/api/dwmapi/ne-dwmapi-dwmwindowattribute"),
    ("窗口管理与多屏停靠", "分辨率自适应档位", "Responsive Multi-Tier Layout", "自动检测屏幕：宽 ≥2560 进全景平铺，小屏进舰桥+甲板，双屏进主副舰桥分布。", "pickMode (deck/panorama/dual)", 5, "P1 已落地", "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design"),
    ("窗口管理与多屏停靠", "工作区热插拔监听", "Display Hot-Plug Detection", "外接或拔下显示器瞬间自动重算格位，不需要重启星桥。", "screen display-added/removed", 4, "P1 已落地", "https://www.electronjs.org/docs/latest/api/screen"),
    ("窗口管理与多屏停靠", "甲板分页切换", "Deck / Workspace Switching", "小屏下把 12 个工具分成 4 块主题甲板，按 Ctrl+1~4 秒切，非当前甲板自动最小化省资源。", "DECK_SLOTS / Ctrl+1~4", 5, "P1 已落地", "https://www.electronjs.org/docs/latest/api/global-shortcut"),
    ("窗口管理与多屏停靠", "布局预设快照", "Layout Presets", "按任务场景（全景 / 专注写代码 / 会议转写）一键切换格位组合。", "PRESET_SLOTS", 4, "P1 已落地", "https://learn.microsoft.com/en-us/windows/powertoys/fancyzones"),
    ("窗口管理与多屏停靠", "格位放大聚焦", "Slot Focus / Zoom-In", "双击任意格位标题栏立即占满主舞台看清细节，按 Esc 一键复原。", "toggleFocus / applyFocus", 4, "P1 已落地", "https://developer.mozilla.org/en-US/docs/Web/API/Element/dblclick_event"),
    ("窗口管理与多屏停靠", "按屏组合记忆偏好", "Display Signature Persistence", "用「主机名 + 分辨率@缩放」做键名，分别记住手提单屏、手提外接屏、台式大屏的习惯。", "buildDisplaySignature", 4, "P1 已落地", "https://www.electronjs.org/docs/latest/api/structures/display"),

    # 3. AI 编排与多智能体调度 (13)
    ("AI 编排与多智能体调度", "总控调度引擎", "Master Orchestrator", "站在最左侧统筹思考、拆解任务并决定派给哪款 AI 引擎的中枢大脑。", "左侧反重力主窗口", 5, "P1 停靠 / P2 派单", "https://antigravity.google/docs/getting-started"),
    ("AI 编排与多智能体调度", "任务派发路由", "Task Dispatch Routing", "把一条总控指令按目标引擎路由出去：反重力走官方接口，豆包/Gemini 走半自动粘贴。", "P2 派单 Bridge + 插件", 5, "P2 规划", "https://antigravity.google/docs/skills"),
    ("AI 编排与多智能体调度", "人工确认在环", "Human-in-the-Loop (HITL)", "派给豆包/Gemini 时只填进输入框不自动回车，由你瞥一眼确认后再发，防误操作。", "autoSend: false 默认红线", 5, "P2 规划", "https://en.wikipedia.org/wiki/Human-in-the-loop"),
    ("AI 编排与多智能体调度", "会话编排接口", "Conversations API", "反重力官方本地 HTTP+JSON 接口，可真正程序化创建、查询和驱动子会话。", "反重力跨会话真自动派单", 5, "P2 规划", "https://antigravity.google/docs/getting-started"),
    ("AI 编排与多智能体调度", "模型上下文协议", "Model Context Protocol (MCP)", "AI 连接外部工具与数据源的标准插座，让反重力读写飞书、GitHub、本地文件。", "反重力生态工具链", 5, "生态已就绪", "https://modelcontextprotocol.io/"),
    ("AI 编排与多智能体调度", "智能体技能包", "Agent Skill / Plugin", "给反重力安装的可复用能力包，让它听懂「派给豆包：……」并自动调起星桥接口。", "antigravity-plugin/", 5, "P2 规划", "https://antigravity.google/docs/plugins"),
    ("AI 编排与多智能体调度", "多模型并行对比", "Multi-Model Side-by-Side", "豆包、Gemini、反重力同屏并排，各自保留原生模型选择和历史会话切换。", "甲板① AI 指挥区", 5, "P1 已落地", "https://ai.google.dev/gemini-api/docs"),
    ("AI 编排与多智能体调度", "剪贴板无痕注入", "Clipboard-Safe Paste Injection", "先备份你原本复制的内容→写入派单文本→模拟 Ctrl+V→立刻还原原剪贴板，不丢数据。", "P2 豆包/Gemini 派单", 4, "P2 规划", "https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput"),
    ("AI 编排与多智能体调度", "项目上下文一键注入", "Context Hydrator", "点击「写小说 / 清清 IP」卡片的【立即继续】，自动带入最新提交与进度文件指令。", "右侧项目进度卡【立即继续】", 5, "P2 规划", "https://git-scm.com/docs/git-log"),
    ("AI 编排与多智能体调度", "交接协议", "Agent Handoff", "总控把整理好的背景和子目标交棒给另一个引擎执行，并配视觉握手反馈。", "派单完成交接闭环", 4, "P2/P3 规划", "https://antigravity.google/docs/getting-started"),
    ("AI 编排与多智能体调度", "扩展槽位", "Extensible Agent Slot", "预留的小框位，后续接入 Claude/Coda/新 Agent 时无需推翻布局即可插拔。", "右侧迷你切换小框", 4, "P1 占位 / P2 互换", "https://antigravity.google/docs/mcp"),
    ("AI 编排与多智能体调度", "指令模板库", "Prompt Macro / Quick Command", "把高频固定操作封装成一键按钮，避免每次重复打大段提示词。", "操作指引与继续推进按钮", 4, "P2 规划", "https://antigravity.google/docs/skills"),
    ("AI 编排与多智能体调度", "实时语音转写与纪要", "Live ASR & Real-Time Summarization", "边说边出逐字稿并实时归纳要点，切屏/直播/共享都不中断。", "甲板④ 飞书妙记部件 + 桌面入口", 5, "P1 入口 / P2 深化", "https://www.feishu.cn/product/minutes"),
    ("AI 编排与多智能体调度", "智能体编队", "Agent Ensemble", "由 1 个主控编队统筹、下辖多个专职编队和共享编队协作的模式（源自 METR 2026 研究图）。", "左侧总控 + 专职项目/共享角色", 5, "P2 落地", "https://metr.org/"),
    ("AI 编排与多智能体调度", "共享任务留言板", "Shared Message Board", "所有 AI 引擎和项目共用一块异步留言板留痕派单、状态与产物，彻底避免多窗口失忆。", "P2 舰桥公共任务板 (board.jsonl)", 5, "P2 落地", "https://metr.org/"),

    # 4. 知识库与 Git 同步链路 (12)
    ("知识库与 Git 同步链路", "多库知识空间", "Multi-Vault Knowledge Base", "Obsidian 同时维护 OneBrain、写作、清清 IP 等多个独立库，支持一键切换打开。", "Obsidian 格位与 URI 唤起", 5, "P1 停靠 / P2 切库", "https://help.obsidian.md/Extending+Obsidian/Obsidian+URI"),
    ("知识库与 Git 同步链路", "单一事实来源", "Single Source of Truth (SSOT)", "每份资料只在一处权威保存（纪要留飞书、代码留 Git、知识沉淀留库），绝不乱拷贝冲突。", "全链路存储红线", 5, "设计原则", "https://en.wikipedia.org/wiki/Single_source_of_truth"),
    ("知识库与 Git 同步链路", "机器可读仓库状态", "Git Porcelain v2 Status", "用标准化格式只读解析分支、待推送(↑)、待拉取(↓)、未提交(✎)，不改仓库任何文件。", "src/main/git/status.ts", 5, "P1 已落地", "https://git-scm.com/docs/git-status"),
    ("知识库与 Git 同步链路", "领先 / 落后提交数", "Ahead / Behind Count", "直观显示本地有几个提交还没推上 GitHub（↑）、远端有几个提交还没拉下来（↓）。", "底栏 Git 角标 & 项目卡", 5, "P1 已落地", "https://git-scm.com/docs/git-status"),
    ("知识库与 Git 同步链路", "桌面客户端联动唤起", "GitHub Desktop Deep Link", "底栏点任意异常仓库，直接切到 GitHub Desktop 对应项目去核对 diff、提交或推送。", "openRepoInGitHubDesktop", 4, "P1 已落地", "https://desktop.github.com/"),
    ("知识库与 Git 同步链路", "双轨知识视图", "Dual-Surface Feishu Split", "飞书拆两处：网页版嵌入看知识库，原生桌面窗吸附看妙记，避免单窗口互相挤占。", "甲板② 知识库 + 甲板④ 妙记", 5, "P1 规划 / P2 网页视图", "https://open.feishu.cn/document/common-capabilities/applink-protocol/overview"),
    ("知识库与 Git 同步链路", "深链接协议", "URI Scheme / AppLink", "用 obsidian:// 或 feishu:// 专属网址直达某个具体库、笔记或妙记页面。", "桌面「飞书妙记」与 Obsidian 切库", 4, "P1/P2 落地", "https://help.obsidian.md/Extending+Obsidian/Obsidian+URI"),
    ("知识库与 Git 同步链路", "工作流脉络图", "Workflow Topology Diagram", "用可视化节点连线浓缩展示「输入→总控→AI 引擎→知识库→发布」整条链路。", "右侧「说明 + 脉络」部件", 4, "P1 文档 / P2 渲染", "https://mermaid.js.org/"),
    ("知识库与 Git 同步链路", "本地证据层读取", "Local Artifact Telemetry", "直接读写作库 README 路线图/00-Inbox、清清库 log.md/_index.md 算出真实进展。", "P2 项目进度卡深化", 4, "P2 规划", "https://nodejs.org/api/fs.html"),
    ("知识库与 Git 同步链路", "协同总仓演进", "OneBrain Monorepo / Hub", "未来把写作、清清 IP、星桥等子仓库纳入 OneBrain 统一协作版图的演进路线。", "公开库 onebrain-bridge", 4, "长期演进", "https://docs.github.com/en/repositories"),
    ("知识库与 Git 同步链路", "忽略敏感追踪", "Gitignore Boundary", "通过 .gitignore 把本机配置、状态缓存、密钥挡在提交之外，公开仓库零泄露。", ".gitignore", 5, "P1 已落地", "https://git-scm.com/docs/gitignore"),
    ("知识库与 Git 同步链路", "项目隔离原则", "Workspace Isolation", "不同长期项目目录、会话与仓库严格分轨，星桥只做可视化聚合不混写文件内容。", "多仓库独立配置", 5, "设计原则", "https://docs.github.com/en/repositories"),

    # 5. 科幻 UI 视觉与设计系统 (13)
    ("科幻 UI 视觉与设计系统", "平视显示器界面", "Heads-Up Display (HUD)", "像战机或飞船驾驶舱一样，用细线框、角落刻度、实时状态灯让关键信息一眼扫清。", "整个星桥视觉骨架", 5, "P1 已落地", "https://en.wikipedia.org/wiki/Head-up_display"),
    ("科幻 UI 视觉与设计系统", "设计令牌", "Design Tokens", "把颜色、边框、辉光、字号抽成 CSS 变量；换一套令牌就能瞬间切换整套主题皮肤。", "styles.css :root 变量", 5, "P1 基础 / P3 三主题", "https://www.w3.org/community/design-tokens/"),
    ("科幻 UI 视觉与设计系统", "深空舰桥主题", "Deep Space Bridge Theme", "黑蓝星空视差背景 + 冰青全息线框 + 微妙网格，夜间沉浸感最强（默认主题）。", "P1/P3 默认皮肤", 5, "P1 基础 / P3 完整", "https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties"),
    ("科幻 UI 视觉与设计系统", "全息蓝图主题", "Holo Blueprint Theme", "工程蓝图坐标网格 + 精密线稿标注风，查看工作流脉络和架构时极度清晰。", "P3 主题切换", 4, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties"),
    ("科幻 UI 视觉与设计系统", "火星基地主题", "Mars Outpost Theme", "暖橙赤铁色工业金属面板，强对比、高辨识度，适合换换心情打破审美疲劳。", "P3 主题切换", 4, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties"),
    ("科幻 UI 视觉与设计系统", "毛玻璃拟态", "Glassmorphism", "半透明背景叠加高斯模糊（backdrop-filter），让面板浮在深空背景上更有景深。", "hud-box / boot-overlay", 4, "P1 已落地", "https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter"),
    ("科幻 UI 视觉与设计系统", "角标瞄准框", "Corner Reticle / Brackets", "在面板四角加上高亮折角线，强化科技仪器感而不抢内容注意力。", ".hud-box::before/after", 4, "P1 已落地", "https://developer.mozilla.org/en-US/docs/Web/CSS/::before"),
    ("科幻 UI 视觉与设计系统", "状态遥测灯", "Telemetry Status LED", "绿=已吸附在线、黄=尺寸溢出/待留意、红=未启动/异常、青=网页/运行中。", "各格位标题栏 & VPN 胶囊", 5, "P1 已落地", "https://www.w3.org/WAI/WCAG21/Understanding/use-of-color.html"),
    ("科幻 UI 视觉与设计系统", "等宽数据排版", "Tabular Monospace Readout", "延迟 ms、Git ↑↓✎ 数字用等宽字体显示，数字跳动时整行不会左右抖动。", ".mono / Consolas", 4, "P1 已落地", "https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric"),
    ("科幻 UI 视觉与设计系统", "对比度可访问性", "WCAG Color Contrast", "哪怕是科幻深色皮肤，文字与背景也保持足够对比度，长时间盯屏不费眼。", "全局配色规范", 4, "P1/P3 遵循", "https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html"),
    ("科幻 UI 视觉与设计系统", "扫描线纹理", "CRT / Hologram Scanlines", "极低透明度的横向细扫光线，营造全息投影仪质感而不干扰阅读。", "P3 深空/蓝图主题层", 3, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/CSS/gradient/repeating-linear-gradient"),
    ("科幻 UI 视觉与设计系统", "星空视差背景", "Parallax Starfield Canvas", "多层星星随鼠标微移产生远近层次，用轻量 2D Canvas 渲染，对 Arc 核显友好。", "P3 星空背景层", 4, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API"),
    ("科幻 UI 视觉与设计系统", "信息密度层级", "Visual Hierarchy & Density", "主舞台留给高频 AI 对话，侧栏浓缩项目进展，顶底两栏放全局信号，主次分明。", "舰桥 + 甲板分区", 5, "P1 已落地", "https://m3.material.io/foundations/layout/understanding-layout/overview"),

    # 6. 动效、光标与前端交互 (14)
    ("动效、光标与前端交互", "全透明穿透特效层", "Click-Through FX Overlay", "浮在所有原生窗口之上但不拦截鼠标点击的透明 Electron 层，用来画跨窗口光束和跃迁。", "P3 FX Overlay 窗口", 5, "P3 规划", "https://www.electronjs.org/docs/latest/api/browser-window#winsetignoremouseeventsignore-options"),
    ("动效、光标与前端交互", "自定义宇航员光标", "Custom Astronaut Cursor", "鼠标在外壳区化身失重漂浮小宇航员，悬停按钮变探测准星；进原生应用自动还原防误触。", "P3 光标层", 5, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/CSS/cursor"),
    ("动效、光标与前端交互", "惯性缓动跟随", "Spring Inertia / Lerp Easing", "光标和宇航员带有失重惯性延迟追随，比生硬瞬移更有太空漂浮质感。", "P3 宇航员漂浮物理", 4, "P3 规划", "https://gsap.com/docs/v3/"),
    ("动效、光标与前端交互", "飞船粒子尾迹", "Spaceship Particle Trail", "快速划动或拖拽时光标切换成小飞船并拖出光粒尾焰，使用固定对象池上限 120 粒子保帧率。", "P3 尾迹特效", 4, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame"),
    ("动效、光标与前端交互", "曲率跃迁转场", "Warp Speed Transition", "按 Ctrl+1~4 切换甲板时，星线向四周高速拉伸 300ms 完成空间跃迁。", "P3 甲板切换动画", 5, "P3 规划", "https://gsap.com/docs/v3/"),
    ("动效、光标与前端交互", "传送门格位互换", "Teleport Swap Transition", "把迷你框和主舞台格位互换时，两端同步出现短暂能量溶解与重组效果。", "P3 格位互换动画", 4, "P3 规划", "https://gsap.com/docs/v3/"),
    ("动效、光标与前端交互", "贝塞尔派单光束", "Bezier Dispatch Beam", "总控派发任务时，一颗发光信标沿着优雅弧线飞入目标 AI 格位，命中瞬间边框脉冲点亮。", "P3 派单可视化", 5, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/SVG/Tutorial/Paths"),
    ("动效、光标与前端交互", "量子状态连线", "Quantum Link Lines", "在线的 AI 引擎和知识库之间常驻极细的呼吸光脉连线，直观呈现哪几路处于联通状态。", "P3 全链路拓扑脉冲", 4, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/SVG"),
    ("动效、光标与前端交互", "外星人握手微动效", "Alien Handoff Micro-Animation", "任务成功送达或【立即继续】交接完毕时，触发 0.5 秒宇航员×外星人极速握手彩蛋。", "P3 交接完成彩蛋", 4, "P3 规划", "https://lottiefiles.com/what-is-lottie"),
    ("动效、光标与前端交互", "点火自检序列", "Boot Ignition Sequence", "启动时逐项亮起 VPN✓、反重力✓、豆包✓……全部基于真实启动结果，仪式感与排障合一。", "P1 基础版 / P3 科幻升级", 5, "P1 基础 / P3 强化", "https://react.dev/"),
    ("动效、光标与前端交互", "磁吸按钮", "Magnetic Button", "鼠标靠近关键按钮时，按钮微微向光标方向吸附偏移，手感灵动高级。", "P3 关键操作按钮", 3, "P3 规划", "https://gsap.com/docs/v3/"),
    ("动效、光标与前端交互", "3D 全息倾斜卡", "3D Holographic Tilt Card", "鼠标划过项目进度卡或情报卡时，卡片按鼠标坐标做微幅 3D 透视倾斜与反光。", "P3 进度卡 / 情报卡", 3, "P3 规划", "https://developer.mozilla.org/en-US/docs/Web/CSS/transform-function/perspective"),
    ("动效、光标与前端交互", "交互声效反馈", "Spatial UI Sound FX", "派单、跃迁、自检就绪配极短轻科幻音效，底栏支持一键静音不扰民。", "P3 Howler 音效", 3, "P3 规划", "https://howlerjs.com/"),
    ("动效、光标与前端交互", "性能自动分级降级", "Adaptive FX Tier & Reduced Motion", "检测电池供电、帧率 <45fps 或屏幕共享时自动降档关闭粒子和跃迁，保证核显丝滑不卡。", "P3 核显保护机制", 5, "P3 落地", "https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion"),
    ("动效、光标与前端交互", "力导向通信拓扑图", "Force-Directed Graph", "按活跃度决定星球节点大小，用物理斥力与引力实时展开多引擎协作网络的星图。", "P3 星桥动态拓扑图", 5, "P3 落地", "https://d3js.org/d3-force"),
    ("动效、光标与前端交互", "层级边捆绑", "Hierarchical Edge Bundling", "把密集跨模块连线聚束成优雅光弧（类似 METR 1007 编队通信图），消除连线杂乱感。", "P3 拓扑光束与量子链路", 5, "P3 落地", "https://observablehq.com/@d3/hierarchical-edge-bundling"),

    # 7. 实时情报与数据采集 (11)
    ("实时情报与数据采集", "多路情报跑马灯", "Multi-Stream Intel Ticker", "固定在舰桥最顶端的横向信息带，轮播 X 动态、GitHub 飙升仓和前沿雷达摘要。", "顶部跑马灯区域", 5, "P1 占坑 / P2 接入", "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_animations"),
    ("实时情报与数据采集", "无接口网页列表滚动", "Authenticated List Auto-Scroll", "嵌入已登录的 X 列表页并注入平滑自动滚动脚本，悬停即暂停，免去高昂的 X 官方 API 费。", "甲板③ X 关注列表", 4, "P2 规划", "https://www.electronjs.org/docs/latest/api/web-contents#contentsexecutejavascriptcode-usergesture"),
    ("实时情报与数据采集", "飙升仓库探测", "GitHub Trending & Velocity Search", "实时抓取 GitHub Trending 并结合近 7 天新建按星标排序，发掘高潜力开源黑马。", "甲板③ GitHub 飙升仓库", 5, "P2 规划", "https://docs.github.com/en/rest/search/search"),
    ("实时情报与数据采集", "可插拔情报源清单", "Configurable Radar Manifest", "把前沿信息源（HN、HF 每日论文、arXiv、本地灵感卡）做成 JSON 清单，随时增删改。", "radar.sources.json", 4, "P2 规划", "https://huggingface.co/docs/hub/api"),
    ("实时情报与数据采集", "轮询与限流退避", "Polling & Rate-Limit Backoff", "定时拉取情报时遵守对方速率限制，失败时自动拉长间隔重试，避免被封 IP。", "P2 情报抓取调度器", 4, "P2 规划", "https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api"),
    ("实时情报与数据采集", "真实数据红线校验", "Zero-Fabrication Guardrail", "所有星标、论文、进度数据一律实时抓取；抓取失败明确显示报错，绝不编造假条目。", "全模块数据准则", 5, "全周期红线", "https://docs.github.com/en/rest"),
    ("实时情报与数据采集", "代理透明通道抓取", "Proxy-Aware Fetcher", "主进程拉取 GitHub/HN/HF/arXiv 时自动走本机代理端口，确保国内外源都畅通。", "P2 情报后端网络层", 4, "P2 规划", "https://nodejs.org/api/http.html"),
    ("实时情报与数据采集", "前沿论文聚合", "arXiv / HF Daily Papers Feed", "自动同步最新 AI 与前沿科学论文标题与链接，与你写作库 04-Insight 联动。", "甲板③ 前沿科技雷达", 4, "P2 规划", "https://info.arxiv.org/help/api/index.html"),
    ("实时情报与数据采集", "本地灵感卡融合", "Local Insight Card Merger", "直接扫描写作库 04-Insight 下的 Markdown 卡片，与在线前沿情报同屏轮播。", "甲板③ 前沿雷达本地源", 4, "P2 规划", "https://help.obsidian.md/"),
    ("实时情报与数据采集", "增量缓存与离线兜底", "Stale-While-Revalidate Cache", "本地缓存最近一次真实抓取结果并标明抓取时间，断网时仍可回看历史情报。", "P2 情报缓存层", 3, "P2 规划", "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Cache-Control"),
    ("实时情报与数据采集", "关键词雷达过滤器", "Topic Keyword Filter", "等你确定前沿科技关注方向后，按关键词高亮或筛出最值得看的条目。", "P2 雷达筛选配置", 4, "P2 落地", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions"),
    ("实时情报与数据采集", "上报降噪与价值排序", "Escalation Filter & Case Ranking", "过滤低价值噪音（Not for human escalation），仅把高相关/高热度情报置顶呈报给指挥官。", "P2 情报三路分级置顶", 5, "P2 落地", "https://metr.org/"),

    # 8. 运维、代理与安全隔离 (11)
    ("运维、代理与安全隔离", "代理内核控制接口", "Mihomo / Clash REST Controller", "通过 127.0.0.1:9097 查询节点、测速并切换英国节点，实现一键上网就绪。", "src/main/vpn/clash.ts", 5, "P1 已落地", "https://wiki.metacubex.one/api/"),
    ("运维、代理与安全隔离", "节点优先降级链", "Preferred Node Fallback Chain", "按 [英国 UK2, 英国 UK1] 顺序探测测速：UK2 在且通就用 UK2，否则无感切 UK1。", "rankPreferredNodes", 5, "P1 已落地", "https://wiki.metacubex.one/api/"),
    ("运维、代理与安全隔离", "外部代理避冲突探测", "Active Proxy Conflict Guard", "发现你已经开着其他代理（如 7890 端口）时不强行抢占，保护当前网络不断线。", "detectExternalProxy", 5, "P1 已落地", "https://nodejs.org/api/net.html"),
    ("运维、代理与安全隔离", "延迟探测", "Latency / Delay Probe", "调用代理内核对目标节点发起 204 测速，在底栏直观显示毫秒数（如 32ms）。", "testProxyDelay", 4, "P1 已落地", "https://wiki.metacubex.one/api/"),
    ("运维、代理与安全隔离", "内存态密钥读取", "In-Memory Secret Loading", "运行时直接从本机 Clash 配置读取控制密钥，只在内存使用，绝不写入项目文件或日志。", "readClashControllerConfig", 5, "P1 已落地", "https://owasp.org/www-project-top-ten/"),
    ("运维、代理与安全隔离", "随机环回令牌认证", "Ephemeral Loopback Bearer Token", "P2 派单 Bridge 每次启动随机生成令牌，防止电脑上其他网页或程序冒充指令。", "P2 Bridge 安全校验", 5, "P2 规划", "https://nodejs.org/api/crypto.html"),
    ("运维、代理与安全隔离", "无黑框静默启动器", "Headless Desktop Shortcut Launcher", "用 VBS/快捷方式封装启动命令，双击桌面「星桥」图标直接出科幻界面，不闪黑框。", "桌面「星桥」快捷方式", 4, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/shell/links"),
    ("运维、代理与安全隔离", "独立脱壳容错", "Graceful Detach & Standalone Safety", "星桥崩溃或退出时自动释放所有窗口 Owner 绑定；单独从桌面开豆包/飞书完全不冲突。", "dockEngine.releaseAll", 5, "P1 已落地", "https://learn.microsoft.com/en-us/windows/win32/winmsg/about-windows"),
    ("运维、代理与安全隔离", "跨进程权限隔离", "Windows UIPI Guard", "若某软件以管理员身份运行导致普通权限无法移动它，自动提示降级而不卡死程序。", "dockWindowRect 容错", 4, "P1 已落地", "https://learn.microsoft.com/en-us/windows/security/application-security/application-control/user-account-control/how-it-works"),
    ("运维、代理与安全隔离", "uv 隔离 Python 环境", "uv Ephemeral Python Runner", "按本机规则用 uv run --python 3.12 --with 跑辅助脚本，绝不裸调 Windows Store 空壳 python。", "术语表构建与校验脚本", 4, "P1 已落地", "https://docs.astral.sh/uv/"),
    ("运维、代理与安全隔离", "零敏感信息公开仓", "Public Repo Sanitization Gate", "推送公开仓库前自动校验 git ls-files，确保不含 config.local.*、密钥和个人路径。", "推送前门禁检查", 5, "P1 已落地", "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository"),
]

assert len(TERMS) == 105, f"Expected 105 terms, got {len(TERMS)}"

FONT_NAME = "Microsoft YaHei"
HEADER_FILL = PatternFill("solid", fgColor="1B365D")
SUBHEADER_FILL = PatternFill("solid", fgColor="264A7A")
ZEBRA_FILL = PatternFill("solid", fgColor="F4F7FB")
WHITE_FILL = PatternFill("solid", fgColor="FFFFFF")
CHECK_FILL = PatternFill("solid", fgColor="FFFBEB")
THIN_SIDE = Side(style="thin", color="D6DFEA")
BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)


def style_header_row(ws, row_idx: int, col_count: int) -> None:
    ws.row_dimensions[row_idx].height = 28
    for c in range(1, col_count + 1):
        cell = ws.cell(row=row_idx, column=c)
        cell.fill = HEADER_FILL
        cell.font = Font(name=FONT_NAME, size=11, bold=True, color="FFFFFF")
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = BORDER


def build() -> None:
    wb = Workbook()

    # ---------- Sheet 1: 专业术语总表 (100条) ----------
    ws = wb.active
    ws.title = "星桥专业术语表"
    ws.views.sheetView[0].showGridLines = True

    headers = [
        "编号",
        "分类",
        "中文术语",
        "英文原名",
        "白话解释",
        "在星桥中对应位置",
        "重要度 (1-5)",
        "落地阶段",
        "官方文档 / 参考链接",
        "你的勾选（填✓）",
    ]
    ws.append(headers)
    style_header_row(ws, 1, len(headers))

    for idx, (cat, zh, en, desc, mapping, prio, stage, url) in enumerate(TERMS, start=1):
        r = idx + 1
        ws.append([f"T{idx:03d}", cat, zh, en, desc, mapping, prio, stage, "查看官方参考", ""])
        fill = ZEBRA_FILL if idx % 2 == 0 else WHITE_FILL
        ws.row_dimensions[r].height = 30

        for c in range(1, len(headers) + 1):
            cell = ws.cell(row=r, column=c)
            cell.border = BORDER
            cell.fill = CHECK_FILL if c == 10 else fill
            if c == 9:
                cell.hyperlink = url
                cell.font = Font(name=FONT_NAME, size=10, color="0563C1", underline="single")
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif c in (1, 7, 8, 10):
                cell.font = Font(name=FONT_NAME, size=10, bold=(c == 1))
                cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            elif c == 3:
                cell.font = Font(name=FONT_NAME, size=10, bold=True, color="0F2544")
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
            else:
                cell.font = Font(name=FONT_NAME, size=10, color="1F2937")
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)

    # 冻结首行 + 筛选 + DataBar
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:J{len(TERMS) + 1}"
    ws.conditional_formatting.add(
        f"G2:G{len(TERMS) + 1}",
        DataBarRule(start_type="num", start_value=0, end_type="num", end_value=5, color="2B6CB0"),
    )

    widths = [9, 22, 20, 32, 48, 24, 14, 16, 18, 16]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

    # ---------- Sheet 2: 分类统计概览（动态公式） ----------
    ws2 = wb.create_sheet("分类统计概览")
    ws2.views.sheetView[0].showGridLines = True

    s_headers = ["分类名称", "术语数量", "占比", "平均重要度", "P1 已落地/基础数", "已勾选数"]
    ws2.append(s_headers)
    style_header_row(ws2, 1, len(s_headers))

    categories = list(dict.fromkeys(t[0] for t in TERMS))
    last_row = len(TERMS) + 1

    for i, cat in enumerate(categories, start=2):
        ws2.append([
            cat,
            f'=COUNTIF(星桥专业术语表!$B$2:$B${last_row}, A{i})',
            f'=B{i}/$B${len(categories) + 2}',
            f'=AVERAGEIF(星桥专业术语表!$B$2:$B${last_row}, A{i}, 星桥专业术语表!$G$2:$G${last_row})',
            f'=COUNTIFS(星桥专业术语表!$B$2:$B${last_row}, A{i}, 星桥专业术语表!$H$2:$H${last_row}, "*P1*")',
            f'=COUNTIFS(星桥专业术语表!$B$2:$B${last_row}, A{i}, 星桥专业术语表!$J$2:$J${last_row}, "<>")',
        ])
        fill = ZEBRA_FILL if i % 2 == 1 else WHITE_FILL
        ws2.row_dimensions[i].height = 24
        for c in range(1, 7):
            cell = ws2.cell(row=i, column=c)
            cell.fill = fill
            cell.border = BORDER
            cell.font = Font(name=FONT_NAME, size=10, bold=(c == 1))
            cell.alignment = Alignment(horizontal="left" if c == 1 else "center", vertical="center")
            if c == 3:
                cell.number_format = "0.0%"
            elif c == 4:
                cell.number_format = "0.00"

    total_row = len(categories) + 2
    ws2.append([
        "合计 / 总览",
        f"=SUM(B2:B{total_row - 1})",
        f"=SUM(C2:C{total_row - 1})",
        f"=AVERAGE(星桥专业术语表!$G$2:$G${last_row})",
        f"=SUM(E2:E{total_row - 1})",
        f"=SUM(F2:F{total_row - 1})",
    ])
    ws2.row_dimensions[total_row].height = 26
    for c in range(1, 7):
        cell = ws2.cell(row=total_row, column=c)
        cell.fill = SUBHEADER_FILL
        cell.border = BORDER
        cell.font = Font(name=FONT_NAME, size=10, bold=True, color="FFFFFF")
        cell.alignment = Alignment(horizontal="left" if c == 1 else "center", vertical="center")
        if c == 3:
            cell.number_format = "0.0%"
        elif c == 4:
            cell.number_format = "0.00"

    ws2.freeze_panes = "A2"
    ws2.auto_filter.ref = f"A1:F{total_row - 1}"
    ws2.conditional_formatting.add(
        f"B2:B{total_row - 1}",
        DataBarRule(start_type="num", start_value=0, end_type="num", end_value=16, color="1E6091"),
    )
    for i, w in enumerate([26, 14, 12, 14, 18, 14], start=1):
        ws2.column_dimensions[get_column_letter(i)].width = w

    OUT_XLSX.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT_XLSX)
    print(f"OK: generated {OUT_XLSX} ({len(TERMS)} terms across {len(categories)} categories)")


if __name__ == "__main__":
    build()
