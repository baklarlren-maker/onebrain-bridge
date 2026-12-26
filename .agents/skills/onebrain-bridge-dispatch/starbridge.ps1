param(
  [ValidateSet("health", "dispatch", "deck", "board", "board-list", "board-update", "board-delete", "board-clear-done", "git-summary", "fx")]
  [string]$Action = "health",
  [string]$To = "doubao",
  [string]$Text = "",
  [string]$Title = "",
  [int]$Deck = 1,
  [string]$FxType = "beam",
  [string]$From = "反重力总控",
  [string]$TaskId = "",
  [ValidateSet("", "queued", "pasted", "running", "review", "done")]
  [string]$Status = "",
  [string]$Resolution = "",
  [ValidateSet("", "L1", "L2", "L3")]
  [string]$RiskLevel = "",
  [string[]]$Artifacts = @(),
  [switch]$OpenOnly
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$descPath = Join-Path $env:LOCALAPPDATA "OneBrainBridge\bridge.json"
if (-not (Test-Path $descPath)) {
  throw "未检测到运行中的星桥 Bridge（缺少 $descPath）。请先启动「星桥 OneBrain Bridge」。"
}
$desc = Get-Content $descPath -Raw -Encoding UTF8 | ConvertFrom-Json
$base = "http://127.0.0.1:$($desc.port)"
$headers = @{ Authorization = "Bearer $($desc.token)" }

function Send-Utf8Post([string]$Uri, [hashtable]$Payload) {
  $body = $Payload | ConvertTo-Json -Compress -Depth 6
  $bytes = [Text.Encoding]::UTF8.GetBytes($body)
  return Invoke-RestMethod -Uri $Uri -Headers $headers -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes
}

switch ($Action) {
  "health" {
    Invoke-RestMethod -Uri "$base/health" -Headers $headers -Method Get | ConvertTo-Json -Depth 5
  }
  "git-summary" {
    Invoke-RestMethod -Uri "$base/git/summary" -Headers $headers -Method Get | ConvertTo-Json -Depth 6
  }
  "board-list" {
    $q = if ($OpenOnly) { "?status=open" } else { "" }
    Invoke-RestMethod -Uri "$base/board$q" -Headers $headers -Method Get | ConvertTo-Json -Depth 6
  }
  "board-update" {
    if (-not $TaskId) { throw "缺少 -TaskId 工单编号" }
    $p = @{}
    if ($Status) { $p.status = $Status }
    if ($Resolution) { $p.resolution = $Resolution }
    if ($RiskLevel) { $p.riskLevel = $RiskLevel }
    if ($Artifacts.Count -gt 0) { $p.artifacts = $Artifacts }
    Send-Utf8Post "$base/board/$TaskId/status" $p | ConvertTo-Json -Depth 6
  }
  "board-delete" {
    if (-not $TaskId) { throw "缺少 -TaskId 工单编号" }
    Invoke-RestMethod -Uri "$base/board/$TaskId" -Headers $headers -Method Delete | ConvertTo-Json -Depth 5
  }
  "board-clear-done" {
    Send-Utf8Post "$base/board/clear-done" @{} | ConvertTo-Json -Depth 5
  }
  "dispatch" {
    if (-not $Text) { throw "缺少 -Text 派单内容" }
    Send-Utf8Post "$base/dispatch" @{ to = $To; text = $Text; from = $From } | ConvertTo-Json -Depth 5
  }
  "deck" {
    Send-Utf8Post "$base/deck" @{ deck = $Deck } | ConvertTo-Json -Depth 5
  }
  "board" {
    $p = @{
      from = $From
      to = $To
      kind = "system"
      text = $Text
      status = if ($Status) { $Status } else { "done" }
    }
    if ($Title) { $p.title = $Title }
    if ($Resolution) { $p.resolution = $Resolution }
    if ($RiskLevel) { $p.riskLevel = $RiskLevel }
    if ($Artifacts.Count -gt 0) { $p.artifacts = $Artifacts }
    Send-Utf8Post "$base/board" $p | ConvertTo-Json -Depth 5
  }
  "fx" {
    Send-Utf8Post "$base/fx" @{ type = $FxType; fromSlot = "command"; toSlot = $To; label = $Text } | ConvertTo-Json -Depth 5
  }
}
