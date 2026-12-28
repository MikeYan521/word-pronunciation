// Bootstrap: health chip + hash router.

import { api } from './api.js?v=20261228-2';
import * as home from './pages/home.js?v=20261228-2';
import * as book from './pages/book.js?v=20261228-2';
import * as parsePage from './pages/parse.js?v=20261228-2';
import * as chapter from './pages/chapter.js?v=20261228-2';
import * as word from './pages/word.js?v=20261228-2';
import * as stats from './pages/stats.js?v=20261228-2';
import * as gamePage from './pages/game.js?v=20261228-2';
import * as accountPage from './pages/account-page.js?v=20261228-2';
import { runUnmount } from './lifecycle.js?v=20261228-2';
import { initGameTracking } from './core/game.js?v=20261228-2';
import { initAccountUI } from './account.js?v=20261228-2';

const view = document.getElementById('view');

const routes = [
  [/^\/?$/, () => home.render(view)],
  [/^\/books\/?$/, () => home.renderBooks(view)],
  [/^\/parse\/(\d+)$/, (id) => parsePage.render(view, Number(id))],
  [/^\/book\/(\d+)$/, (id) => book.render(view, Number(id))],
  [/^\/chapter\/(\d+)$/, (id) => chapter.render(view, Number(id))],
  [/^\/word\/(\d+)$/, (id) => word.render(view, Number(id))],
  [/^\/game(?:\/(pets|furniture|shop|backpack|scenes|farm))?\/?$/, (tab) => gamePage.render(view, tab || "home")],
  [/^\/stats\/?$/, (q) => stats.render(view, q)],
  [/^\/login\/?$/, () => accountPage.render(view, 'login')],
  [/^\/register\/?$/, () => accountPage.render(view, 'register')],
];

export function navigate(path) {
  if (location.hash.slice(1) === path) handleRoute();
  else location.hash = path;
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, query] = raw.split('?');
  const params = Object.fromEntries(new URLSearchParams(query || ''));
  return { path, params };
}

function setActiveNav(path) {
  const key = path.startsWith('/game/farm') ? 'farm'
      : path.startsWith('/game/shop') ? 'shop'
      : path.startsWith('/game/backpack') ? 'backpack'
      : path.startsWith('/game') ? 'game'
      : path.startsWith('/stats') ? 'stats'
      : path.startsWith('/book') || path.startsWith('/chapter') || path.startsWith('/parse') || path.startsWith('/books') ? 'learning'
        : 'learning';
  document.querySelectorAll('#main-nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.nav === key);
  });
}

async function handleRoute() {
  const { path, params } = parseHash();
  runUnmount();                 // 清理上一页的定时器 / 音频任务 / 事件
  setActiveNav(path);
  view.classList.toggle('game-view', path.startsWith('/game'));
  window.scrollTo({ top: 0 });
  for (const [pattern, handler] of routes) {
    const match = path.match(pattern);
    if (!match) continue;
    view.innerHTML = '';
    try {
      await handler(match[1], params);
    } catch (err) {
      console.error(err);
      view.innerHTML = `<div class="notice danger">页面加载失败：${err.message}</div>`;
    }
    return;
  }
  view.innerHTML = '<div class="notice warn">未找到该页面。<a href="#/">返回首页</a></div>';
}

async function health() {
  const chip = document.getElementById('health-chip');
  try {
    const data = await api.health();
    const providers = (data.audio_providers || []).map((p) => p.name).join(' + ');
    chip.className = 'health ok';
    chip.textContent = `词库 ${data.ipa.us_entries} 词 · OCR ${data.ocr.available ? '可用' : '不可用'}`;
    chip.title = `发音来源：${providers}\nOCR：${data.ocr.available ? '可用' : data.ocr.reason}`;
  } catch (err) {
    chip.className = 'health bad';
    chip.textContent = '后端未连接';
    chip.title = err.message;
  }
}

window.addEventListener('hashchange', handleRoute);
initGameTracking();
async function boot() {
  await initAccountUI();
  health();
  handleRoute();
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
