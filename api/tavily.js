const { buildPayload, callTavily } = require("../lib/tavily");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "TAVILY_API_KEY가 설정되지 않았습니다. .env 또는 Vercel 환경 변수를 확인하세요.",
    });
  }

  const body = req.body || {};
  const built = buildPayload(body);

  if (built.error) {
    return res.status(built.status).json({ error: built.error });
  }

  try {
    const result = await callTavily(built.payload, apiKey);

    if (result.error) {
      return res.status(result.status || 502).json({ error: result.error });
    }

    return res.status(200).json(result.data);
  } catch (err) {
    return res.status(502).json({ error: `네트워크 오류: ${err.message}` });
  }
};
