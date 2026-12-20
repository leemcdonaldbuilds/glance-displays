@echo off
rem Runs cargo inside the Visual Studio 2019 Build Tools environment.
rem Rust otherwise picks the VS 2022 linker, whose C++ libraries are not installed on this PC.
call "C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
set PATH=%USERPROFILE%\.cargo\bin;%PATH%
cargo %*
