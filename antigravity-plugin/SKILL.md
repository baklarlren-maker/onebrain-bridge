---
name: onebrain-bridge-dispatch
description: "星桥·多工具统一工作台（OneBrain Bridge）总控派单与舰桥协同技能。当用户在反重力总控里要求将任务派给豆包、Gemini、反重力第二窗口，切换工作台甲板、播报任务状态到舰桥共享留言板，或触发星桥科幻交互光束时激活。"
---

# 星桥派单（OneBrain Bridge Dispatch）

当你在左侧「反重力 · 总控」里收到用户要求向其他 AI 引擎派单或操控星桥时，使用本技能随附脚本 `starbridge.ps1`。

## 核心规则（人工在环 HITL）

1. **派给豆包 / Gemini**：调用 `starbridge.ps1 -Action dispatch -To doubao|gemini -Text "..."`。星桥会自动切到对应甲板、发射派单光束、激活目标窗口、无痕粘贴文本并还原原剪贴板——**绝不自动按回车**，由用户在目标框确认后再发。
2. **派给反重力其他会话**：优先使用官方 `ConversationService`（`CreateConversation`）真自动派单，并调用 `starbridge.ps1 -Action board` 将派单记录写入舰桥共享留言板 + 触发光束动画。
3. **共享任务留言板**：关键阶段完成、交接或产出文件时，写入一条留言板记录方便多工具共享上下文。

## 命令用法

```powershell
# 检查星桥在线状态
powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\starbridge.ps1" -Action health

# 派单给豆包（半自动粘贴，不回车）
powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\starbridge.ps1" -Action dispatch -To doubao -Text "请帮我润色这段开篇文案..."

# 派单给 Gemini
powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\starbridge.ps1" -Action dispatch -To gemini -Text "请从多学科视角给这 3 个世界观设定挑刺..."

# 切换甲板（1=AI指挥 2=知识与代码 3=情报雷达 4=会议转写）
powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\starbridge.ps1" -Action deck -Deck 2

# 往舰桥共享留言板发一条状态记录
powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\starbridge.ps1" -Action board -To "写小说" -Text "第 1 卷第 1 章细纲已就绪"
```
