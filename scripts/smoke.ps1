param(
  [switch]$LaunchAll,
  [string]$OutReport = ".starbridge-state\smoke-report.json",
  [string]$ShotPath = ""
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  $electron = Join-Path $root "node_modules\electron\dist\electron.exe"
  $entry = Join-Path $root "out\main\index.js"
  if (-not (Test-Path $electron)) { throw "未找到 Electron：$electron" }
  if (-not (Test-Path $entry)) {
    Write-Host "未找到构建产物，先执行 npm run build..."
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "构建失败" }
  }

  $absReport = if ([IO.Path]::IsPathRooted($OutReport)) { $OutReport } else { Join-Path $root $OutReport }
  if (Test-Path $absReport) { Remove-Item $absReport -Force }

  $argsList = @("`"$entry`"", "--smoke", "--smoke-out", "`"$absReport`"")
  if (-not $LaunchAll) { $argsList += "--no-launch" }
  if ($ShotPath) { $argsList += @("--smoke-shot", "`"$ShotPath`"") }

  Write-Host "启动星桥冒烟验证（LaunchAll=$LaunchAll）..."
  $proc = Start-Process -FilePath $electron -ArgumentList $argsList -PassThru
  $ok = $proc.WaitForExit(60000)
  if (-not $ok) {
    $proc.Kill()
    throw "冒烟超时（>60s）"
  }
  if (-not (Test-Path $absReport)) {
    throw "未生成冒烟报告（退出码 $($proc.ExitCode)）"
  }

  $report = Get-Content $absReport -Raw -Encoding UTF8 | ConvertFrom-Json
  Write-Host "=== 冒烟报告 ==="
  Write-Host "主机: $($report.machine) | 模式: $($report.mode) | 屏幕: $($report.displaySig)"
  Write-Host "VPN: $($report.vpn.status) · $($report.vpn.node) $($report.vpn.detail)"
  Write-Host "已扫描仓库数: $($report.repos.Count)"
  foreach ($r in $report.repos) {
    Write-Host "  - $($r.name): $($r.branch) ↑$($r.ahead) ↓$($r.behind) ✎$($r.changes) $($r.error)"
  }
  Write-Host "原生窗口吸附快照 ($($report.managedSnapshots.Count)):"
  foreach ($s in $report.managedSnapshots) {
    Write-Host "  - [$($s.slot)] $($s.processName) hwnd=$($s.hwnd) rect=($($s.rect.x),$($s.rect.y),$($s.rect.w)x$($s.rect.h)) title=$($s.title)"
  }
  if (-not $report.ok) { throw "冒烟报告标记失败" }
  Write-Host "SMOKE_PASS"
} finally {
  Pop-Location
}
