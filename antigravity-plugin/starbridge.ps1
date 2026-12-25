param(
  [ValidateSet("health", "dispatch", "deck", "board", "fx")]
  [string]$Action = "health",
  [string]$To = "doubao",
  [string]$Text = "",
  [int]$Deck = 1,
  [string]$FxType = "beam",
  [string]$From = "反重力总控"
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

switch ($Action) {
  "health" {
    Invoke-RestMethod -Uri "$base/health" -Headers $headers -Method Get | ConvertTo-Json -Depth 5
  }
  "dispatch" {
    if (-not $Text) { throw "缺少 -Text 派单内容" }
    $body = @{ to = $To; text = $Text; from = $From } | ConvertTo-Json -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($body)
    Invoke-RestMethod -Uri "$base/dispatch" -Headers $headers -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes | ConvertTo-Json -Depth 5
  }
  "deck" {
    $body = @{ deck = $Deck } | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri "$base/deck" -Headers $headers -Method Post -ContentType "application/json; charset=utf-8" -Body $body | ConvertTo-Json -Depth 5
  }
  "board" {
    $body = @{ from = $From; to = $To; kind = "system"; text = $Text; status = "done" } | ConvertTo-Json -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($body)
    Invoke-RestMethod -Uri "$base/board" -Headers $headers -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes | ConvertTo-Json -Depth 5
  }
  "fx" {
    $body = @{ type = $FxType; fromSlot = "command"; toSlot = $To; label = $Text } | ConvertTo-Json -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($body)
    Invoke-RestMethod -Uri "$base/fx" -Headers $headers -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes | ConvertTo-Json -Depth 5
  }
}
