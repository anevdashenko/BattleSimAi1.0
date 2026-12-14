@echo off
setlocal
cd /d "%~dp0"

echo Starting Vite and opening the browser...
call npm run dev -- --open
endlocal
