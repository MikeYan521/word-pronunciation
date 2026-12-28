// Account chip, authenticated summary and lightweight client preference sync.
// The dedicated login/register screen lives in pages/account-page.js.

import { api, backend, backendMode } from './api.js?v=20261228-2';
import { el, modal, toast } from './ui.js?v=20261228-2';
import {
  clearSession, readSession, writeSession,
} from './runtime.js?v=20261228-2';

const GUEST_SNAPSHOT_KEY = "wordbook.account.guest.snapshot.v1";
const STATE_KEYS = {
  game: "wordbook.game.v2",
  loop: "wordbook.loop.settings",
};

let session = readSession();
let accountAvailable = false;
let backendError = "";
let syncTimer = null;
let syncing = false;
let syncAgain = false;
let suspendAutoSync = false;

function collectClientState() {
  const state = {};
  for (const [key, storageKey] of Object.entries(STATE_KEYS)) {
    const value = globalThis.localStorage?.getItem(storageKey);
    if (typeof value === "string") state[key] = value;
  }
  return state;
}

function applyClientState(state) {
  for (const [key, storageKey] of Object.entries(STATE_KEYS)) {
    const value = state && typeof state[key] === "string" ? state[key] : null;
    try {
      if (value === null) globalThis.localStorage?.removeItem(storageKey);
      else globalThis.localStorage?.setItem(storageKey, value);
    } catch (_) {
      /* private mode / quota errors should not break authentication */
    }
  }
}

function stashGuestState() {
  try {
    globalThis.localStorage?.setItem(GUEST_SNAPSHOT_KEY, JSON.stringify(collectClientState()));
  } catch (_) { /* ignore */ }
}

function restoreGuestState() {
  try {
    const raw = globalThis.localStorage?.getItem(GUEST_SNAPSHOT_KEY);
    if (raw) applyClientState(JSON.parse(raw));
  } catch (_) {
    applyClientState({});
  }
}

async function flushAccountState({ notify = false } = {}) {
  if (!accountAvailable || !session?.token) return false;
  if (syncing) {
    syncAgain = true;
    return false;
  }
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  syncing = true;
  try {
    await api.saveAccountState(collectClientState());
    if (notify) toast('账号数据已同步', 'ok');
    return true;
  } catch (err) {
    if (notify) toast(`同步失败：${err.message}`, 'err');
    else console.warn('账号自动同步失败：', err);
    return false;
  } finally {
    syncing = false;
    if (syncAgain && session?.token) {
      syncAgain = false;
      scheduleAccountSync();
    }
  }
}

function scheduleAccountSync() {
  if (!session?.token || !accountAvailable || suspendAutoSync) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { flushAccountState().catch(() => {}); }, 320);
}

function renderAccountChip() {
  const chip = document.getElementById('account-chip');
  if (!chip) return;
  chip.classList.toggle('logged-in', Boolean(session?.user));
  chip.classList.toggle('offline', !accountAvailable);
  const label = chip.querySelector('.account-chip-label');
  if (!accountAvailable) {
    label.textContent = backendError ? '服务离线' : '本地模式';
    chip.title = backendError
      ? backendError
      : '当前是浏览器本地模式；部署账号后端并在 web/config.js 配置 apiBase 后可跨设备同步';
    return;
  }
  if (session?.user) {
    label.textContent = session.user.email;
    chip.title = `已登录：${session.user.email} · 数据已开启账号同步`;
  } else {
    label.textContent = '登录 / 注册';
    chip.title = '进入登录或注册页面，在不同设备同步学习数据';
  }
}

function showAccountDialog() {
  if (!session?.user) {
    if (location.hash.replace(/^#/, '') !== '/login') location.hash = '/login';
    return;
  }
  const note = el('div', { class: 'tiny muted account-sync-note',
    text: '宠物状态与播放设置会自动同步；单词书、收藏和掌握记录直接保存在你的账号数据空间。' });
  modal({
    title: '我的账号',
    body: el('div', { class: 'account-summary' }, [
      el('div', { class: 'account-avatar', text: (session.user.email || '?').slice(0, 1).toUpperCase() }),
      el('div', {}, [
        el('strong', { text: session.user.email }),
        el('div', { class: 'small muted', text: '已登录 · 账号同步已开启' }),
      ]),
      note,
    ]),
    actions: [
      {
        label: '立即同步',
        onClick: async () => {
          await flushAccountState({ notify: true });
          return false;
        },
      },
      {
        label: '退出登录',
        kind: 'danger',
        onClick: async () => {
          await flushAccountState();
          try { await api.logout(); } catch (_) { /* local logout still succeeds */ }
          session = null;
          clearSession();
          restoreGuestState();
          renderAccountChip();
          toast('已退出登录', 'ok');
          location.reload();
          return true;
        },
      },
    ],
  });
}

/** Read-only account state used by the dedicated login/register page. */
export function getAccountContext() {
  return {
    available: accountAvailable,
    backendError,
    session: session?.token ? { token: session.token, user: { ...session.user } } : null,
  };
}

/**
 * Register/login through the self-owned backend, persist the session and pull
 * or seed the account's synced client preferences. The caller reloads after
 * success so game state and the isolated account database are initialised.
 */
export async function authenticate(mode, email, password) {
  suspendAutoSync = true;
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  stashGuestState();
  let result;
  try {
    result = mode === 'register'
      ? await api.register(email, password)
      : await api.login(email, password);
  } catch (err) {
    suspendAutoSync = false;
    throw err;
  }
  session = { token: result.token, user: result.user };
  writeSession(session);
  if (mode === 'register') {
    await flushAccountState();
  } else {
    try {
      const remote = await api.getAccountState();
      const remoteState = remote?.state || {};
      if (Object.keys(remoteState).length) applyClientState(remoteState);
      else await flushAccountState();
    } catch (syncError) {
      console.warn('账号设置同步将在稍后重试：', syncError);
    }
  }
  return { token: session.token, user: { ...session.user } };
}

export async function initAccountUI() {
  session = readSession();
  const chip = document.getElementById('account-chip');
  chip?.addEventListener('click', showAccountDialog);
  globalThis.window?.addEventListener('vocab-auth-required', (event) => {
    session = readSession();
    renderAccountChip();
    const message = event?.detail?.message || '登录已过期，请重新登录';
    const path = location.hash.replace(/^#/, '').split('?')[0] || '/';
    if (path !== '/login' && path !== '/register') {
      toast(message, 'err');
      location.hash = '/login';
    }
  });
  globalThis.window?.addEventListener('wordbook:game-changed', scheduleAccountSync);
  globalThis.window?.addEventListener('wordbook:loop-settings-changed', scheduleAccountSync);
  globalThis.window?.addEventListener('pagehide', () => {
    if (session?.token && accountAvailable) flushAccountState().catch(() => {});
  });

  try {
    await backend();
    accountAvailable = backendMode() === 'server';
  } catch (err) {
    backendError = err?.message || String(err);
    accountAvailable = false;
  }

  if (accountAvailable && session?.token) {
    try {
      const result = await api.currentUser();
      session = { ...session, user: result.user };
      writeSession(session);
    } catch (_) {
      session = null;
      clearSession();
    }
  } else if (!accountAvailable) {
    session = null;
  }
  renderAccountChip();
  if (session?.token) scheduleAccountSync();
}
