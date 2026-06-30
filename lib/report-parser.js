function parseReport(text) {
  const raw = (text || "").trim();
  if (!raw) {
    return { title: "", summary: "", content: "", sources: "", raw: raw };
  }

  // **[요약]** → [요약] 등 마크다운 강조 정규화
  const normalized = raw.replace(
    /\*\*\[(제목|요약|본문|출처)\]\*\*/gi,
    "[$1]"
  );

  function extract(tag) {
    const re = new RegExp(
      "\\[" +
        tag +
        "\\]\\s*([\\s\\S]*?)(?=\\[(?:제목|요약|본문|출처)\\]|$)",
      "i"
    );
    const match = normalized.match(re);
    return match ? match[1].trim() : "";
  }

  let title = extract("제목");
  let summary = extract("요약");
  let body = extract("본문");
  let sources = extract("출처");

  // 제목: [제목] 없으면 첫 ## 헤딩 사용
  if (!title) {
    const heading = raw.match(/^#{1,2}\s+(.+?)\s*$/m);
    if (heading) {
      title = heading[1].replace(/\*\*/g, "").trim();
    }
  }

  // 요약/본문: 줄바꿈 뒤 섹션 헤더 패턴
  if (!summary) {
    const match = normalized.match(
      /\[요약\]\s*([\s\S]*?)(?=\[본문\]|$)/i
    );
    if (match) summary = match[1].trim();
  }

  if (!body) {
    const match = normalized.match(/\[본문\]\s*([\s\S]*?)(?=\[출처\]|$)/i);
    if (match) body = match[1].trim();
  }

  // 본문 4번 항목에서 출처 분리
  if (!sources && body) {
    const splitMatch = body.match(
      /([\s\S]*?)(?:\n\s*)?(?:\*\*)?(?:4\.?\s*)?참고한\s*출처[^\n]*(?:\*\*)?\s*\n([\s\S]*)$/i
    );
    if (splitMatch) {
      body = splitMatch[1].trim();
      sources = splitMatch[2].trim();
    }
  }

  // 파싱 실패 시 원문 전체를 본문에 표시
  if (!title && !summary && !body) {
    body = raw;
    title = "AI 보고서";
  }

  return {
    title: title,
    summary: summary,
    content: body,
    sources: sources,
    raw: raw,
  };
}

module.exports = { parseReport };
