# Saves your ElevenLabs API key into .env.local (git-ignored, never committed).
# Run from the project folder:  & .\scripts\set-elevenlabs-key.ps1
$envFile = Join-Path $PSScriptRoot "..\.env.local"
$secure = Read-Host "Paste your ElevenLabs API key (it will not show)" -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
if (-not $key) { Write-Host "No key entered. Nothing saved."; exit 1 }
$lines = @()
if (Test-Path $envFile) { $lines = Get-Content $envFile | Where-Object { $_ -notmatch '^ELEVENLABS_API_KEY=' } }
$lines += "ELEVENLABS_API_KEY=$key"
[IO.File]::WriteAllLines([IO.Path]::GetFullPath($envFile), [string[]]$lines)
Remove-Variable key, secure
Write-Host "Saved to $([IO.Path]::GetFullPath($envFile))"
