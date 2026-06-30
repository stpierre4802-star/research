const { supabaseRequest } = require("./supabase");

function mapReportRow(row) {
  return {
    id: row.id,
    topic: row.topic,
    title: row.title,
    summary: row.summary,
    content: row.content,
    sources: row.sources,
    source_type: row.source_type,
    created_at: row.created_at,
  };
}

async function saveReport(env, keyword, report) {
  if (!report || (!report.title && !report.summary && !report.content)) {
    return { error: "저장할 보고서 내용이 없습니다.", status: 400 };
  }

  const row = {
    topic: keyword,
    title: (report.title || keyword || "제목 없음").trim(),
    summary: (report.summary || "").trim() || "—",
    content: (report.content || "").trim() || "—",
    sources: (report.sources || "").trim() || null,
    source_type: "search",
  };

  const result = await supabaseRequest(env, "reports", {
    method: "POST",
    body: row,
    prefer: "return=representation",
  });

  if (result.error) {
    return result;
  }

  const saved = Array.isArray(result.data) ? result.data[0] : result.data;
  return { saved: mapReportRow(saved) };
}

async function listReports(env, options) {
  const limit = (options && options.limit) || 50;
  const path =
    "reports?select=id,topic,title,summary,content,sources,source_type,created_at" +
    "&order=created_at.desc" +
    "&limit=" +
    limit;

  const result = await supabaseRequest(env, path, { method: "GET" });

  if (result.error) {
    return result;
  }

  return {
    reports: (result.data || []).map(mapReportRow),
    total: (result.data || []).length,
  };
}

async function getReportById(env, id) {
  const reportId = Number(id);
  if (!reportId) {
    return { error: "유효하지 않은 보고서 ID입니다.", status: 400 };
  }

  const path =
    "reports?select=id,topic,title,summary,content,sources,source_type,created_at" +
    "&id=eq." +
    reportId +
    "&limit=1";

  const result = await supabaseRequest(env, path, { method: "GET" });

  if (result.error) {
    return result;
  }

  const row = (result.data || [])[0];
  if (!row) {
    return { error: "보고서를 찾을 수 없습니다.", status: 404 };
  }

  return { report: mapReportRow(row) };
}

module.exports = { saveReport, listReports, getReportById, mapReportRow };
