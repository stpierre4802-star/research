function getSupabaseConfig(env) {
  const url = (env.SUPABASE_URL || "").replace(/\/$/, "");
  const key =
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return null;
  }

  return { url: url, key: key.trim() };
}

async function supabaseRequest(env, path, options) {
  const config = getSupabaseConfig(env);
  if (!config) {
    return {
      error:
        "Supabase가 설정되지 않았습니다. .env에 SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY(또는 ANON_KEY)를 확인하세요.",
      status: 500,
    };
  }

  const opts = options || {};
  const response = await fetch(config.url + "/rest/v1/" + path, {
    method: opts.method || "GET",
    headers: {
      apikey: config.key,
      Authorization: "Bearer " + config.key,
      "Content-Type": "application/json",
      Prefer: opts.prefer || "return=representation",
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  const data = await response.json().catch(function () {
    return {};
  });

  if (!response.ok) {
    const msg =
      data.message ||
      data.error ||
      data.hint ||
      "Supabase 요청 실패 (HTTP " + response.status + ")";
    return { error: msg, status: response.status || 502 };
  }

  return { data: data };
}

module.exports = { getSupabaseConfig, supabaseRequest };
