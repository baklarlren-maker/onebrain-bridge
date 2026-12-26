param(
  [switch]$CheckOnly,
  [switch]$ReinstallDeps,
  [switch]$SkipBuild,
  [switch]$SkipShortcuts
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$parentWorkspace = Split-Path -Parent $root
$machine = $env:COMPUTERNAME
$targetCfgPath = Join-Path $root "config.local.$machine.json"
$exampleCfgPath = Join-Path $root "config.example.json"

Write-Host "=== 星桥 · OneBrain Bridge 新电脑/台式机自适应初始化 ($machine) ===" -ForegroundColor Cyan
Write-Host "工作区路径: $root"

function Resolve-RealAppExe([string]$PathHint) {
  if ([string]::IsNullOrWhiteSpace($PathHint)) { return $null }
  $expanded = [Environment]::ExpandEnvironmentVariables($PathHint)
  if (-not (Test-Path $expanded)) { return $null }
  # Squirrel 安装器快捷方式通常指向 Update.exe，需解包为同目录真实主程序（如 GitHubDesktop.exe）
  if ($expanded -match '[\\/]Update\.exe$') {
    $dir = Split-Path -Parent $expanded
    $direct = Get-ChildItem -Path $dir -Filter "*.exe" -File -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -notin @("Update.exe", "squirrel.exe") } |
      Select-Object -First 1
    if ($direct) { return $direct.FullName }
    $appSub = Get-ChildItem -Path $dir -Filter "app-*" -Directory -ErrorAction SilentlyContinue |
      Sort-Object Name -Descending |
      Select-Object -First 1
    if ($appSub) {
      $subExe = Get-ChildItem -Path $appSub.FullName -Filter "*.exe" -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notin @("Update.exe", "squirrel.exe") } |
        Select-Object -First 1
      if ($subExe) { return $subExe.FullName }
    }
    return $null
  }
  return $expanded
}

function Expand-SoftwareRoots([string[]]$RelativePatterns) {
  $driveRoots = @("C:\Program Files", "D:\Program Files", "D:\Software", "E:\Software", "F:\Software")
  $out = New-Object System.Collections.Generic.List[string]
  foreach ($dr in $driveRoots) {
    foreach ($rel in $RelativePatterns) {
      $out.Add((Join-Path $dr $rel))
    }
  }
  return $out.ToArray()
}

function Find-AppExe([string[]]$CandidatePaths, [string[]]$ShortcutKeywords) {
  foreach ($raw in $CandidatePaths) {
    $resolved = Resolve-RealAppExe $raw
    if ($resolved) { return $resolved }
  }
  # 从开始菜单与桌面快捷方式反查真实安装路径
  $menuDirs = @(
    [Environment]::GetFolderPath("StartMenu"),
    [Environment]::GetFolderPath("CommonStartMenu"),
    [Environment]::GetFolderPath("Desktop")
  ) | Where-Object { $_ -and (Test-Path $_) }
  if ($ShortcutKeywords.Count -gt 0 -and $menuDirs.Count -gt 0) {
    $wsh = New-Object -ComObject WScript.Shell
    foreach ($dir in $menuDirs) {
      $lnks = Get-ChildItem -Path $dir -Filter "*.lnk" -Recurse -ErrorAction SilentlyContinue
      foreach ($lnk in $lnks) {
        if ($lnk.BaseName -match 'Uninstall|卸载') { continue }
        foreach ($kw in $ShortcutKeywords) {
          if ($lnk.BaseName -like "*$kw*") {
            try {
              $tp = $wsh.CreateShortcut($lnk.FullName).TargetPath
              if ($tp -and ($tp -match '\.exe$')) {
                $real = Resolve-RealAppExe $tp
                if ($real) { return $real }
              }
            } catch {}
          }
        }
      }
    }
  }
  return $null
}

# 1. 选择配置基线：优先复用本机已有配置 -> 其次继承随文件夹拷过来的旧机 config.local.*.json -> 最后回退 config.example.json
$sourceCfgPath = $exampleCfgPath
if (Test-Path $targetCfgPath) {
  $sourceCfgPath = $targetCfgPath
  Write-Host "[1/5] 已检测到当前电脑专属配置: $(Split-Path -Leaf $targetCfgPath)" -ForegroundColor Green
} else {
  $otherLocals = Get-ChildItem -Path $root -Filter "config.local*.json" -File -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -ne $targetCfgPath } |
    Sort-Object LastWriteTime -Descending
  if ($otherLocals -and $otherLocals.Count -gt 0) {
    $sourceCfgPath = $otherLocals[0].FullName
    Write-Host "[1/5] 发现随目录迁移的原电脑配置 $(Split-Path -Leaf $sourceCfgPath)，将自动继承业务配置并重映射本机软件路径..." -ForegroundColor Yellow
  } else {
    Write-Host "[1/5] 未发现历史本机配置，将基于 config.example.json 生成 config.local.$machine.json..." -ForegroundColor Yellow
  }
}

$cfg = Get-Content $sourceCfgPath -Raw -Encoding UTF8 | ConvertFrom-Json

# 2. 自动探测新电脑上的核心软件真实 .exe 路径
$probeSpec = @{
  antigravity = @{
    paths = @($cfg.apps.antigravity.exe, "%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe") +
      (Expand-SoftwareRoots @("Antigravity\Antigravity.exe", "Antigravity\App\Antigravity.exe"))
    kws = @("Antigravity")
  }
  doubao = @{
    paths = @($cfg.apps.doubao.exe, "%LOCALAPPDATA%\Doubao\Application\Doubao.exe", "%LOCALAPPDATA%\Programs\Doubao\Doubao.exe") +
      (Expand-SoftwareRoots @("Doubao\Doubao.exe", "Doubao\Application\Doubao.exe"))
    kws = @("豆包", "Doubao")
  }
  gemini = @{
    paths = @($cfg.apps.gemini.exe, "%LOCALAPPDATA%\Google\Gemini\Gemini.exe", "%LOCALAPPDATA%\Programs\Gemini\Gemini.exe") +
      (Expand-SoftwareRoots @("Gemini\Gemini.exe", "Gemini\App\Gemini.exe"))
    kws = @("Gemini")
  }
  feishu = @{
    paths = @($cfg.apps.feishu.exe, "%LOCALAPPDATA%\Feishu\Feishu.exe", "%LOCALAPPDATA%\Lark\Lark.exe") +
      (Expand-SoftwareRoots @("Feishu\Feishu.exe", "飞书\Feishu\Feishu.exe", "飞书\Feishu.exe"))
    kws = @("飞书", "Feishu", "Lark")
  }
  obsidian = @{
    paths = @($cfg.apps.obsidian.exe, "%LOCALAPPDATA%\Programs\Obsidian\Obsidian.exe") +
      (Expand-SoftwareRoots @("Obsidian\Obsidian.exe"))
    kws = @("Obsidian")
  }
  githubDesktop = @{
    paths = @($cfg.apps.githubDesktop.exe, "%LOCALAPPDATA%\GitHubDesktop\GitHubDesktop.exe") +
      (Expand-SoftwareRoots @("GitHub Desktop\GitHubDesktop\GitHubDesktop.exe", "GitHubDesktop\GitHubDesktop.exe"))
    kws = @("GitHub Desktop", "GitHubDesktop")
  }
}

Write-Host "[2/5] 探测本机外部协同工具安装路径:" -ForegroundColor Cyan
foreach ($key in @("antigravity", "doubao", "gemini", "feishu", "obsidian", "githubDesktop")) {
  $spec = $probeSpec[$key]
  $found = Find-AppExe $spec.paths $spec.kws
  if ($found) {
    $cfg.apps.$key.exe = $found
    if ($key -eq "antigravity" -and $cfg.apps.antigravity2) {
      $cfg.apps.antigravity2.exe = $found
    }
    Write-Host "  [OK] $key -> $found" -ForegroundColor Green
  } else {
    Write-Host "  [WARN] $key 未自动探测到安装路径（保留: $($cfg.apps.$key.exe)）" -ForegroundColor DarkYellow
  }
}

$vpnCandidates = @($cfg.vpn.exe, "%LOCALAPPDATA%\Programs\Clash Verge\clash-verge.exe", "%LOCALAPPDATA%\Programs\Clash Verge\Clash Verge.exe") +
  (Expand-SoftwareRoots @(
    "Clash Verge\clash-verge.exe",
    "Clash Verge\Clash Verge.exe",
    "VPN\Clash Verge\Clash Verge.exe",
    "VPN\Clash Party\Clash Party.exe",
    "VPN\farmer\farmer.exe"
  ))
$vpnFound = Find-AppExe $vpnCandidates @("Clash Verge", "Clash Party", "FlClash", "farmer")
if ($vpnFound) {
  $cfg.vpn.exe = $vpnFound
  Write-Host "  [OK] VPN Client -> $vpnFound" -ForegroundColor Green
}

function Remap-MigratedPath([string]$RawPath) {
  if ([string]::IsNullOrWhiteSpace($RawPath) -or $RawPath -eq ".") { return $RawPath }
  $exp = [Environment]::ExpandEnvironmentVariables($RawPath)
  if (Test-Path $exp) { return $exp }
  $leaf = Split-Path -Leaf $exp
  $candidate1 = Join-Path $parentWorkspace $leaf
  $parentDir = Split-Path -Parent $exp
  $parentLeaf = if ($parentDir) { Split-Path -Leaf $parentDir } else { "" }
  $candidate2 = if ($parentLeaf) { Join-Path (Join-Path $parentWorkspace $parentLeaf) $leaf } else { "" }
  if ($leaf -eq (Split-Path -Leaf $root)) { return "." }
  if (Test-Path $candidate1) { return $candidate1 }
  if ($candidate2 -and (Test-Path $candidate2)) { return $candidate2 }
  return $null
}

# 自动修正随父级工作文件夹一起迁移的兄弟 Git 仓库路径
if ($cfg.repos) {
  foreach ($repo in $cfg.repos) {
    if ($repo.path -eq ".") { continue }
    $mapped = Remap-MigratedPath $repo.path
    if ($mapped) { $repo.path = $mapped }
  }
}

# 自动修正 Obsidian Vaults 路径并融合本机 obsidian.json 已注册主库
if ($cfg.apps.obsidian) {
  $vaultList = New-Object System.Collections.Generic.List[string]
  $seenVaults = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

  $obsJsonPath = Join-Path $env:APPDATA "obsidian\obsidian.json"
  if (Test-Path $obsJsonPath) {
    try {
      $obsMeta = Get-Content $obsJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($obsMeta.vaults) {
        $props = $obsMeta.vaults.PSObject.Properties | Sort-Object { if ($_.Value.open) { 0 } else { 1 } }
        foreach ($p in $props) {
          $vp = $p.Value.path
          if ($vp -and (Test-Path $vp) -and $seenVaults.Add($vp)) {
            $vaultList.Add($vp)
          }
        }
      }
    } catch {}
  }

  if ($cfg.apps.obsidian.vaults) {
    foreach ($oldV in $cfg.apps.obsidian.vaults) {
      $mappedV = Remap-MigratedPath $oldV
      if ($mappedV -and (Test-Path $mappedV) -and $seenVaults.Add($mappedV)) {
        $vaultList.Add($mappedV)
      }
    }
  }

  if ($vaultList.Count -gt 0) {
    $cfg.apps.obsidian.vaults = $vaultList.ToArray()
    Write-Host "  [OK] Obsidian Vaults -> 已自动对齐 $($vaultList.Count) 个本机知识库" -ForegroundColor Green
  }
}

if ($CheckOnly) {
  Write-Host "[CHECK_ONLY] 预览完成，未写入磁盘文件。" -ForegroundColor Cyan
  exit 0
}

$jsonOut = $cfg | ConvertTo-Json -Depth 8
Set-Content -Path $targetCfgPath -Value $jsonOut -Encoding UTF8
Write-Host "  -> 已保存本机配置: $targetCfgPath" -ForegroundColor Green

# 3. 将项目内自包含派单技能同步至本机全局 ~/.agents/skills/（方便其他项目窗口也能跨窗向星桥派单）
Write-Host "[3/5] 同步星桥总控派单技能至本机全局 ~/.agents/skills/ ..." -ForegroundColor Cyan
$wsSkillDir = Join-Path $root ".agents\skills\onebrain-bridge-dispatch"
$globalSkillDir = Join-Path $env:USERPROFILE ".agents\skills\onebrain-bridge-dispatch"
New-Item -ItemType Directory -Force -Path $globalSkillDir | Out-Null
Copy-Item -Path (Join-Path $wsSkillDir "SKILL.md") -Destination (Join-Path $globalSkillDir "SKILL.md") -Force
Copy-Item -Path (Join-Path $wsSkillDir "starbridge.ps1") -Destination (Join-Path $globalSkillDir "starbridge.ps1") -Force
Write-Host "  -> 已同步全局技能: $globalSkillDir" -ForegroundColor Green

# 4. 检查依赖并执行编译与单测校验
Push-Location $root
try {
  $electronBin = Join-Path $root "node_modules\electron\dist\electron.exe"
  if ($ReinstallDeps -or (-not (Test-Path $electronBin))) {
    Write-Host "[4/5] 正在安装本机 Node / Electron 依赖 (npm.cmd install) ..." -ForegroundColor Cyan
    & npm.cmd install
    if ($LASTEXITCODE -ne 0) { throw "npm.cmd install 失败" }
  } else {
    Write-Host "[4/5] 已存在本机 node_modules 与 Electron 二进制，跳过重装。" -ForegroundColor Green
  }

  if (-not $SkipBuild) {
    Write-Host "  -> 执行类型检查、单元回归与生产构建 ..." -ForegroundColor Cyan
    & npm.cmd run typecheck
    if ($LASTEXITCODE -ne 0) { throw "typecheck 失败" }
    & npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw "vitest 单元测试失败" }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "electron-vite build 失败" }
  }
} finally {
  Pop-Location
}

# 5. 生成新电脑桌面快捷方式
if (-not $SkipShortcuts) {
  Write-Host "[5/5] 生成桌面快捷方式（「星桥 OneBrain Bridge」与「飞书妙记」）..." -ForegroundColor Cyan
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root "scripts\create-shortcuts.ps1")
} else {
  Write-Host "[5/5] 已按参数跳过生成桌面快捷方式。" -ForegroundColor DarkGray
}

Write-Host "=== 初始化全部完成！双击桌面「星桥 OneBrain Bridge」或运行 npm.cmd start 即可点火舰桥 ===" -ForegroundColor Green
