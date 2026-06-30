const KAKAO_AUTH_URL = "https://kauth.kakao.com/oauth/authorize";
const KAKAO_TOKEN_URL = "https://kauth.kakao.com/oauth/token";
const KAKAO_MEMO_URL = "https://kapi.kakao.com/v2/api/talk/memo/default/send";
const KAKAO_SCOPE = "talk_message";
const COOKIE_NAME = "kakao_auth";
const SUMMARY_MAX = 120;
const TEXT_MAX = 200;

function getKakaoConfig(env) {
  return {
    restApiKey: (env.KAKAO_REST_API_KEY || "").trim(),
    clientSecret: (env.KAKAO_CLIENT_SECRET || "").trim(),
    redirectUri: (env.KAKAO_REDIRECT_URI || "").trim().replace(/\/$/, ""),
  };
}

function getAppBaseUrl(env) {
  return (env.APP_BASE_URL || "").replace(/\/$/, "");
}

function isKakaoConfigured(env) {
  const cfg = getKakaoConfig(env);
  return Boolean(cfg.restApiKey && cfg.redirectUri);
}

function buildReportUrl(env, reportId) {
  const base = getAppBaseUrl(env);
  if (!base || !reportId) return "";
  return base + "/report.html?id=" + reportId;
}

function isSecureContext(env) {
  const uri = (env.KAKAO_REDIRECT_URI || env.APP_BASE_URL || "").trim();
  return uri.indexOf("https://") === 0;
}

function buildAuthorizeUrl(env, state) {
  const cfg = getKakaoConfig(env);
  const params = new URLSearchParams({
    client_id: cfg.restApiKey,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: KAKAO_SCOPE,
    prompt: "consent",
  });
  if (state) params.set("state", state);
  return KAKAO_AUTH_URL + "?" + params.toString();
}

function formatKakaoTokenError(data, cfg) {
  const description = (data.error_description || data.error || "").trim();
  const code = data.error_code || "";

  if (
    description === "Bad client credentials" ||
    code === "KOE010" ||
    data.error === "invalid_client"
  ) {
    if (!cfg.clientSecret) {
      return (
        "카카오 토큰 발급 실패 (KOE010): REST API 키 또는 Client Secret 설정을 확인하세요. " +
        "Leo_ai_agent → 앱 설정 → 플랫폼 키 → REST API 키에서 Client Secret이 '사용함'이면 " +
        "환경 변수 KAKAO_CLIENT_SECRET에 Client Secret 코드를 추가하세요. " +
        "또는 Client Secret을 '사용 안 함'으로 변경할 수 있습니다."
      );
    }
    return (
      "카카오 토큰 발급 실패 (KOE010): REST API 키 또는 Client Secret 값이 올바르지 않습니다. " +
      "Leo_ai_agent 앱의 REST API 키와 Client Secret이 환경 변수와 일치하는지 확인하세요."
    );
  }

  return description || "카카오 토큰 발급 실패";
}

async function exchangeToken(env, code) {
  const cfg = getKakaoConfig(env);
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: cfg.restApiKey,
    redirect_uri: cfg.redirectUri,
    code: code,
  });
  if (cfg.clientSecret) {
    body.set("client_secret", cfg.clientSecret);
  }

  const response = await fetch(KAKAO_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: body.toString(),
  });

  const data = await response.json().catch(function () {
    return {};
  });

  if (!response.ok) {
    return {
      error: formatKakaoTokenError(data, cfg),
      status: response.status || 502,
    };
  }

  return {
    token: {
      access_token: data.access_token,
      refresh_token: data.refresh_token || "",
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
    },
  };
}

async function refreshAccessToken(env, refreshToken) {
  const cfg = getKakaoConfig(env);
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: cfg.restApiKey,
    refresh_token: refreshToken,
  });
  if (cfg.clientSecret) {
    body.set("client_secret", cfg.clientSecret);
  }

  const response = await fetch(KAKAO_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: body.toString(),
  });

  const data = await response.json().catch(function () {
    return {};
  });

  if (!response.ok) {
    return {
      error: formatKakaoTokenError(data, cfg),
      status: response.status || 502,
    };
  }

  return {
    token: {
      access_token: data.access_token,
      refresh_token: data.refresh_token || refreshToken,
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
    },
  };
}

function encodeTokenCookie(token) {
  return Buffer.from(JSON.stringify(token), "utf8").toString("base64url");
}

function decodeTokenCookie(value) {
  if (!value) return null;
  try {
    return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch (err) {
    return null;
  }
}

function parseCookieHeader(header, name) {
  if (!header) return "";
  const parts = header.split(";");
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (part.indexOf(name + "=") === 0) {
      return decodeURIComponent(part.slice(name.length + 1));
    }
  }
  return "";
}

function buildCookieHeader(token, maxAgeSec, secure) {
  const encoded = encodeTokenCookie(token);
  const maxAge = maxAgeSec || 60 * 60 * 24 * 30;
  let header =
    COOKIE_NAME +
    "=" +
    encodeURIComponent(encoded) +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    maxAge;
  if (secure) header += "; Secure";
  return header;
}

function clearCookieHeader() {
  return COOKIE_NAME + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
}

async function getValidAccessToken(env, cookieHeader) {
  const raw = parseCookieHeader(cookieHeader, COOKIE_NAME);
  const token = decodeTokenCookie(raw);
  if (!token || !token.access_token) {
    return {
      error: "카카오 로그인이 필요합니다.",
      status: 401,
      login_required: true,
    };
  }

  if (token.expires_at && token.expires_at > Date.now() + 60000) {
    return { accessToken: token.access_token, token: token };
  }

  if (!token.refresh_token) {
    return {
      error: "카카오 토큰이 만료되었습니다. 다시 로그인해 주세요.",
      status: 401,
      login_required: true,
    };
  }

  const refreshed = await refreshAccessToken(env, token.refresh_token);
  if (refreshed.error) return refreshed;

  return {
    accessToken: refreshed.token.access_token,
    token: refreshed.token,
    setCookie: buildCookieHeader(refreshed.token, undefined, isSecureContext(env)),
  };
}

function truncateText(text, max) {
  const limit = max || TEXT_MAX;
  const value = (text || "").replace(/\s+/g, " ").trim();
  if (value.length <= limit) return value;
  return value.slice(0, limit - 1) + "…";
}

function buildReportMessage(title, summary, reportUrl) {
  const shortSummary = truncateText(summary, SUMMARY_MAX);
  const lines = ["[방산 리서치 아카이브]"];
  if (title) lines.push("제목: " + title);
  if (shortSummary) lines.push("요약: " + shortSummary);
  if (reportUrl) lines.push("링크: " + reportUrl);

  const text = truncateText(lines.join("\n"), TEXT_MAX);

  return {
    object_type: "text",
    text: text,
    link: {
      web_url: reportUrl,
      mobile_web_url: reportUrl,
    },
    button_title: "보고서 보기",
  };
}

async function sendMemo(accessToken, templateObject) {
  const body = new URLSearchParams({
    template_object: JSON.stringify(templateObject),
  });

  const response = await fetch(KAKAO_MEMO_URL, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const data = await response.json().catch(function () {
    return {};
  });

  if (!response.ok) {
    const code = data.code;
    let hint = "";
    if (code === -501) {
      hint =
        " 카카오 Developers에서 '카카오톡 메시지'를 활성화하고, 로그인 시 '메시지 전송' 동의를 허용해 주세요.";
    } else if (code === -401 || code === -2) {
      hint = " 카카오 연동 해제 후 다시 로그인해 주세요.";
    }
    const msg =
      (data.msg || data.message || data.error_description || data.error || "") +
      (code ? " (코드: " + code + ")" : "") +
      hint;
    return {
      error: msg.trim() || "카카오톡 메시지 전송 실패",
      status: response.status || 502,
      kakao_code: code,
    };
  }

  return { ok: true, result: data.result_code || "success" };
}

async function sendReportToKakao(env, req, report) {
  if (!isKakaoConfigured(env)) {
    return {
      skipped: true,
      error: "KAKAO_REST_API_KEY 또는 KAKAO_REDIRECT_URI가 설정되지 않았습니다.",
    };
  }

  if (!getAppBaseUrl(env)) {
    return { skipped: true, error: "APP_BASE_URL이 설정되지 않았습니다." };
  }

  const cookie = req.headers && (req.headers.cookie || req.headers.Cookie);
  const auth = await getValidAccessToken(env, cookie);

  if (auth.error) {
    return {
      error: auth.error,
      status: auth.status || 401,
      login_required: true,
      login_url: buildLoginUrl(env, report && report.id),
    };
  }

  const reportUrl = buildReportUrl(env, report.id);
  const template = buildReportMessage(report.title, report.summary, reportUrl);
  const sendResult = await sendMemo(auth.accessToken, template);

  if (sendResult.error) {
    return sendResult;
  }

  return {
    ok: true,
    message: "카카오톡 '나에게 보내기'로 전송했습니다.",
    setCookie: auth.setCookie,
  };
}

function buildLoginUrl(env, reportId) {
  const state = reportId ? "report_" + reportId : "home";
  return "/api/kakao/login?state=" + encodeURIComponent(state);
}

function parseCallbackRedirect(state) {
  const reportId = state && state.indexOf("report_") === 0 ? state.slice(7) : "";
  if (reportId) {
    return "/?kakao=connected&report_id=" + encodeURIComponent(reportId);
  }
  return "/?kakao=connected";
}

async function handleKakaoRequest(env, req) {
  const action = (req.query && req.query.action) || "status";
  const method = (req.method || "GET").toUpperCase();

  if (action !== "status" && !isKakaoConfigured(env)) {
    return {
      status: 500,
      body: {
        error: "KAKAO_REST_API_KEY 또는 KAKAO_REDIRECT_URI가 설정되지 않았습니다.",
      },
    };
  }

  if (action === "login" && method === "GET") {
    const state = (req.query && req.query.state) || "home";
    return {
      status: 302,
      redirect: buildAuthorizeUrl(env, state),
    };
  }

  if (action === "callback" && method === "GET") {
    const code = (req.query && req.query.code) || "";
    const err = req.query && req.query.error;
    const state = (req.query && req.query.state) || "";

    if (err) {
      return { status: 302, redirect: "/?kakao=error" };
    }
    if (!code) {
      return { status: 400, body: { error: "인가 코드가 없습니다." } };
    }

    const tokenResult = await exchangeToken(env, code);
    if (tokenResult.error) {
      return {
        status: 302,
        redirect:
          "/?kakao=error&reason=" + encodeURIComponent(tokenResult.error),
      };
    }

    return {
      status: 302,
      redirect: parseCallbackRedirect(state),
      setCookie: buildCookieHeader(tokenResult.token, undefined, isSecureContext(env)),
    };
  }

  if (action === "status" && method === "GET") {
    if (!isKakaoConfigured(env)) {
      return { status: 200, body: { configured: false, connected: false } };
    }
    const cookieHeader = req.headers && (req.headers.cookie || req.headers.Cookie);
    const tokenData = decodeTokenCookie(parseCookieHeader(cookieHeader, COOKIE_NAME));
    return {
      status: 200,
      body: {
        configured: true,
        connected: Boolean(tokenData && tokenData.access_token),
      },
    };
  }

  if (action === "logout" && method === "POST") {
    return {
      status: 200,
      body: { ok: true },
      setCookie: clearCookieHeader(),
    };
  }

  if (action === "send" && method === "POST") {
    const payload = req.body || {};
    const report = {
      id: payload.report_id || payload.reportId,
      title: payload.title || "",
      summary: payload.summary || "",
    };

    if (!report.id) {
      return { status: 400, body: { error: "report_id는 필수입니다." } };
    }

    const result = await sendReportToKakao(env, req, report);
    if (result.login_required) {
      return {
        status: 401,
        body: {
          error: result.error,
          login_required: true,
          login_url: result.login_url || buildLoginUrl(env, report.id),
        },
      };
    }
    if (result.error && !result.ok) {
      return { status: result.status || 502, body: { error: result.error } };
    }

    const response = {
      status: 200,
      body: { ok: true, message: result.message },
    };
    if (result.setCookie) response.setCookie = result.setCookie;
    return response;
  }

  return { status: 405, body: { error: "Method not allowed" } };
}

function getKakaoDiagnostics(env) {
  const cfg = getKakaoConfig(env);
  const base = getAppBaseUrl(env);
  const redirect = cfg.redirectUri;
  const placeholder =
    redirect.indexOf("your-project") !== -1 ||
    base.indexOf("your-project") !== -1 ||
    (redirect.indexOf("localhost") !== -1 && base.indexOf("vercel.app") !== -1) ||
    (redirect.indexOf("127.0.0.1") !== -1 && base.indexOf("vercel.app") !== -1);

  return {
    configured: isKakaoConfigured(env),
    app_base_url_set: Boolean(base),
    redirect_uri_set: Boolean(redirect),
    client_secret_configured: Boolean(cfg.clientSecret),
    placeholder_urls: placeholder,
    secure_cookie: isSecureContext(env),
  };
}

module.exports = {
  getKakaoConfig,
  getAppBaseUrl,
  isKakaoConfigured,
  isSecureContext,
  getKakaoDiagnostics,
  buildReportUrl,
  buildReportMessage,
  buildLoginUrl,
  sendReportToKakao,
  handleKakaoRequest,
};
