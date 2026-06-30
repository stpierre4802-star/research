const { handleKakaoRequest, isKakaoConfigured } = require("../lib/kakao");

module.exports = async function handler(req, res) {
  const action = req.query.action || "status";

  if (action === "status" && req.method === "GET" && !isKakaoConfigured(process.env)) {
    return res.status(200).json({ configured: false, connected: false });
  }

  try {
    const result = await handleKakaoRequest(process.env, req);

    if (result.setCookie) {
      res.setHeader("Set-Cookie", result.setCookie);
    }
    if (result.redirect) {
      if (typeof res.redirect === "function") {
        return res.redirect(result.status || 302, result.redirect);
      }
      res.writeHead(result.status || 302, {
        Location: result.redirect,
        ...(result.setCookie ? { "Set-Cookie": result.setCookie } : {}),
      });
      return res.end();
    }
    return res.status(result.status || 200).json(result.body || {});
  } catch (err) {
    return res.status(502).json({ error: "카카오 처리 오류: " + err.message });
  }
};
