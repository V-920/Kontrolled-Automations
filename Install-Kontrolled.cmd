@echo off
setlocal
echo Starting Kontrolled Windows setup...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0platform\scripts\Install-Kontrolled.ps1"
if errorlevel 1 (
  echo.
  echo Setup stopped. Check the installer log under %%LOCALAPPDATA%%\Kontrolled\logs.
  pause
)
endlocal
