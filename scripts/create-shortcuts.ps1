param(
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath("Desktop")

# 读取本机配置以拿到飞书可执行文件与妙记 URL
$hostCfg = Join-Path $root "config.local.$($env:COMPUTERNAME).json"
$cfgPath = if (Test-Path $hostCfg) { $hostCfg } else { Join-Path $root "config.example.json" }
$cfg = Get-Content $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json

$vbsLauncher = Join-Path $root "scripts\launch-starbridge.vbs"
$electronExe = Join-Path $root "node_modules\electron\dist\electron.exe"
$feishuExe = $cfg.apps.feishu.exe
$minutesUrl = $cfg.apps.feishu.minutesUrl

$stateDir = Join-Path $root ".starbridge-state"
New-Item -ItemType Directory -Force -Path $stateDir | Out-Null
$minutesScript = Join-Path $stateDir "open-feishu-minutes.ps1"
$safeUrl = ($minutesUrl -as [string]).Replace("'", "''")
$safeFeishu = ($feishuExe -as [string]).Replace("'", "''")
$minutesContent = @"
`$ErrorActionPreference = "SilentlyContinue"
`$url = '$safeUrl'
`$feishu = '$safeFeishu'
if (`$feishu -and (Test-Path `$feishu)) {
  if (-not (Get-Process -Name "Feishu","Lark" -EA SilentlyContinue)) {
    Start-Process -FilePath `$feishu
    Start-Sleep -Milliseconds 1200
  }
}
if (`$url -and (`$url -match '^https?://') -and (`$url -notmatch "<your-tenant>")) {
  Start-Process `$url
}
"@
Set-Content -Path $minutesScript -Value $minutesContent -Encoding UTF8

$starbridgeLnk = Join-Path $desktop "星桥 OneBrain Bridge.lnk"
$minutesLnk = Join-Path $desktop "飞书妙记.lnk"

if ($DryRun) {
  Write-Host "DRY_RUN: $starbridgeLnk -> $vbsLauncher"
  Write-Host "DRY_RUN: $minutesLnk -> $minutesScript"
  exit 0
}

$wsh = New-Object -ComObject WScript.Shell

# 1. 桌面快捷方式：星桥 OneBrain Bridge（Electron 本身是 Windows GUI 程序，直启无黑框且避免 SW_HIDE 隐藏窗口）
$mainEntry = Join-Path $root "out\main\index.js"
$s1 = $wsh.CreateShortcut($starbridgeLnk)
$s1.TargetPath = $electronExe
$s1.Arguments = "`"$mainEntry`""
$s1.WorkingDirectory = $root
$s1.WindowStyle = 1
$s1.Description = "星桥 · 多工具统一工作台 —— 一键点火，全链路就绪"
if (Test-Path $electronExe) { $s1.IconLocation = "$electronExe,0" }
$s1.Save()

# 2. 桌面快捷方式：飞书妙记（独立入口）
$s2 = $wsh.CreateShortcut($minutesLnk)
$s2.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$s2.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$minutesScript`""
$s2.WorkingDirectory = $root
$s2.Description = "飞书妙记 · 桌面独立直达入口"
if ($feishuExe -and (Test-Path $feishuExe)) { $s2.IconLocation = "$feishuExe,0" }
$s2.Save()

Write-Host "CREATED: $starbridgeLnk"
Write-Host "CREATED: $minutesLnk"
