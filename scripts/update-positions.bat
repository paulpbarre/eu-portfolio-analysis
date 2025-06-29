@echo off
REM Update positions manifest on Windows
REM This script updates the manifest when new CSV files are added

echo Updating positions manifest...
cd /d "%~dp0\.."
node scripts\auto-update-positions.cjs %*

echo.
echo Press any key to close...
pause > nul