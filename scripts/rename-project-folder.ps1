param(
  [string]$NewName = "星桥 OneBrain Bridge"
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$currentRoot = Split-Path -Parent $PSScriptRoot
$parentDir = Split-Path -Parent $currentRoot
$oldName = Split-Path -Leaf $currentRoot
$newRoot = Join-Path $parentDir $NewName

if ($oldName -eq $NewName) {
  Write-Host "文件夹已经是最终命名：$currentRoot"
  & (Join-Path $currentRoot "scripts\create-shortcuts.ps1")
  exit 0
}

if (Test-Path $newRoot) {
  throw "目标文件夹已存在：$newRoot"
}

Write-Host "1/3 正在关闭运行中的星桥进程..."
Get-Process -Name electron -EA SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 600

Write-Host "2/3 正在重命名：$oldName -> $NewName ..."
Set-Location $parentDir
try {
  Rename-Item -Path $currentRoot -NewName $NewName -ErrorAction Stop
} catch {
  Write-Warning "重命名被占用（通常是因为反重力或资源管理器正打开该文件夹）。"
  Write-Host "请先在反重力中切换到其他项目/关闭当前工作区窗口，再重新执行本脚本。"
  throw
}

Write-Host "3/3 正在更新桌面快捷方式指向新路径..."
& (Join-Path $newRoot "scripts\create-shortcuts.ps1")

Write-Host "DONE: 新路径为 $newRoot"
Write-Host "正在从新路径拉起星桥 OneBrain Bridge..."
Start-Process -FilePath (Join-Path $newRoot "node_modules\electron\dist\electron.exe") -ArgumentList "`"$(Join-Path $newRoot 'out\main\index.js')`"" -WorkingDirectory $newRoot -WindowStyle Normal
Write-Host "接下来在反重力里打开新文件夹即可看到库名同步为「$NewName」。"
