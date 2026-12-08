@echo off
cd /d "%~dp0"
echo ========================================================
echo     Gerando pacote .ipk do NX Connect BETA (LG webOS)
echo ========================================================
node tools\empacotar-beta.js
if errorlevel 1 (
  echo.
  echo A geracao do IPK Beta falhou. Veja a mensagem acima.
  pause
  exit /b 1
)
echo.
dir /b nxconnect.tv.beta_*.ipk
pause
