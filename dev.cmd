@echo off
rem Starts the real app in development mode (window + tray), with the VS 2019 build environment.
call "C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
set PATH=%USERPROFILE%\.cargo\bin;%PATH%
cd /d "%~dp0ui"
npx tauri %*
