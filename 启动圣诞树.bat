@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动《极光星夜 · 致徐小姐》3D 圣诞树...
start "" "http://127.0.0.1:4173"
call npx vite preview --host 127.0.0.1 --port 4173
pause
