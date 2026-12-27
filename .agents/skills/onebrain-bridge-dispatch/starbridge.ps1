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
$token = [string]$desc.token

function Assert-BridgeAlive([System.Exception]$InnerError) {
  $procPid = 0
  if ($desc.PSObject.Properties.Name -contains "pid" -and $desc.pid) {
    $procPid = [int]$desc.pid
  }
  if ($procPid -gt 0) {
    $alive = Get-Process -Id $procPid -ErrorAction SilentlyContinue
    if (-not $alive) {
      throw "星桥 Bridge 当前未运行（上次记录的进程 PID=$procPid 已退出，端口 $($desc.port) 未监听）。请重新启动桌面上的「星桥 OneBrain Bridge」后再执行派单。"
    }
  }
  throw "无法连接本地星桥 Bridge（$base）：$($InnerError.Message)"
}

# 兼容 Windows PowerShell 5.1：强制绕过全局系统 HTTP 代理，直连 127.0.0.1 环回端口
function Invoke-LoopbackJson([string]$Method, [string]$Uri, [hashtable]$Payload = $null) {
  try {
    $req = [System.Net.HttpWebRequest]::Create($Uri)
    $req.Method = $Method
    $req.Proxy = $null
    $req.Timeout = 15000
    $req.ReadWriteTimeout = 15000
    $req.Headers.Add("Authorization", "Bearer $token")
    if ($null -ne $Payload) {
      $jsonBody = $Payload | ConvertTo-Json -Compress -Depth 6
      $bytes = [Text.Encoding]::UTF8.GetBytes($jsonBody)
      $req.ContentType = "application/json; charset=utf-8"
      $req.ContentLength = $bytes.Length
      $reqStream = $req.GetRequestStream()
      $reqStream.Write($bytes, 0, $bytes.Length)
      $reqStream.Close()
    }
    $resp = [System.Net.HttpWebResponse]$req.GetResponse()
    $reader = New-Object System.IO.StreamReader($resp.GetResponseStream(), [Text.Encoding]::UTF8)
    $rawText = $reader.ReadToEnd()
    $reader.Close()
    $resp.Close()
    if ([string]::IsNullOrWhiteSpace($rawText)) { return @{} }
    return ($rawText | ConvertFrom-Json)
  } catch [System.Net.WebException] {
    $webResp = $_.Exception.Response
    if ($null -ne $webResp) {
      $errReader = New-Object System.IO.StreamReader($webResp.GetResponseStream(), [Text.Encoding]::UTF8)
      $errBody = $errReader.ReadToEnd()
      $errReader.Close()
      throw "星桥 Bridge 返回 HTTP 错误 ($(([int]$webResp.StatusCode)))：$errBody"
    }
    Assert-BridgeAlive $_.Exception
  } catch {
    Assert-BridgeAlive $_.Exception
  }
}

switch ($Action) {
  "health" {
    Invoke-LoopbackJson "GET" "$base/health" | ConvertTo-Json -Depth 5
  }
  "git-summary" {
    Invoke-LoopbackJson "GET" "$base/git/summary" | ConvertTo-Json -Depth 6
  }
  "board-list" {
    $q = if ($OpenOnly) { "?status=open" } else { "" }
    Invoke-LoopbackJson "GET" "$base/board$q" | ConvertTo-Json -Depth 6
  }
  "board-update" {
    if (-not $TaskId) { throw "缺少 -TaskId 工单编号" }
    $p = @{}
    if ($Status) { $p.status = $Status }
    if ($Resolution) { $p.resolution = $Resolution }
    if ($RiskLevel) { $p.riskLevel = $RiskLevel }
    if ($Artifacts.Count -gt 0) { $p.artifacts = $Artifacts }
    Invoke-LoopbackJson "POST" "$base/board/$TaskId/status" $p | ConvertTo-Json -Depth 6
  }
  "board-delete" {
    if (-not $TaskId) { throw "缺少 -TaskId 工单编号" }
    Invoke-LoopbackJson "DELETE" "$base/board/$TaskId" | ConvertTo-Json -Depth 5
  }
  "board-clear-done" {
    Invoke-LoopbackJson "POST" "$base/board/clear-done" @{} | ConvertTo-Json -Depth 5
  }
  "dispatch" {
    if (-not $Text) { throw "缺少 -Text 派单内容" }
    Invoke-LoopbackJson "POST" "$base/dispatch" @{ to = $To; text = $Text; from = $From } | ConvertTo-Json -Depth 5
  }
  "deck" {
    Invoke-LoopbackJson "POST" "$base/deck" @{ deck = $Deck } | ConvertTo-Json -Depth 5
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
    Invoke-LoopbackJson "POST" "$base/board" $p | ConvertTo-Json -Depth 5
  }
  "fx" {
    Invoke-LoopbackJson "POST" "$base/fx" @{ type = $FxType; fromSlot = "command"; toSlot = $To; label = $Text } | ConvertTo-Json -Depth 5
  }
}
