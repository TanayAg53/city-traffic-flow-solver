@echo off
setlocal
set "PY_BIN=C:\Users\user\AppData\Local\Python\bin\python3.exe"
if not exist "%PY_BIN%" set "PY_BIN=python"
"%PY_BIN%" -m unittest discover -s tests -v
