@echo off
chcp 65001 >nul 2>&1
cd /d "%~dp0"

echo.
echo ========================================
echo  Vercel 배포 — stpierre4802-star/research
echo ========================================
echo.
echo  1) 아래 주소에서 GitHub 저장소 Import
echo     https://vercel.com/new/import?s=https://github.com/stpierre4802-star/research
echo.
echo  2) Framework Preset: Other (빌드 명령 비움)
echo.
echo  3) Environment Variables (.env.sample 참고):
echo     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
echo     TAVILY_API_KEY, NAVER_CLIENT_ID, NAVER_CLIENT_SECRET
echo     GEMINI_API_KEY, GEMINI_MODEL
echo     APP_BASE_URL, KAKAO_REST_API_KEY, KAKAO_REDIRECT_URI
echo     (Client Secret 사용 시) KAKAO_CLIENT_SECRET
echo.
echo  4) Environment Variables 예시 (Production):
echo     APP_BASE_URL=https://research-leohyeong.vercel.app
echo     KAKAO_REDIRECT_URI=https://research-leohyeong.vercel.app/api/kakao/callback
echo     (변경 후 Vercel Redeploy 필요)
echo.
echo  CLI 로그인 후 배포: npx vercel login ^&^& npx vercel --prod
echo.

start "" "https://vercel.com/new/import?s=https://github.com/stpierre4802-star/research"
