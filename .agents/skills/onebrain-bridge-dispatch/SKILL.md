---
name: onebrain-bridge-dispatch
description: "星桥·多工具统一工作台（OneBrain Bridge）总控派单、任务板自治闭环与舰桥协同技能。当用户在反重力总控里要求将任务派给豆包、Gemini、反重力第二窗口，接管并自动分诊处理任务板工单、查询各仓 Git 状态、切换工作台甲板、播报或更新任务板状态，或触发星桥科幻交互光束时激活。"
---

# 星桥总控派单与任务板自治闭环（OneBrain Bridge Dispatch v4.6）

当你在左侧「反重力 · 总控」里收到用户要求向其他 AI 引擎派单、操控星桥或点击「🤖 主 Agent 智能接管」处理共享任务板时，使用同目录下的随附脚本 `starbridge.ps1`（自动读取 `%LOCALAPPDATA%\OneBrainBridge\bridge.json` 的动态端口与 Bearer Token）。

## 核心规则：三级自治护栏（L1 / L2 / L3）

1. **L1 低风险全自动执行（无需打断用户）**：
   - 拉取未结案任务（`-Action board-list -OpenOnly`）与全仓 Git 状态（`-Action git-summary`）；
   - 自动清理重复或已过时的测试工单（`-Action board-delete -TaskId <id>`）；
   - 执行只读代码/文档扫描、拉取项目进度、整理逐字稿/情报摘要、撰写本地文档草稿，完成后调用 `-Action board-update -TaskId <id> -Status done -RiskLevel L1 -Resolution "..." -Artifacts @("...")` 自动结案并挂链产物。
2. **L2 跨引擎协同路由（人工在环半自动粘贴）**：
   - 需要中文润色/口播创意扩写：调用 `-Action dispatch -To doubao -Text "..."`（星桥自动切甲板、发射光束、无痕粘贴并还原原剪贴板，**绝不自动按回车**）；
   - 需要 M8 独立严苛审稿挑刺：调用 `-Action dispatch -To gemini -Text "..."`；
   - 派发后立刻将原工单更新为 `running` 或 `review`。
3. **L3 不可逆/外发动作必须留人工确认**：
   - 公开仓 `git push`、删除真实业务文件、对外发布等高敏动作：先完成本地零泄露核验与改动摘要，将工单更新为 `-Status review -RiskLevel L3 -Resolution "已完成零泄露核验，请点击底栏任务滚动条或框顶 Git 胶囊确认执行"`，交由用户在星桥 UI 或 GitHub Desktop 一键确认。

## 命令用法

> 将下方 `<SKILL_DIR>` 替换为本 `SKILL.md` 所在目录（工作区内默认为 `.agents\skills\onebrain-bridge-dispatch`）。

```powershell
# 0. 检查本机星桥运行与鉴权连接状态
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action health

# 1. 拉取全部未结案任务板工单
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action board-list -OpenOnly

# 2. 获取全部受管 Git 仓库实况（待 Commit / Push / Pull / Fetch）
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action git-summary

# 3. 更新工单状态、写入处理结论并挂载产物路径
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action board-update -TaskId "a1b2c3d4" -Status done -RiskLevel L1 -Resolution "已完成进展梳理" -Artifacts @("D:\path\to\report.md")

# 4. 删除重复或过时工单 / 清空全部已结案
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action board-delete -TaskId "a1b2c3d4"
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action board-clear-done

# 5. 派单给豆包 / Gemini（半自动无痕粘贴，不自动按回车）
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action dispatch -To doubao -Text "请帮我润色这段开篇文案..."
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action dispatch -To gemini -Text "请以 M8 严苛审稿视角按 P0/P1 挑刺..."

# 6. 切换甲板（1=AI指挥 2=知识与代码 3=情报雷达 4=会议转写）与触发科幻光束
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action deck -Deck 2
powershell -NoProfile -ExecutionPolicy Bypass -File "<SKILL_DIR>\starbridge.ps1" -Action fx -FxType beam -To doubao -Text "任务已派发"
```
