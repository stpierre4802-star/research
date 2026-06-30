const { analyzeFileWithGemini } = require("./gemini-files");
const { getHeaderValue, parseMultipartFormData } = require("./multipart");

function readRawBody(req) {
  if (req.rawBody) {
    return Promise.resolve(
      Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.from(req.rawBody)
    );
  }

  return new Promise(function (resolve, reject) {
    const chunks = [];
    req.on("data", function (chunk) {
      chunks.push(chunk);
    });
    req.on("end", function () {
      resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}

function parseJsonPayload(body) {
  const payload = body || {};
  const prompt = (payload.prompt || payload.instruction || "").trim();
  const fileBase64 = (payload.file_base64 || payload.fileBase64 || "").trim();
  const mimeType = (payload.mime_type || payload.mimeType || "").trim();
  const filename = (payload.filename || payload.file_name || "upload").trim();

  if (!fileBase64) {
    return { error: "file_base64 필드가 필요합니다.", status: 400 };
  }

  let buffer;
  try {
    buffer = Buffer.from(fileBase64, "base64");
  } catch (err) {
    return { error: "file_base64 값이 올바르지 않습니다.", status: 400 };
  }

  if (!buffer.length) {
    return { error: "디코딩된 파일이 비어 있습니다.", status: 400 };
  }

  return { prompt: prompt, filename: filename, mimeType: mimeType, buffer: buffer };
}

async function parseAnalyzeRequest(req) {
  const contentType = getHeaderValue(req.headers, "content-type");

  if (contentType.indexOf("multipart/form-data") >= 0) {
    const raw = await readRawBody(req);
    const parsed = parseMultipartFormData(raw, contentType);
    if (parsed.error) return parsed;
    return parsed;
  }

  if (contentType.indexOf("application/json") >= 0 || (req.body && typeof req.body === "object")) {
    if (req.body && (req.body.file_base64 || req.body.fileBase64)) {
      return parseJsonPayload(req.body);
    }

    const raw = await readRawBody(req);
    if (!raw.length) {
      return parseJsonPayload(req.body);
    }

    try {
      return parseJsonPayload(JSON.parse(raw.toString("utf8")));
    } catch (err) {
      return { error: "JSON 요청 본문을 파싱할 수 없습니다.", status: 400 };
    }
  }

  return {
    error:
      "Content-Type은 multipart/form-data 또는 application/json 이어야 합니다.",
    status: 415,
  };
}

async function handleAnalyzeFile(env, req) {
  const parsed = await parseAnalyzeRequest(req);
  if (parsed.error) return parsed;

  return analyzeFileWithGemini(env, parsed);
}

module.exports = {
  handleAnalyzeFile,
  parseAnalyzeRequest,
};
