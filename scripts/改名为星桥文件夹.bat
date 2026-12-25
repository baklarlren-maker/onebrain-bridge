@echo off
chcp 65001 >nul
echo 正在执行星桥文件夹最终更名（请先在反重力里切出当前文件夹）...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0rename-project-folder.ps1"
pause
