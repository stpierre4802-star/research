const { handleAnalyzeFile } = require("../lib/analyze-file");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const result = await handleAnalyzeFile(process.env, req);
    if (result.error) {
      return res.status(result.status || 502).json({ error: result.error });
    }
    return res.status(200).json(result);
  } catch (err) {
    return res.status(502).json({ error: "파일 분석 오류: " + err.message });
  }
};
