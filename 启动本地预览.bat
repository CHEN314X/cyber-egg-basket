@echo off
cd /d "%~dp0"
set EGG_ADMIN_TOKEN=egg-admin-local-2026
set EGG_LEADERBOARD_AUTO_SYNC=0

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python not found. Please install Python 3.10+ and enable "Add to PATH".
  pause
  exit /b 1
)

python -c "import fastapi, uvicorn, pydantic" >nul 2>nul
if errorlevel 1 (
  echo Installing dependencies from requirements.txt ...
  python -m pip install -r requirements.txt
  if errorlevel 1 (
    echo [ERROR] Failed to install dependencies. Check your network and retry.
    pause
    exit /b 1
  )
)

echo Starting Cyber Egg Basket at http://127.0.0.1:8015
start "" "http://127.0.0.1:8015"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8015
pause
