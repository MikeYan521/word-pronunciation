// API 入口：自动选择后端实现。
//
//   * 本地运行（python run.py）→ 探测到 /api/health，走 api.server.js（Python + SQLite）
//   * Netlify 静态部署        → 探测失败，走 api.static.js（浏览器内解析 + IndexedDB）
//
// 两种实现的对外方法完全一致，页面代码无需感知差异。

import { apiUrl, audioApiUrl, getApiBase } from "./runtime.js?v=20261228-2";

let implPromise = null;
let implMode = null;

async function detectImplementation() {
  try {
    // 相对路径：在子目录部署时（GitHub Pages）会 404，从而正确进入静态模式
    const configured = Boolean(getApiBase());
    const res = await fetch(configured ? apiUrl("api/health") : "api/health", { cache: "no-store" });
    if (res.ok) {
      const mod = await import("./api.server.js?v=20261230-1");
      implMode = "server";
      return mod.serverApi;
    }
    if (configured) throw new Error(`账号服务返回 HTTP ${res.status}`);
  } catch (err) {
    if (getApiBase()) {
      throw new Error(`无法连接账号服务：${err && err.message ? err.message : err}`);
    }
    /* 静态模式：没有 /api/health */
  }
  try {
    const mod = await import("./api.static.js?v=20261230-1");
    implMode = "static";
    return mod.staticApi;
  } catch (err) {
    // 上传不完整时（缺 js/api.static.js）给一句能照着做的提示，
    // 而不是抛出 "Failed to fetch dynamically imported module"
    const detail = (err && err.message) || String(err);
    throw new Error(
      "前端文件不完整：加载 js/api.static.js 失败。"
      + "请确认 web/ 目录下的文件已全部上传（重新上传完整压缩包最稳妥）。"
      + `原始错误：${detail}`,
    );
  }
}

export function backend() {
  if (!implPromise) implPromise = detectImplementation();
  return implPromise;
}

/** 同步返回已经检测出的后端类型；首次页面数据请求完成后即可使用。 */
export function backendMode() {
  return implMode;
}

/** 发音 URL（同步）：两种后端都支持按 word 查询，因此可以直接拼接。 */
export function audioUrlFor(word, accent, refresh = false) {
  const lemma = word && typeof word === "object" ? (word.lemma || word.display || "") : String(word || "");
  const suffix = refresh ? "&refresh=1" : "";
  return audioApiUrl(`word=${encodeURIComponent(lemma)}&accent=${accent}${suffix}`);
}

export const api = new Proxy({}, {
  get(_target, name) {
    if (name === "audioUrl") {
      return (wordId, accent, refresh) => audioUrlFor({ lemma: String(wordId) }, accent, refresh);
    }
    if (name === "audioByWord") {
      return (word, accent, refresh) => audioUrlFor(word, accent, refresh);
    }
    return (...args) => backend().then((impl) => {
      const fn = impl[name];
      if (typeof fn !== "function") throw new Error(`此后端未实现方法：${String(name)}`);
      return fn.apply(impl, args);
    });
  },
});
