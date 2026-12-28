// Shared runtime configuration and browser session persistence.

const SESSION_KEY = "wordbook.account.session.v1";

export function appConfig() {
  return globalThis.VOCAB_APP_CONFIG && typeof globalThis.VOCAB_APP_CONFIG === "object"
    ? globalThis.VOCAB_APP_CONFIG
    : {};
}

export function getApiBase() {
  return String(appConfig().apiBase || "").trim().replace(/\/+$/, "");
}

/** Absolute URL for Python API calls; blank config means same-origin root. */
export function apiUrl(path) {
  const clean = String(path || "").replace(/^\/+/, "");
  const base = getApiBase();
  return base ? `${base}/${clean}` : `/${clean}`;
}

/** Audio URLs intentionally stay relative in static GitHub Pages mode. */
export function audioApiUrl(query) {
  const base = getApiBase();
  return base ? `${base}/api/audio?${query}` : `api/audio?${query}`;
}

export function readSession() {
  try {
    const raw = globalThis.localStorage?.getItem(SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && parsed.token && parsed.user ? parsed : null;
  } catch (_) {
    return null;
  }
}

export function writeSession(session) {
  try {
    globalThis.localStorage?.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (_) {
    /* localStorage may be unavailable in privacy mode. */
  }
}

export function updateSessionUser(user) {
  const session = readSession();
  if (!session || !user) return;
  writeSession({ ...session, user });
}

export function clearSession() {
  try {
    globalThis.localStorage?.removeItem(SESSION_KEY);
  } catch (_) {
    /* ignore */
  }
}

export function getAuthToken() {
  return readSession()?.token || null;
}
