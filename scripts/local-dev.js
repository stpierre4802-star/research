/**
 * Vercel dev 대체 — 동일한 api/*.js 핸들러 + .env 로드 + 정적 파일 제공
 * Vercel CLI 로그인 없이 로컬 테스트 가능 (npm run dev)
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const ROOT = path.join(__dirname, "..");
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const API_ROUTES = {
  "/api/health": "../api/health.js",
  "/api/tavily": "../api/tavily.js",
  "/api/search": "../api/search.js",
  "/api/gemini": "../api/gemini.js",
  "/api/research": "../api/research.js",
  "/api/reports": "../api/reports.js",
  "/api/kakao": "../api/kakao.js",
  "/api/analyze-file": "../api/analyze-file.js",
};

function readRawBody(req) {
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

function readBody(req) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    req.on("data", function (chunk) {
      chunks.push(chunk);
    });
    req.on("end", function () {
      const raw = Buffer.concat(chunks).toString();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on("error", reject);
  });
}

function createRes(res) {
  let statusCode = 200;
  const headers = {};
  let ended = false;

  return {
    status: function (code) {
      statusCode = code;
      return this;
    },
    setHeader: function (key, value) {
      headers[key] = value;
    },
    redirect: function (code, url) {
      if (ended) return this;
      ended = true;
      headers.Location = url;
      res.writeHead(code || 302, headers);
      res.end();
      return this;
    },
    json: function (data) {
      if (ended) return this;
      ended = true;
      headers["Content-Type"] = "application/json; charset=utf-8";
      headers["Cache-Control"] = "no-store";
      const body = JSON.stringify(data);
      res.writeHead(statusCode, headers);
      res.end(body);
      return this;
    },
  };
}

async function handleApi(pathname, req, res) {
  let normalized = pathname.replace(/\/+$/, "") || "/";

  const kakaoSubpaths = {
    "/api/kakao/login": "login",
    "/api/kakao/callback": "callback",
    "/api/kakao/status": "status",
    "/api/kakao/logout": "logout",
    "/api/kakao/send": "send",
  };
  if (kakaoSubpaths[normalized]) {
    normalized = "/api/kakao";
  }

  const relativePath = API_ROUTES[normalized];
  if (!relativePath) {
    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        error: "Not found",
        path: normalized,
        hint: "dev.bat을 재시작하면 최신 API 라우트가 반영됩니다.",
      })
    );
    return;
  }

  const handlerPath = path.join(__dirname, relativePath);
  delete require.cache[require.resolve(handlerPath)];
  const handler = require(handlerPath);

  const url = new URL(req.url, "http://localhost:" + PORT);
  const query = {};
  url.searchParams.forEach(function (value, key) {
    query[key] = value;
  });

  const kakaoAction = kakaoSubpaths[pathname.replace(/\/+$/, "") || "/"];
  if (kakaoAction) {
    query.action = kakaoAction;
  }

  const body =
    req.method === "POST" || req.method === "PUT" || req.method === "PATCH"
      ? normalized === "/api/analyze-file"
        ? {}
        : await readBody(req)
      : {};

  const rawBody =
    normalized === "/api/analyze-file" &&
    (req.method === "POST" || req.method === "PUT" || req.method === "PATCH")
      ? await readRawBody(req)
      : null;

  const mockReq = {
    method: req.method,
    query: query,
    body: body,
    headers: req.headers,
    rawBody: rawBody,
  };

  await handler(mockReq, createRes(res));
}

function serveStatic(pathname, res) {
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, function (err, data) {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
    });
    res.end(data);
  });
}

const server = http.createServer(async function (req, res) {
  const url = new URL(req.url, "http://localhost:" + PORT);
  let pathname = decodeURIComponent(url.pathname);

  if (pathname === "/") {
    pathname = "/index.html";
  }

  if (pathname.startsWith("/api/")) {
    try {
      await handleApi(pathname, req, res);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: err.message || "Internal server error" }));
    }
    return;
  }

  serveStatic(pathname, res);
});

server.on("error", function (err) {
  if (err.code === "EADDRINUSE") {
    console.error("");
    console.error("[ERROR] 포트 " + PORT + "이(가) 이미 사용 중입니다.");
    console.error("  기존 서버가 실행 중이면 http://localhost:" + PORT + " 로 접속하세요.");
    console.error("  종료 후 재시작: 해당 터미널에서 Ctrl+C");
    console.error("  Windows: netstat -ano | findstr :" + PORT);
    console.error("           taskkill /PID <PID> /F");
    console.error("");
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, function () {
  console.log("");
  console.log("========================================");
  console.log(" 방산 리서치 아카이브 — 로컬 개발 서버");
  console.log(" (Vercel api/*.js 핸들러 + .env 자동 로드)");
  console.log("========================================");
  console.log("  http://localhost:" + PORT + "              index.html");
  console.log("  http://localhost:" + PORT + "/api/health   환경 변수 확인");
  console.log("  http://localhost:" + PORT + "/api/tavily   Tavily (POST)");
  console.log("  http://localhost:" + PORT + "/api/search   네이버 (GET)");
  console.log("  http://localhost:" + PORT + "/api/gemini    Gemini (POST)");
  console.log("  http://localhost:" + PORT + "/api/research  리서치 (POST)");
  console.log("  http://localhost:" + PORT + "/api/reports   보고서 목록 (GET)");
  console.log("  http://localhost:" + PORT + "/api/analyze-file  파일 분석 (POST)");
  console.log("");
  console.log("  Vercel CLI와 동일하게 테스트: npm run dev:vercel");
  console.log("  (최초 1회 vercel login 필요)");
  console.log("");
  console.log("  종료: Ctrl+C");
  console.log("");
});
