@echo off
setlocal
cd /d "%~dp0"
title PillSync launcher
echo ================================================
echo   PillSync - first run sets everything up
echo ================================================

where python >nul 2>nul
if errorlevel 1 goto nopython
where npm >nul 2>nul
if errorlevel 1 goto nonode

if not exist backend\.env copy backend\.env.example backend\.env >nul
if not exist frontend\.env copy frontend\.env.example frontend\.env >nul

if exist backend\.venv\Scripts\python.exe goto venvok
echo Creating Python environment...
python -m venv backend\.venv
if errorlevel 1 goto venvfail
:venvok

echo Installing backend packages, first time takes a few minutes...
backend\.venv\Scripts\python.exe -m pip install -q --disable-pip-version-check -r backend\requirements.txt
if errorlevel 1 goto pipfail

if exist frontend\node_modules goto nodeok
echo Installing frontend packages, first time takes a few minutes...
cd frontend
call npm install
if errorlevel 1 goto npmfail
cd ..
:nodeok

echo Starting PillSync...
start "PillSync backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
start "PillSync frontend" cmd /k "cd /d %~dp0frontend && npm run dev"
timeout /t 8 >nul
start http://localhost:5173
echo.
echo PillSync is starting. Two black windows opened. Keep them open while you use the app.
echo Website: http://localhost:5173      API docs: http://localhost:8000/docs
echo Admin login: admin@pillsync.com / Admin@12345
pause
exit /b 0

:nopython
echo [!] Python is not installed. Install Python 3.11 or newer from python.org and tick Add Python to PATH, then run this again.
pause
exit /b 1
:nonode
echo [!] Node.js is not installed. Install the LTS version from nodejs.org, then run this again.
pause
exit /b 1
:venvfail
echo [!] Could not create the Python environment.
pause
exit /b 1
:pipfail
echo [!] pip install failed. Check your internet connection and run this again.
pause
exit /b 1
:npmfail
echo [!] npm install failed. Check your internet connection and run this again.
pause
exit /b 1
