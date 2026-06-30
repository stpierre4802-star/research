const { fetchNaverNews } = require("../lib/naver");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return res.status(500).json({
      error: "NAVER_CLIENT_ID 또는 NAVER_CLIENT_SECRET이 설정되지 않았습니다.",
    });
  }

  const query = (req.query.query || "").trim();
  if (!query) {
    return res.status(400).json({ error: "query 파라미터는 필수입니다." });
  }

  try {
    const result = await fetchNaverNews(query, clientId, clientSecret, {
      display: parseInt(req.query.display, 10) || 5,
      sort: req.query.sort || "date",
    });

    if (result.error) {
      return res.status(result.status || 502).json({ error: result.error });
    }

    return res.status(200).json(result.data);
  } catch (err) {
    return res.status(502).json({ error: `네트워크 오류: ${err.message}` });
  }
};
