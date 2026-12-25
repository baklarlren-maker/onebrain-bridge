# SECURITY.md — 星桥安全边界、隐私隔离与容灾机制

## 1. 公开仓库零泄露红线

以下本地与私密文件由 `.gitignore` 严格忽略，**绝对禁止提交到 GitHub 公开仓库**：
- `config.local.*.json`（本机绝对路径、飞书租户 URL、个人仓库列表、VPN 端口与策略组）
- `.starbridge-state/`（任务板日志 `board.jsonl`、显示偏好、雷达覆盖、本地桥令牌 `bridge.json`）
- `scripts/open-feishu-minutes.ps1`（含租户域名快捷脚本）

推送前必须执行静态核验，确保 `git ls-files` 中上述敏感文件命中数为 `0`。

## 2. 本地派单 Bridge 安全设计

- **严格环回绑定**：`LocalBridgeServer` 仅监听 `127.0.0.1` 随机空闲端口，拒绝局域网与公网访问。
- **随机 Bearer Token**：每次启动生成 256-bit `crypto.randomBytes(32).toString('hex')` 随机令牌写入 `%LOCALAPPDATA%\OneBrainBridge\bridge.json`（缺省回退系统临时目录，绝不落入仓库目录），所有受保护端点采用 `crypto.timingSafeEqual` 校验 `Authorization: Bearer <token>`。
- **请求体与参数校验**：HTTP Body 强制限制 `24 KB`（超出立即断开返回 `413`），`/dispatch`、`/board`、`/deck`、`/fx` 全参数白名单枚举校验。

## 3. Electron 进程隔离与外链安全

- 所有 `BrowserWindow` 与嵌入式 `WebContentsView` 强制开启 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`，仅通过 `src/preload/index.ts` 白名单暴露最小化 `window.starbridge` API，且 `WebContentsView` 拦截非 `http/https` 协议跳转。
- `bridge:open-external` 严格隔离外链与本地路径：外链仅允许 `http:` / `https:`；**彻底拒绝 UNC 网络路径 (`\\host\share`)** 与任意可执行文件；本地路径必须位于当前项目或已配置仓库目录白名单内，且仅允许直接打开目录或只读文档/图片扩展名（其余文件仅在资源管理器中定位不执行）。
- 跨工具粘贴坚持 **HITL（人类在环）**：`safePasteToFocusedWindow` 只备份恢复剪贴板并发送 `Ctrl+V`，绝不自动发送 `Enter`，防止 AI 误指令直接触发高危操作。

## 4. 原子持久化与损坏自愈

- 所有配置与状态写入经由 `src/main/persistence.ts` 的 `writeJsonAtomic`（写临时文件 + `renameSync`），避免断电/崩溃产生半截 JSON。
- 所有读取经由 `readJsonSafe`：若遇损坏、空文件或截断 JSON，自动重命名隔离为 `*.corrupt.<timestamp>` 并安全回退默认值，不崩溃、不丢失原坏文件以便事后取证。
- `MessageBoard` 解析 JSONL 时逐行容错，跳过损坏行并记录 `corruptedLinesSkipped`。

## 5. Win32 零 Owner 安全停靠

- 彻底弃用跨进程 `GWLP_HWNDPARENT`（避免子窗口脱离、全屏卡死或随壳关闭误杀第三方软件）。
- 星桥退出前自动执行 `dockEngine.releaseAll()`，确保全部原生桌面软件保持独立健壮运行。
