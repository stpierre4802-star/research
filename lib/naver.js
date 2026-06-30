const NAVER_NEWS_URL = "https://openapi.naver.com/v1/search/news.json";

function stripHtml(text) {
  if (!text) return "";
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'");
}

function normalizeNaverItems(items) {
  return (items || []).map(function (item) {
    return {
      title: stripHtml(item.title),
      url: item.link || item.originallink || "#",
      originallink: item.originallink || "",
      description: stripHtml(item.description),
      pubDate: item.pubDate || "",
    };
  });
}

async function fetchNaverNews(query, clientId, clientSecret, options) {
  const display = (options && options.display) || 5;
  const sort = (options && options.sort) || "date";
  const params = new URLSearchParams({
    query,
    display: String(Math.min(display, 10)),
    start: "1",
    sort,
  });

  const response = await fetch(`${NAVER_NEWS_URL}?${params}`, {
    headers: {
      "X-Naver-Client-Id": clientId,
      "X-Naver-Client-Secret": clientSecret,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    return {
      error: data.errorMessage || data.error || "네이버 검색 API 요청 실패",
      status: response.status,
    };
  }

  return {
    data: {
      total: data.total,
      items: normalizeNaverItems(data.items),
    },
  };
}

module.exports = { stripHtml, normalizeNaverItems, fetchNaverNews };
