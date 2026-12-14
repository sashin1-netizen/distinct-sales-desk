# Distinct Sales Desk - Windows startup script for Ollama + Cloudflare Tunnel
# Run this script to start Ollama and a secure tunnel to your hosted app.
# Usage: powershell -ExecutionPolicy Bypass -File start-ollama-tunnel.ps1

$ErrorActionPreference = "Stop"

# --- Configuration ---
$OllamaModel = "llama3.2:3b"
$TunnelName = "distinct-sales-desk"
$OllamaPort = 11434
$TunnelToken = ""  # Set your Cloudflare Tunnel token here, or pass via env CLOUDFLARE_TUNNEL_TOKEN

if ($env:CLOUDFLARE_TUNNEL_TOKEN) { $TunnelToken = $env:CLOUDFLARE_TUNNEL_TOKEN }

# --- 1. Start Ollama ---
Write-Host "Starting Ollama..." -ForegroundColor Cyan
$ollamaProc = Get-Process -Name "ollama" -ErrorAction SilentlyContinue
if (-not $ollamaProc) {
    Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Hidden
    Start-Sleep -Seconds 3
}
# Ensure model is available
Write-Host "Ensuring model $OllamaModel is available..." -ForegroundColor Cyan
ollama pull $OllamaModel 2>&1 | Out-Null
Write-Host "Ollama ready on port $OllamaPort" -ForegroundColor Green

# --- 2. Start Cloudflare Tunnel ---
$cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cloudflared) {
    Write-Host "cloudflared not found. Install it from https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" -ForegroundColor Red
    Write-Host "Or run: winget install Cloudflare.cloudflared" -ForegroundColor Yellow
    exit 1
}

Write-Host "Starting Cloudflare Tunnel..." -ForegroundColor Cyan
if ($TunnelToken) {
    Start-Process -FilePath "cloudflared" -ArgumentList "tunnel", "run", "--token", $TunnelToken -WindowStyle Hidden
} else {
    Write-Host "No tunnel token set. Set CLOUDFLARE_TUNNEL_TOKEN or edit this script." -ForegroundColor Yellow
    Write-Host "Starting quick tunnel (temporary URL, not recommended for production)..." -ForegroundColor Yellow
    Start-Process -FilePath "cloudflared" -ArgumentList "tunnel", "--url", "http://localhost:$OllamaPort" -WindowStyle Hidden
}

Write-Host "Tunnel started. Check Cloudflare dashboard for the public URL." -ForegroundColor Green
Write-Host "In the app Settings, set:" -ForegroundColor Cyan
Write-Host "  Ollama URL: https://<your-tunnel-hostname>/v1" -ForegroundColor White
Write-Host "  Ollama model: $OllamaModel" -ForegroundColor White
Write-Host "  Ollama tunnel token: <your-token>" -ForegroundColor White

# --- 3. Health check loop ---
Write-Host "Monitoring connection (Ctrl+C to stop)..." -ForegroundColor Cyan
while ($true) {
    try {
        $resp = Invoke-WebRequest -Uri "http://localhost:$OllamaPort/api/tags" -TimeoutSec 5 -UseBasicParsing
        Write-Host "$(Get-Date -Format 'HH:mm:ss') Ollama OK" -ForegroundColor Green
    } catch {
        Write-Host "$(Get-Date -Format 'HH:mm:ss') Ollama unreachable: $($_.Exception.Message)" -ForegroundColor Red
    }
    Start-Sleep -Seconds 30
}
