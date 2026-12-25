@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python "Install CORNER Arena.pyz"
) else (
  py -3 "Install CORNER Arena.pyz"
)
if errorlevel 1 (
  echo Check that Python 3.8 or newer is installed.
  pause
)
