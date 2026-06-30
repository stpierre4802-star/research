const { buildPayload, callTavily } = require("./tavily");
const { fetchNaverNews } = require("./naver");
const { renderPrompt } = require("./prompt-loader");
const { getGeminiModel } = require("./gemini");
const { parseReport } = require("./report-parser");
const { buildSearchQueries, mergeTavilyResults } = require("./search-query");

async function generateTextWithRetry(env, prompt, options) {
  const { generateText } = require("./gemini");
  const opts = options || {};
  const primaryModel = opts.model || getGeminiModel(env);
  const fallbackModels = [
    primaryModel,
    "gemini-2.5-flash",
    "gemini-2.0-flash",
  ].filter(function (m, i, arr) {
    return arr.indexOf(m) === i;
  });

  let lastResult = { error: "Gemini 요청 실패" };

  for (let m = 0; m < fallbackModels.length; m++) {
    const model = fallbackModels[m];

    for (let attempt = 0; attempt < 3; attempt++) {
      lastResult = await generateText(env, prompt, {
        ...opts,
        model: model,
      });

      if (!lastResult.error) {
        return lastResult;
      }

      const err = lastResult.error || "";
      const retryable = /high demand|try again|429|503|overloaded|quota|rate.?limit/i.test(
        err
      );

      if (!retryable) {
        break;
      }

      if (attempt < 2) {
        const delayMatch = err.match(/retry in (\d+(?:\.\d+)?)s/i);
        const delayMs = delayMatch
          ? Math.ceil(parseFloat(delayMatch[1]) * 1000) + 500
          : 4000 * (attempt + 1);
        await new Promise(function (resolve) {
          setTimeout(resolve, delayMs);
        });
      }
    }

    if (
      lastResult.error &&
      /quota exceeded|exceeded your current quota/i.test(lastResult.error) &&
      m < fallbackModels.length - 1
    ) {
      continue;
    }

    break;
  }

  return lastResult;
}

function formatReportError(message) {
  if (/quota exceeded|exceeded your current quota/i.test(message || "")) {
    return (
      "Gemini API 무료 할당량을 초과했습니다. " +
      "Google AI Studio(https://aistudio.google.com)에서 사용량을 확인하거나, " +
      ".env의 GEMINI_MODEL을 gemini-2.5-flash 로 변경해 주세요. " +
      "(검색 결과는 정상적으로 표시됩니다)"
    );
  }
  return message;
}

async function searchTavily(queries, apiKey, maxResults) {
  const uniqueQueries = [...new Set((queries || []).filter(Boolean))];
  const errors = [];
  const resultSets = [];

  const responses = await Promise.all(
    uniqueQueries.map(async function (query) {
      const built = buildPayload({ query, max_results: maxResults });
      return callTavily(built.payload, apiKey);
    })
  );

  responses.forEach(function (result, index) {
    if (result.error) {
      errors.push(uniqueQueries[index] + ": " + result.error);
      return;
    }
    resultSets.push((result.data && result.data.results) || []);
  });

  const merged = mergeTavilyResults(resultSets, maxResults);

  if (!merged.length && errors.length === uniqueQueries.length) {
    return { error: errors.join(" / "), status: 502 };
  }

  return {
    data: {
      query: uniqueQueries.join(" | "),
      results: merged,
      errors: errors.length ? errors : undefined,
    },
  };
}

function formatSearchResults(data) {
  const lines = [];

  if (data.search_queries) {
    lines.push("## 검색어");
    lines.push("- 주제: " + data.search_queries.original);
    lines.push("- 글로벌(Tavily): " + (data.search_queries.tavily || []).join(" | "));
    lines.push("- 국내(네이버): " + data.search_queries.naver);
    lines.push("");
  }

  lines.push("## 글로벌 검색 (Tavily)");
  if (data.tavily && data.tavily.error) {
    lines.push("오류: " + data.tavily.error);
  } else {
    const results = (data.tavily && data.tavily.results) || [];
    if (!results.length) {
      lines.push("(결과 없음)");
    }
    results.forEach(function (item, index) {
      lines.push(
        (index + 1) +
          ". " +
          (item.title || "(제목 없음)") +
          "\n   URL: " +
          (item.url || "-") +
          "\n   " +
          (item.content || "").slice(0, 500)
      );
    });
  }

  lines.push("");
  lines.push("## 국내 검색 (네이버 뉴스)");
  if (data.naver && data.naver.error) {
    lines.push("오류: " + data.naver.error);
  } else {
    const items = (data.naver && data.naver.items) || [];
    if (!items.length) {
      lines.push("(결과 없음)");
    }
    items.forEach(function (item, index) {
      lines.push(
        (index + 1) +
          ". " +
          (item.title || "(제목 없음)") +
          "\n   URL: " +
          (item.url || item.originallink || "-") +
          "\n   " +
          (item.description || "").slice(0, 500) +
          (item.pubDate ? "\n   게시: " + item.pubDate : "")
      );
    });
  }

  return lines.join("\n");
}

async function runResearch(env, keyword, options) {
  const query = (keyword || "").trim();
  if (!query) {
    return { error: "keyword 필드는 필수입니다.", status: 400 };
  }

  const tavilyKey = env.TAVILY_API_KEY;
  const naverId = env.NAVER_CLIENT_ID;
  const naverSecret = env.NAVER_CLIENT_SECRET;

  if (!tavilyKey) {
    return {
      error: "TAVILY_API_KEY가 설정되지 않았습니다.",
      status: 500,
    };
  }

  if (!naverId || !naverSecret) {
    return {
      error: "NAVER_CLIENT_ID 또는 NAVER_CLIENT_SECRET이 설정되지 않았습니다.",
      status: 500,
    };
  }

  const maxResults = (options && options.max_results) || 5;
  const searchQueries = buildSearchQueries(query);

  const [tavilyResult, naverResult] = await Promise.all([
    searchTavily(searchQueries.tavily, tavilyKey, maxResults),
    fetchNaverNews(searchQueries.naver, naverId, naverSecret, {
      display: maxResults,
      sort: "date",
    }),
  ]);

  const response = {
    keyword: query,
    search_queries: searchQueries,
    tavily: tavilyResult.error
      ? { error: tavilyResult.error }
      : tavilyResult.data,
    naver: naverResult.error ? { error: naverResult.error } : naverResult.data,
  };

  if (tavilyResult.error && naverResult.error) {
    return {
      error: "글로벌·국내 검색 모두 실패했습니다.",
      status: 502,
      ...response,
    };
  }

  return response;
}

async function generateReport(env, searchData) {
  if (!env.GEMINI_API_KEY || !env.GEMINI_API_KEY.trim()) {
    return {
      error: "GEMINI_API_KEY가 설정되지 않았습니다.",
      status: 500,
    };
  }

  let prompt;
  try {
    prompt = renderPrompt("report-prompt", {
      keyword: searchData.keyword,
      search_results: formatSearchResults(searchData),
    });
  } catch (err) {
    return { error: err.message, status: 500 };
  }

  const geminiResult = await generateTextWithRetry(env, prompt, {
    temperature: 0.5,
    maxOutputTokens: 8192,
  });

  if (geminiResult.error) {
    return geminiResult;
  }

  const report = parseReport(geminiResult.text);

  return {
    model: getGeminiModel(env),
    report: report,
    report_raw: geminiResult.text,
  };
}

async function runResearchWithReport(env, keyword, options) {
  const searchData = await runResearch(env, keyword, options);

  if (searchData.error && searchData.status) {
    return searchData;
  }

  const reportResult = await generateReport(env, searchData);

  if (reportResult.error) {
    return {
      ...searchData,
      report: null,
      report_error: formatReportError(reportResult.error),
    };
  }

  return {
    ...searchData,
    model: reportResult.model,
    report: reportResult.report,
    report_raw: reportResult.report_raw,
  };
}

module.exports = {
  runResearch,
  runResearchWithReport,
  formatSearchResults,
  generateReport,
};
