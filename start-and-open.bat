@echo off
setlocal
pushd "%~dp0" || goto failed
where node >nul 2>&1 || goto neednode
where npm >nul 2>&1 || goto neednode
node -e "const [m,n]=process.versions.node.split('.').map(Number);process.exit(m>22||m===22&&n>=14?0:1)" || goto neednode
call npm ls --depth=0 >nul 2>&1
if errorlevel 1 (
 echo Installing missing packages...
 call npm install --include=dev || goto failed
)
call npm start -- --open
if errorlevel 1 goto failed
popd
exit /b 0
:neednode
echo Install Node.js 22.14 or newer with npm, then try again.
:failed
echo Koma could not start. Review the error above.
pause
exit /b 1
