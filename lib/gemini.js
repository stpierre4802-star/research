const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function getGeminiModel(envOrModel) {
  if (typeof envOrModel === "string" && envOrModel.trim()) {
    return envOrModel.trim();
  }
  if (envOrModel && envOrModel.GEMINI_MODEL && envOrModel.GEMINI_MODEL.trim()) {
    return envOrModel.GEMINI_MODEL.trim();
  }
  return DEFAULT_GEMINI_MODEL;
}

function geminiUrl(model, apiKey) {
  return (
    GEMINI_BASE +
    "/" +
    model +
    ":generateContent?key=" +
    encodeURIComponent(apiKey.trim())
  );
}

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter(function (msg) {
      return msg && (msg.role === "user" || msg.role === "assistant") && msg.content;
    })
    .slice(-20)
    .map(function (msg) {
      return { role: msg.role, content: String(msg.content).trim() };
    });
}

async function requestGemini(apiKey, body, model) {
  const resolvedModel = getGeminiModel(model);

  const response = await fetch(geminiUrl(resolvedModel, apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(function () {
    return {};
  });

  if (!response.ok) {
    const msg =
      (data.error && data.error.message) ||
      data.error ||
      "Gemini API 요청 실패 (HTTP " + response.status + ")";
    return { error: msg, status: response.status || 502 };
  }

  const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
  const text = parts
    .map(function (p) {
      return p.text || "";
    })
    .join("");

  if (!text) {
    return { error: "Gemini가 응답을 생성하지 못했습니다.", status: 502 };
  }

  return { text: text };
}

async function handleGemini(env, body) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return {
      error: "GEMINI_API_KEY가 설정되지 않았습니다. .env 또는 서버 환경 변수를 확인하세요.",
      status: 500,
    };
  }

  const model = getGeminiModel(env);
  const systemPrompt = (body.system_prompt || body.systemPrompt || "").trim();
  const temperature = body.temperature != null ? body.temperature : 0.7;
  const maxOutputTokens = body.max_output_tokens || body.maxOutputTokens || 4096;

  let contents;

  if (body.prompt) {
    const prompt = String(body.prompt).trim();
    if (!prompt) {
      return { error: "prompt 필드는 필수입니다.", status: 400 };
    }
    contents = [{ role: "user", parts: [{ text: prompt }] }];
  } else {
    const message = (body.message || "").trim();
    if (!message) {
      return { error: "message 또는 prompt 필드는 필수입니다.", status: 400 };
    }
    const history = normalizeHistory(body.history);
    contents = history
      .concat([{ role: "user", content: message }])
      .map(function (msg) {
        return {
          role: msg.role === "assistant" ? "model" : "user",
          parts: [{ text: msg.content }],
        };
      });
  }

  const requestBody = {
    contents: contents,
    generationConfig: {
      temperature: temperature,
      maxOutputTokens: maxOutputTokens,
    },
  };

  if (systemPrompt) {
    requestBody.systemInstruction = { parts: [{ text: systemPrompt }] };
  }

  const result = await requestGemini(apiKey, requestBody, model);
  if (result.error) return result;

  return {
    model: model,
    text: result.text,
    reply: result.text,
  };
}

async function generateText(env, prompt, options) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return {
      error: "GEMINI_API_KEY가 설정되지 않았습니다. .env 또는 서버 환경 변수를 확인하세요.",
      status: 500,
    };
  }

  const opts = options || {};
  const model = opts.model || getGeminiModel(env);
  const requestBody = {
    contents: [{ role: "user", parts: [{ text: String(prompt).trim() }] }],
    generationConfig: {
      temperature: opts.temperature != null ? opts.temperature : 0.5,
      maxOutputTokens: opts.maxOutputTokens || opts.max_output_tokens || 8192,
    },
  };

  const result = await requestGemini(apiKey, requestBody, model);
  if (result.error) return result;

  return {
    model: model,
    text: result.text,
  };
}

module.exports = {
  DEFAULT_GEMINI_MODEL,
  getGeminiModel,
  handleGemini,
  generateText,
  requestGemini,
};
