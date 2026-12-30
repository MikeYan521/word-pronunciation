// 本地 Python 后端实现（python run.py 启动时使用）。
// api.js 探测到 /api/health 可用时会自动选用本实现。

import {
  apiUrl, getAuthToken, clearSession,
} from './runtime.js?v=20261228-2';

async function request(method, url, body, options = {}) {
  const init = { method, headers: {} };
  const token = options.auth === false ? null : getAuthToken();
  if (token) init.headers.Authorization = `Bearer ${token}`;
  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    // Escape non-ASCII characters so Content-Length is identical in bytes and
    // UTF-16 code units even behind lightweight test proxies.
    init.body = JSON.stringify(body).replace(
      /[^\x00-\x7F]/g,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
    );
  }
  if (options.raw) {
    init.headers = { ...init.headers, ...(options.headers || {}) };
  }
  const response = await fetch(apiUrl(url), init);
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (_) { data = { raw: text }; }
  }
  if (!response.ok) {
    const message = (data && (data.error || data.detail)) || `请求失败 (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    if (response.status === 401 && options.auth !== false) {
      if (token) clearSession();
      globalThis.window?.dispatchEvent?.(new CustomEvent('vocab-auth-required', {
        detail: { message },
      }));
    }
    throw err;
  }
  return data;
}

export const serverApi = {
  health: () => request('GET', '/api/health'),
  register: (email, password) => request('POST', '/api/auth/register', {
    email, password,
  }, { auth: false }),
  login: (email, password) => request('POST', '/api/auth/login', {
    email, password,
  }, { auth: false }),
  currentUser: () => request('GET', '/api/auth/me'),
  logout: () => request('POST', '/api/auth/logout', {}),
  getAccountState: () => request('GET', '/api/account/state'),
  saveAccountState: (state) => request('POST', '/api/account/state', { state }),

  listTextbooks: () => request('GET', '/api/textbooks'),
  createCustomWordbook: (payload) => request('POST', '/api/wordbooks/custom', payload),
  getTextbook: (id) => request('GET', `/api/textbooks/${id}`),
  preview: (id) => request('GET', `/api/textbooks/${id}/preview`),
  textbookStatus: (id) => request('GET', `/api/textbooks/${id}/status`),
  renameTextbook: (id, title) => request('PATCH', `/api/textbooks/${id}`, { title }),
  deleteTextbook: (id) => request('DELETE', `/api/textbooks/${id}`),

  exportTextbook: (id) => request('GET', `/api/textbooks/${id}/export`),

  importTextbook: (payload) => request('POST', '/api/textbooks/import', payload),
  applyChapters: (id, chapters) => request('POST', `/api/textbooks/${id}/chapters`, { chapters }),
  redetectChapters: (id) => request('POST', `/api/textbooks/${id}/redetect-chapters`),
  chapterRange: (chapterId, payload) => request('POST', `/api/chapters/${chapterId}/range`, payload),
  reparse: (id, useOcr) => request('POST', `/api/textbooks/${id}/reparse`, { use_ocr: !!useOcr }),

  upload: (file, { title, useOcr } = {}) => {
    const form = new FormData();
    form.append('file', file, file.name);
    if (title) form.append('title', title);
    if (useOcr) form.append('use_ocr', '1');
    return request('POST', '/api/uploads', form);
  },

  getChapter: (id) => request('GET', `/api/chapters/${id}`),
  addWord: (chapterId, word, options = {}) => request('POST', `/api/chapters/${chapterId}/words`, {
    word,
    after_word_id: options.afterWordId ?? null,
  }),
  removeWord: (chapterId, wordId) => request('DELETE', `/api/chapters/${chapterId}/words/${wordId}`),
  listWords: (bookId, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request('GET', `/api/textbooks/${bookId}/words${query ? '?' + query : ''}`);
  },
  getWord: (id) => request('GET', `/api/words/${id}`),
  updateWord: (id, patch) => request('PATCH', `/api/words/${id}`, patch),
  enrich: (wordIds, force = false) => request('POST', '/api/enrich', { word_ids: wordIds, force }),

  audioUrl: (wordId, accent, refresh = false) =>
    apiUrl(`api/audio?word_id=${wordId}&accent=${accent}${refresh ? '&refresh=1' : ''}`),
  audioByWord: (word, accent, refresh = false) =>
    apiUrl(`api/audio?word=${encodeURIComponent(word)}&accent=${accent}${refresh ? '&refresh=1' : ''}`),
  probeAudio: (wordIds, accents = ['uk', 'us']) =>
    request('POST', '/api/audio/probe', { word_ids: wordIds, accents }),
  audioSources: () => request('GET', '/api/audio/sources'),

  stats: (bookId) => request('GET', `/api/stats${bookId ? '?textbook_id=' + bookId : ''}`),
  lookup: (word) => request('GET', `/api/dictionary/${encodeURIComponent(word)}`),
};
