@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if not exist "%~dp0scripts\serve.mjs" (
  echo Extract ALL files from the ZIP before running this launcher.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Please install Node.js and try again.
  pause
  exit /b 1
)
node "%~dp0scripts\serve.mjs" --open
if errorlevel 1 (
  pause
  exit /b 1
)
