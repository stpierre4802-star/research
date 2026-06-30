const TAVILY_SEARCH_URL = "https://api.tavily.com/search";

function buildPayload(body) {
  const query = (body.query || "").trim();
  if (!query) {
    return { error: "query 필드는 필수입니다.", status: 400 };
  }

  const payload = {
    query,
    max_results: body.max_results ?? 5,
    search_depth: body.search_depth ?? "basic",
  };

  if (body.include_domains) payload.include_domains = body.include_domains;
  if (body.exclude_domains) payload.exclude_domains = body.exclude_domains;
  if (body.topic) payload.topic = body.topic;
  if (body.include_answer) payload.include_answer = body.include_answer;

  return { payload };
}

async function callTavily(payload, apiKey) {
  const response = await fetch(TAVILY_SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    return {
      error: data.detail?.error || data.error || "Tavily API 요청 실패",
      status: response.status,
    };
  }

  return { data };
}

module.exports = { buildPayload, callTavily };
