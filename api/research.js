const { runResearchWithReport } = require("../lib/research");
const { saveReport } = require("../lib/reports-db");
const { sendReportToKakao } = require("../lib/kakao");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = req.body || {};
  const keyword = (body.keyword || body.query || "").trim();

  try {
    const result = await runResearchWithReport(process.env, keyword, {
      max_results: body.max_results || 5,
    });

    if (result.error && result.status) {
      return res.status(result.status).json(result);
    }

    if (
      result.report &&
      (result.report.title || result.report.summary || result.report.content)
    ) {
      const saveResult = await saveReport(process.env, keyword, result.report);

      if (saveResult.error) {
        result.save_error = saveResult.error;
      } else if (saveResult.saved) {
        result.saved_report = saveResult.saved;

        const kakaoResult = await sendReportToKakao(
          process.env,
          req,
          saveResult.saved
        );

        if (kakaoResult.ok) {
          result.kakao_sent = true;
          result.kakao_message = kakaoResult.message;
          if (kakaoResult.setCookie) {
            res.setHeader("Set-Cookie", kakaoResult.setCookie);
          }
        } else if (kakaoResult.login_required) {
          result.kakao_login_required = true;
          result.kakao_login_url = kakaoResult.login_url;
        } else if (kakaoResult.skipped) {
          result.kakao_skipped = true;
          result.kakao_error = kakaoResult.error;
        } else if (kakaoResult.error && !kakaoResult.skipped) {
          result.kakao_error = kakaoResult.error;
        }
      }
    }

    return res.status(200).json(result);
  } catch (err) {
    return res.status(502).json({ error: "네트워크 오류: " + err.message });
  }
};
