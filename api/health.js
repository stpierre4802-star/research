const { getSupabaseConfig } = require("../lib/supabase");
const { getGeminiModel } = require("../lib/gemini");
const { isKakaoConfigured, getKakaoDiagnostics } = require("../lib/kakao");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  return res.status(200).json({
    status: "ok",
    runtime: "vercel-serverless",
    tavily_configured: Boolean(process.env.TAVILY_API_KEY),
    naver_configured: Boolean(
      process.env.NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET
    ),
    gemini_configured: Boolean(process.env.GEMINI_API_KEY),
    gemini_model: getGeminiModel(process.env),
    supabase_configured: Boolean(getSupabaseConfig(process.env)),
    kakao_configured: isKakaoConfigured(process.env),
    kakao: getKakaoDiagnostics(process.env),
    app_base_url: Boolean(process.env.APP_BASE_URL),
  });
};