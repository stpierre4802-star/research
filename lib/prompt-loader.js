const fs = require("fs");
const path = require("path");

const PROMPT_DIR = path.join(__dirname, "..", "prompt");
const cache = new Map();

function shouldReload() {
  return process.env.PROMPT_RELOAD === "1" || process.env.NODE_ENV !== "production";
}

function loadPromptText(name) {
  const filePath = path.join(PROMPT_DIR, name + ".md");
  if (!fs.existsSync(filePath)) {
    throw new Error("프롬프트 파일을 찾을 수 없습니다: " + filePath);
  }

  const stat = fs.statSync(filePath);
  const cached = cache.get(name);
  if (!shouldReload() && cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.text;
  }

  const text = fs.readFileSync(filePath, "utf8").trim();
  cache.set(name, { text: text, mtimeMs: stat.mtimeMs });
  return text;
}

function renderPrompt(name, vars) {
  let template = loadPromptText(name);
  Object.keys(vars || {}).forEach(function (key) {
    template = template.split("{{" + key + "}}").join(vars[key] != null ? String(vars[key]) : "");
  });

  if (/\{\{[a-z_]+\}\}/.test(template)) {
    const missing = template.match(/\{\{([a-z_]+)\}\}/g) || [];
    throw new Error("프롬프트 변수가 치환되지 않았습니다: " + missing.join(", "));
  }

  return template;
}

module.exports = {
  PROMPT_DIR,
  loadPromptText,
  renderPrompt,
};
