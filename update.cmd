@echo off
cd /d "C:\Users\admin\WorkBuddy\spaces\2026_11_26_12-58-06\gms-news"
echo Updating GMS news data...
"D:\python\python.exe" scripts/fetch_news.py --all-body --limit 30
echo.
echo Update finished. Press any key to close.
pause >nul
