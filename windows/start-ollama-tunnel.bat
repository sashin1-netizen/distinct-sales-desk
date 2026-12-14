@echo off
REM Windows batch wrapper for start-ollama-tunnel.ps1
REM Double-click this file to start Ollama and the Cloudflare tunnel.
REM Requires: Ollama installed, cloudflared installed, PowerShell 5.1+

setlocal

set TUNNEL_TOKEN=%CLOUDFLARE_TUNNEL_TOKEN%

if "%TUNNEL_TOKEN%"=="" (
  echo No CLOUDFLARE_TUNNEL_TOKEN set. The tunnel will run without a token.
  echo Set it with: setx CLOUDFLARE_TUNNEL_TOKEN your-token
)

powershell -ExecutionPolicy Bypass -File "%~dp0start-ollama-tunnel.ps1"

pause