# Run once to create a Kontrolled desktop shortcut.
$ErrorActionPreference="Stop"
$Launcher=Join-Path $PSScriptRoot "Start-Kontrolled.ps1"
$Desktop=[Environment]::GetFolderPath("Desktop")
$Shell=New-Object -ComObject WScript.Shell
$Shortcut=$Shell.CreateShortcut((Join-Path $Desktop "Kontrolled.lnk"))
$Shortcut.TargetPath="powershell.exe"
$Shortcut.Arguments="-NoProfile -ExecutionPolicy Bypass -File `"$Launcher`""
$Shortcut.WorkingDirectory=(Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$Shortcut.Description="Start Docker, n8n and Kontrolled Companion"
$Shortcut.Save()
Write-Host "Created Kontrolled desktop shortcut."
