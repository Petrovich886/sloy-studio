@echo off
setlocal
pushd "%~dp0"
where py >nul 2>&1
if errorlevel 1 goto python
py -3 -X utf8 start.py
goto end
:python
where python >nul 2>&1
if errorlevel 1 goto missing
python -X utf8 start.py
goto end
:missing
echo Install Python 3.10 or newer and run Start.cmd again.
:end
popd
pause
