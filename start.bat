@echo off
rem 双击启动 KPPT（Windows）
cd /d "%~dp0"
where kppt >nul 2>nul
if errorlevel 1 goto trypy
kppt serve
goto end

:trypy
where python >nul 2>nul
if errorlevel 1 goto trypy3
python server.py
goto end

:trypy3
where python3 >nul 2>nul
if errorlevel 1 goto nopy
python3 server.py
goto end

:nopy
echo 未找到 Node.js / Python，请安装其一后重试，或直接用浏览器打开 index.html / editor.html。
pause

:end
