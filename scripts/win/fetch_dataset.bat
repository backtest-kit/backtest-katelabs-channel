@echo off
setlocal
rem Downloads the KateLabs channel dataset https://huggingface.co/datasets/tripolskypetr/katelabs-signals into .\assets:
rem   signals.jsonl    5,330 entry and exit events of the channel, 31 Mar 2025 .. 13 Dec 2026, read by classes\KatelabsChannel.ts
rem   katelabs.jsonl   the 2,550 posts the events were derived from, reference only
rem
rem Usage:
rem   scripts\win\fetch_dataset.bat
rem
rem Environment:
rem   FORCE=1     re-download even if the files already exist
rem
rem Requires: curl.exe (built into Windows 10 1803+) or PowerShell

set "BASE_URL=https://huggingface.co/datasets/tripolskypetr/katelabs-signals/resolve/main"

set "ROOT_DIR=%~dp0..\.."
for %%I in ("%ROOT_DIR%") do set "ROOT_DIR=%%~fI"
set "ASSETS_DIR=%ROOT_DIR%\assets"

if not exist "%ASSETS_DIR%" mkdir "%ASSETS_DIR%"

call :fetch "signals.jsonl"
if errorlevel 1 exit /b 1
call :fetch "katelabs.jsonl"
if errorlevel 1 exit /b 1
exit /b 0

rem --- fetch one file ---------------------------------------------------------
:fetch
set "NAME=%~1"
set "URL=%BASE_URL%/%NAME%"
set "OUT_PATH=%ASSETS_DIR%\%NAME%"
set "PART_PATH=%OUT_PATH%.part"

if not exist "%OUT_PATH%" goto :download
if defined FORCE goto :download
echo %OUT_PATH% already exists, skipping. Set FORCE=1 to re-download.
exit /b 0

rem --- download ---------------------------------------------------------------
:download
echo Downloading %URL%
if exist "%PART_PATH%" del /q "%PART_PATH%"
where curl.exe >nul 2>&1
if errorlevel 1 goto :download_powershell
curl.exe -fL --retry 3 --retry-delay 2 --progress-bar -o "%PART_PATH%" "%URL%"
if errorlevel 1 goto :download_failed
goto :verify

:download_powershell
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; (New-Object Net.WebClient).DownloadFile('%URL%', '%PART_PATH%')"
if errorlevel 1 goto :download_failed

rem --- verify -----------------------------------------------------------------
:verify
if not exist "%PART_PATH%" goto :download_failed
for %%I in ("%PART_PATH%") do if %%~zI EQU 0 goto :download_failed
move /y "%PART_PATH%" "%OUT_PATH%" >nul
if errorlevel 1 goto :download_failed
for %%I in ("%OUT_PATH%") do echo Done: %%~fI (%%~zI bytes)
exit /b 0

rem --- errors -----------------------------------------------------------------
:download_failed
echo Error: download of %NAME% failed. >&2
if exist "%PART_PATH%" del /q "%PART_PATH%"
exit /b 1
