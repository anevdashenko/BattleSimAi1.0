@echo off
setlocal
cd /d "%~dp0"

echo Installing dependencies...
call npm install
if errorlevel 1 (
  echo npm install failed.
  exit /b 1
)

echo Building project...
call npm run build
if errorlevel 1 (
  echo npm run build failed.
  exit /b 1
)

echo Done.
endlocal
