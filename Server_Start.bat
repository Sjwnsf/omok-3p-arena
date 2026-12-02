@echo off
chcp 65001 > nul
cd /d "%~dp0"
set "OMOK_PORT=3000"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Server_Launcher.ps1"
if errorlevel 1 (
    echo.
    echo [Error] Failed to launch Omok server. Check messages above.
    pause
    exit /b 1
)
exit /b 0
