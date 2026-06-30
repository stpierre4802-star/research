const { getGeminiModel, requestGemini } = require("./gemini");

const FILES_UPLOAD_URL =
  "https://generativelanguage.googleapis.com/upload/v1beta/files";
const FILES_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
  "audio/mp4",
  "audio/webm",
]);

const EXT_TO_MIME = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".webm": "audio/webm",
};

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function guessMimeType(filename, provided) {
  const mime = (provided || "").trim().toLowerCase();
  if (mime && ALLOWED_MIME_TYPES.has(mime)) return mime;

  const ext = pathExtname(filename);
  const mapped = EXT_TO_MIME[ext];
  if (mapped) return mapped;

  return mime || "";
}

function pathExtname(filename) {
  const name = String(filename || "").toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot) : "";
}

function validateMimeType(mimeType) {
  if (!mimeType || !ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      error:
        "지원하지 않는 파일 형식입니다. PDF, 이미지(JPEG/PNG/WebP/GIF), 음성(MP3/WAV/AAC/OGG/FLAC/M4A/WebM)만 가능합니다.",
      status: 400,
    };
  }
  return null;
}

async function uploadFileToGemini(apiKey, buffer, mimeType, displayName) {
  const numBytes = buffer.length;
  const startResponse = await fetch(FILES_UPLOAD_URL, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey.trim(),
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(numBytes),
      "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      file: { display_name: displayName || "upload" },
    }),
  });

  if (!startResponse.ok) {
    const data = await startResponse.json().catch(function () {
      return {};
    });
    const msg =
      (data.error && data.error.message) ||
      data.error ||
      "Gemini Files API 업로드 시작 실패";
    return { error: msg, status: startResponse.status || 502 };
  }

  const uploadUrl = startResponse.headers.get("x-goog-upload-url");
  if (!uploadUrl) {
    return { error: "Gemini Files API 업로드 URL을 받지 못했습니다.", status: 502 };
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "Content-Length": String(numBytes),
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: buffer,
  });

  const data = await uploadResponse.json().catch(function () {
    return {};
  });

  if (!uploadResponse.ok) {
    const msg =
      (data.error && data.error.message) ||
      data.error ||
      "Gemini Files API 업로드 실패";
    return { error: msg, status: uploadResponse.status || 502 };
  }

  if (!data.file || !data.file.uri || !data.file.name) {
    return { error: "Gemini Files API 업로드 응답이 올바르지 않습니다.", status: 502 };
  }

  return { file: data.file };
}

async function getGeminiFile(apiKey, fileName) {
  const response = await fetch(FILES_API_BASE + "/" + fileName, {
    headers: { "x-goog-api-key": apiKey.trim() },
  });

  const data = await response.json().catch(function () {
    return {};
  });

  if (!response.ok) {
    const msg =
      (data.error && data.error.message) ||
      data.error ||
      "Gemini 파일 상태 조회 실패";
    return { error: msg, status: response.status || 502 };
  }

  return { file: data };
}

async function waitForFileActive(apiKey, fileName, options) {
  const opts = options || {};
  const maxWaitMs = opts.maxWaitMs || 120000;
  const intervalMs = opts.intervalMs || 2000;
  const started = Date.now();

  while (Date.now() - started < maxWaitMs) {
    const result = await getGeminiFile(apiKey, fileName);
    if (result.error) return result;

    const state = result.file.state;
    if (state === "ACTIVE") return { file: result.file };
    if (state === "FAILED") {
      return { error: "Gemini 파일 처리에 실패했습니다.", status: 502 };
    }

    await sleep(intervalMs);
  }

  return { error: "Gemini 파일 처리 시간이 초과되었습니다.", status: 504 };
}

async function deleteGeminiFile(apiKey, fileName) {
  if (!fileName) return { ok: true };

  try {
    const response = await fetch(FILES_API_BASE + "/" + fileName, {
      method: "DELETE",
      headers: { "x-goog-api-key": apiKey.trim() },
    });

    if (!response.ok) {
      const data = await response.json().catch(function () {
        return {};
      });
      return {
        error:
          (data.error && data.error.message) ||
          data.error ||
          "Gemini 파일 삭제 실패",
        status: response.status || 502,
      };
    }

    return { ok: true };
  } catch (err) {
    return { error: err.message || "Gemini 파일 삭제 오류", status: 502 };
  }
}

async function generateContentWithFile(env, apiKey, fileUri, mimeType, prompt, model) {
  const resolvedModel = model || getGeminiModel(env);
  const requestBody = {
    contents: [
      {
        role: "user",
        parts: [
          {
            file_data: {
              mime_type: mimeType,
              file_uri: fileUri,
            },
          },
          { text: String(prompt).trim() },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 8192,
    },
  };

  return requestGemini(apiKey, requestBody, resolvedModel);
}

async function analyzeFileWithGemini(env, input) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return {
      error: "GEMINI_API_KEY가 설정되지 않았습니다. .env 또는 서버 환경 변수를 확인하세요.",
      status: 500,
    };
  }

  const prompt = (input.prompt || "").trim();
  if (!prompt) {
    return { error: "prompt(분석 요청문)은 필수입니다.", status: 400 };
  }

  const buffer = input.buffer;
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { error: "업로드된 파일이 비어 있습니다.", status: 400 };
  }

  const maxBytes = Number(env.ANALYZE_FILE_MAX_BYTES) || 20 * 1024 * 1024;
  if (buffer.length > maxBytes) {
    return {
      error:
        "파일 크기가 너무 큽니다. 최대 " +
        Math.round(maxBytes / (1024 * 1024)) +
        "MB까지 지원합니다.",
      status: 413,
    };
  }

  const filename = (input.filename || "upload").trim() || "upload";
  const mimeType = guessMimeType(filename, input.mimeType);
  const mimeError = validateMimeType(mimeType);
  if (mimeError) return mimeError;

  const model = getGeminiModel(env);
  let uploadedName = "";

  try {
    const uploadResult = await uploadFileToGemini(
      apiKey,
      buffer,
      mimeType,
      filename
    );
    if (uploadResult.error) return uploadResult;

    uploadedName = uploadResult.file.name;
    const fileUri = uploadResult.file.uri;

    if (uploadResult.file.state !== "ACTIVE") {
      const waitResult = await waitForFileActive(apiKey, uploadedName);
      if (waitResult.error) return waitResult;
    }

    const genResult = await generateContentWithFile(
      env,
      apiKey,
      fileUri,
      mimeType,
      prompt,
      model
    );
    if (genResult.error) return genResult;

    return {
      model: model,
      text: genResult.text,
      filename: filename,
      mime_type: mimeType,
      bytes: buffer.length,
    };
  } finally {
    if (uploadedName) {
      await deleteGeminiFile(apiKey, uploadedName);
    }
  }
}

module.exports = {
  ALLOWED_MIME_TYPES,
  guessMimeType,
  validateMimeType,
  uploadFileToGemini,
  waitForFileActive,
  deleteGeminiFile,
  analyzeFileWithGemini,
};
