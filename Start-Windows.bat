@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python run.py
) else (
  py -3.12 -c "import sys" >nul 2>nul
  if errorlevel 1 (
    py -3 run.py
  ) else (
    py -3.12 run.py
  )
)
if errorlevel 1 (
 echo Launch failed. Check Python 3.12 and internet access for package installation.
 pause
)
