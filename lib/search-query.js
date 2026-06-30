const HANGUL_RE = /[\u3131-\u318E\uAC00-\uD7AF]/;
const LATIN_RE = /[a-zA-Z]/;

/** Gemini 호출 없이 한→영 검색 힌트 (할당량 절약) */
const KO_EN_TERMS = [
  ["방산 수출", "Korean defense export"],
  ["방위산업", "defense industry"],
  ["방산", "Korean defense industry"],
  ["국방", "national defense"],
  ["군수", "defense procurement"],
  ["수출", "export"],
  ["무기", "weapons"],
  ["드론", "drone UAV"],
  ["미사일", "missile"],
  ["함정", "naval vessel"],
  ["전투기", "fighter aircraft"],
  ["KF-21", "KF-21 fighter"],
  ["MRO", "MRO maintenance"],
  ["우주", "space defense"],
  ["사이버", "cyber defense"],
];

function hasHangul(text) {
  return HANGUL_RE.test(text || "");
}

function hasLatin(text) {
  return LATIN_RE.test(text || "");
}

function toEnglishSearchHint(keyword) {
  let result = keyword;
  KO_EN_TERMS.forEach(function (pair) {
    result = result.split(pair[0]).join(pair[1]);
  });

  result = result.replace(/\s+/g, " ").trim();

  if (hasHangul(result)) {
    return (
      "South Korea defense industry military global news " + keyword
    ).trim();
  }

  return (result + " defense industry military global news").trim();
}

function buildSearchQueries(keyword) {
  const original = (keyword || "").trim();
  const queries = {
    original: original,
    naver: original,
    tavily: [],
  };

  if (hasHangul(original)) {
    queries.naver = original;
    queries.tavily.push(toEnglishSearchHint(original));
    queries.tavily.push(original);
  } else if (hasLatin(original)) {
    queries.tavily.push(original + " defense industry military global news");
    queries.naver = original;
  } else {
    queries.tavily.push(original + " defense industry military global news");
    queries.naver = original;
  }

  queries.tavily = [...new Set(queries.tavily.filter(Boolean))];

  return queries;
}

function mergeTavilyResults(resultSets, maxResults) {
  const seen = new Set();
  const merged = [];

  resultSets.forEach(function (results) {
    (results || []).forEach(function (item) {
      const url = item.url || "";
      const key = url || item.title || "";
      if (key && seen.has(key)) return;
      if (key) seen.add(key);
      merged.push(item);
    });
  });

  return merged.slice(0, maxResults);
}

module.exports = {
  hasHangul,
  hasLatin,
  toEnglishSearchHint,
  buildSearchQueries,
  mergeTavilyResults,
};
