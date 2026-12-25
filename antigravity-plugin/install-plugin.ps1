$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$target = Join-Path $env:USERPROFILE ".agents\skills\onebrain-bridge-dispatch"
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item -Path (Join-Path $PSScriptRoot "SKILL.md") -Destination (Join-Path $target "SKILL.md") -Force
Copy-Item -Path (Join-Path $PSScriptRoot "starbridge.ps1") -Destination (Join-Path $target "starbridge.ps1") -Force
Write-Host "INSTALLED_SKILL: $target"
