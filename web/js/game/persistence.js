export const GAME_STORAGE_KEY = "wordbook.game.v2";
export const LEGACY_GAME_STORAGE_KEY = "wordbook.game.v1";

function parse(raw) {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value : null;
  } catch (_) {
    return null;
  }
}

export function readPersistedGame(storage = globalThis.localStorage) {
  try {
    const current = parse(storage?.getItem(GAME_STORAGE_KEY));
    if (current) return { value: current, source: GAME_STORAGE_KEY, migrated: false };
    const legacy = parse(storage?.getItem(LEGACY_GAME_STORAGE_KEY));
    if (legacy) return { value: legacy, source: LEGACY_GAME_STORAGE_KEY, migrated: true };
  } catch (_) {
    /* localStorage can be unavailable in privacy mode. */
  }
  return { value: null, source: null, migrated: false };
}

export function writePersistedGame(storage, state) {
  try {
    storage?.setItem(GAME_STORAGE_KEY, JSON.stringify(state));
    globalThis.window?.dispatchEvent?.(new CustomEvent("wordbook:game-changed"));
    return true;
  } catch (_) {
    return false;
  }
}

export function removePersistedGame(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(GAME_STORAGE_KEY);
  } catch (_) {
    /* ignore */
  }
}
