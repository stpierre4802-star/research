function getHeaderValue(headers, name) {
  if (!headers) return "";
  const key = name.toLowerCase();
  if (typeof headers.get === "function") {
    return headers.get(name) || headers.get(key) || "";
  }
  const direct = headers[name] || headers[key];
  if (Array.isArray(direct)) return direct[0] || "";
  return direct || "";
}

function parseContentDisposition(value) {
  const result = { name: "", filename: "", mimeType: "" };
  if (!value) return result;

  const parts = value.split(";");
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (part.indexOf("name=") === 0) {
      result.name = stripQuotes(part.slice(5));
    } else if (part.indexOf("filename=") === 0) {
      result.filename = stripQuotes(part.slice(9));
    } else if (part.indexOf("filename*=") === 0) {
      result.filename = decodeRfc5987(part.slice(10));
    }
  }

  return result;
}

function stripQuotes(value) {
  const v = (value || "").trim();
  if (
    (v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') ||
    (v.charAt(0) === "'" && v.charAt(v.length - 1) === "'")
  ) {
    return v.slice(1, -1);
  }
  return v;
}

function decodeRfc5987(value) {
  const trimmed = (value || "").trim();
  const match = /^([^']*)'[^']*'(.*)$/.exec(trimmed);
  if (!match) return stripQuotes(trimmed);
  try {
    return decodeURIComponent(match[2]);
  } catch (err) {
    return match[2];
  }
}

function parseMultipartFormData(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^\s;]+))/i.exec(contentType || "");
  if (!match) {
    return { error: "multipart boundary를 찾을 수 없습니다.", status: 400 };
  }

  const boundary = "--" + (match[1] || match[2]);
  const source = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const text = source.toString("latin1");
  const sections = text.split(boundary);

  const fields = {};
  let filePart = null;

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    if (!section || section === "--\r\n" || section === "--" || section === "\r\n") {
      continue;
    }

    const cleaned = section.replace(/^\r\n/, "").replace(/\r\n$/, "");
    const headerEnd = cleaned.indexOf("\r\n\r\n");
    if (headerEnd < 0) continue;

    const headerBlock = cleaned.slice(0, headerEnd);
    const bodyLatin1 = cleaned.slice(headerEnd + 4);
    const headers = headerBlock.split("\r\n");
    let disposition = "";
    let partContentType = "";

    for (let h = 0; h < headers.length; h++) {
      const line = headers[h];
      if (/^content-disposition:/i.test(line)) {
        disposition = line.slice(line.indexOf(":") + 1).trim();
      } else if (/^content-type:/i.test(line)) {
        partContentType = line.slice(line.indexOf(":") + 1).trim();
      }
    }

    const meta = parseContentDisposition(disposition);
    let bodyBuffer = Buffer.from(bodyLatin1, "latin1");
    if (
      bodyBuffer.length >= 2 &&
      bodyBuffer[bodyBuffer.length - 2] === 13 &&
      bodyBuffer[bodyBuffer.length - 1] === 10
    ) {
      bodyBuffer = bodyBuffer.slice(0, -2);
    }

    if (meta.filename) {
      filePart = {
        field: meta.name || "file",
        filename: meta.filename,
        mimeType: partContentType,
        buffer: bodyBuffer,
      };
    } else if (meta.name) {
      fields[meta.name] = bodyBuffer.toString("utf8");
    }
  }

  if (!filePart || !filePart.buffer.length) {
    return { error: "multipart 요청에 file 필드가 필요합니다.", status: 400 };
  }

  return {
    prompt: (fields.prompt || fields.instruction || "").trim(),
    filename: filePart.filename,
    mimeType: filePart.mimeType,
    buffer: filePart.buffer,
  };
}

module.exports = {
  getHeaderValue,
  parseMultipartFormData,
};
