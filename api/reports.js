const { listReports, getReportById } = require("../lib/reports-db");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const id = (req.query.id || "").trim();

    if (id) {
      const result = await getReportById(process.env, id);
      if (result.error) {
        return res.status(result.status || 502).json({ error: result.error });
      }
      return res.status(200).json(result);
    }

    const limit = parseInt(req.query.limit, 10) || 50;
    const result = await listReports(process.env, { limit: limit });

    if (result.error) {
      return res.status(result.status || 502).json({ error: result.error });
    }

    return res.status(200).json(result);
  } catch (err) {
    return res.status(502).json({ error: "네트워크 오류: " + err.message });
  }
};
