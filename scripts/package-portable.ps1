# Builds the release exe and puts the portable distribution in dist-portable\
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

npx tauri build --no-bundle
if ($LASTEXITCODE -ne 0) { throw 'tauri build failed' }

$out = Join-Path $root 'dist-portable'
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item (Join-Path $root 'src-tauri\target\release\mditor.exe') (Join-Path $out 'mditor.exe') -Force
Copy-Item (Join-Path $root 'scripts\welcome.md') (Join-Path $out 'mditor 사용법.md') -Force

$size = [math]::Round((Get-Item (Join-Path $out 'mditor.exe')).Length / 1MB, 1)
Write-Host "포터블 배포본: $out\mditor.exe ($size MB)"
