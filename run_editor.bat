@echo off
setlocal
cd /d "%~dp0"

echo Starting Vite and opening the level editor...
call npm run dev -- --open "/?dev=1"
endlocal
