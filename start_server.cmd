@echo off
title EOFATA Dev Server
set "EOFATA_ROOT=%~dp0"
if not exist "%~dp0start_server.ps1" (
  echo [ERROR] start_server.ps1 not found
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Join-Path $env:EOFATA_ROOT 'start_server.ps1'; Unblock-File -LiteralPath $p -ErrorAction SilentlyContinue; Invoke-Expression ([IO.File]::ReadAllText($p, [Text.Encoding]::UTF8))"
