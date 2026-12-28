// Account chip + email/password dialogs + lightweight client preference sync.

import { api, backend, backendMode } from './api.js?v=20261228-1';
import { el, modal, mount, toast } from './ui.js?v=20261228-1';
import {
  clearSession, getApiBase, readSession, writeSession,
} from './runtime.js?v=20261228-1';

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
let authDialogOpen = false;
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
    chip.title = '使用邮箱注册或登录，在不同设备同步学习数据';
  }
}

function field(labelText, input) {
  return el('label', { class: 'auth-field' }, [
    el('span', { class: 'auth-label', text: labelText }),
    input,
  ]);
}

function showAccountUnavailable() {
  modal({
    title: '账号服务未连接',
    body: el('div', { class: 'auth-note' }, [
      el('p', { text: '当前页面运行在浏览器本地模式，数据只保存在这个浏览器中。' }),
      el('p', { text: '要启用邮箱账号和跨设备同步，需要启动项目的 Python 服务，并在 web/config.js 中把 apiBase 配置为账号后端的 HTTPS 地址。' }),
      el('p', { class: 'small muted', text: backendError || `当前 apiBase：${getApiBase() || '（同源）'}` }),
    ]),
  });
}

function showAuthDialog(initialMode = 'login') {
  if (authDialogOpen) return;
  authDialogOpen = true;
  let mode = initialMode;
  let busy = false;

  const emailInput = el('input', {
    type: 'email', name: 'email', placeholder: 'name@qq.com',
    autocomplete: 'username', inputmode: 'email', required: true,
  });
  const passwordInput = el('input', {
    type: 'password', name: 'password', placeholder: '至少 8 个字符',
    autocomplete: 'current-password', minlength: '8', maxlength: '256', required: true,
  });
  const confirmInput = el('input', {
    type: 'password', name: 'password_confirm', placeholder: '再次输入密码',
    autocomplete: 'new-password', minlength: '8', maxlength: '256',
  });
  const confirmField = field('确认密码', confirmInput);
  const errorBox = el('div', { class: 'auth-error', role: 'alert' });
  const submit = el('button', { class: 'btn primary auth-submit', type: 'submit' });
  const switchButton = el('button', { class: 'auth-switch', type: 'button' });
  const intro = el('p', { class: 'small muted auth-intro' });
  const form = el('form', { class: 'auth-form' }, [
    intro,
    field('邮箱', emailInput),
    field('密码', passwordInput),
    confirmField,
    errorBox,
    submit,
    switchButton,
  ]);

  function syncMode(clearError = true) {
    const registering = mode === 'register';
    confirmField.hidden = !registering;
    confirmInput.required = registering;
    passwordInput.autocomplete = registering ? 'new-password' : 'current-password';
    submit.textContent = registering ? '注册并登录' : '登录';
    intro.textContent = registering
      ? '创建应用自己的账号。密码只以加盐哈希保存，不会保存明文。'
      : '登录后，单词书、收藏、掌握状态和学习记录会在不同设备间同步。';
    switchButton.textContent = registering ? '已有账号？去登录' : '还没有账号？用邮箱注册';
    document.getElementById('modal-title').textContent = registering ? '邮箱注册' : '账号登录';
    if (clearError) errorBox.textContent = '';
  }

  switchButton.addEventListener('click', () => {
    if (busy) return;
    mode = mode === 'login' ? 'register' : 'login';
    syncMode();
    emailInput.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email || !password) {
      errorBox.textContent = '请输入邮箱和密码';
      return;
    }
    if (mode === 'register' && password !== confirmInput.value) {
      errorBox.textContent = '两次输入的密码不一致';
      return;
    }
    busy = true;
    suspendAutoSync = true;
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    submit.disabled = true;
    switchButton.disabled = true;
    errorBox.textContent = '';
    submit.textContent = mode === 'register' ? '正在注册…' : '正在登录…';
    try {
      stashGuestState();
      const result = mode === 'register'
        ? await api.register(email, password)
        : await api.login(email, password);
      session = { token: result.token, user: result.user };
      writeSession(session);
      if (mode === 'register') {
        // Queue is cleared inside flushAccountState, so the periodic pet
        // autosave cannot race the first sync on the same connection.
        try { await flushAccountState(); } catch (syncError) {
          console.warn('首次同步将在稍后重试：', syncError);
        }
      } else {
        const remote = await api.getAccountState();
        const remoteState = remote?.state || {};
        if (Object.keys(remoteState).length) applyClientState(remoteState);
        else await flushAccountState();
      }
      dialog.close();
      toast(mode === 'register' ? '注册成功，已登录并开启同步' : '登录成功，正在同步数据', 'ok');
      location.reload();
    } catch (err) {
      suspendAutoSync = false;
      errorBox.textContent = err.message || '操作失败，请稍后再试';
    } finally {
      busy = false;
      submit.disabled = false;
      switchButton.disabled = false;
      syncMode(false);
    }
  });

  const dialog = modal({ title: '账号登录', body: form, actions: [] });
  const host = document.getElementById('modal-host');
  const observer = new MutationObserver(() => {
    if (host.classList.contains('hidden')) {
      authDialogOpen = false;
      observer.disconnect();
    }
  });
  observer.observe(host, { attributes: true, attributeFilter: ['class'] });
  syncMode();
  queueMicrotask(() => emailInput.focus());
}

function showAccountDialog() {
  if (!accountAvailable) {
    showAccountUnavailable();
    return;
  }
  if (!session?.user) {
    showAuthDialog('login');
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

export async function initAccountUI() {
  session = readSession();
  const chip = document.getElementById('account-chip');
  chip?.addEventListener('click', showAccountDialog);
  globalThis.window?.addEventListener('vocab-auth-required', (event) => {
    session = readSession();
    renderAccountChip();
    const message = event?.detail?.message || '登录已过期，请重新登录';
    if (!authDialogOpen) {
      toast(message, 'err');
      showAccountDialog();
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
