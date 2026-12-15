// Lightweight pet-game economy and listening progress.
// Kept separate from word-book storage so existing learning data stays intact.

export const GAME_STORAGE_KEY = "wordbook.game.v1";

export const DAILY_TASKS = [
  { id: "words20", kind: "words", target: 20, reward: 10, label: "听 20 个不同单词" },
  { id: "words50", kind: "words", target: 50, reward: 20, label: "听 50 个不同单词" },
  { id: "words100", kind: "words", target: 100, reward: 40, label: "听 100 个不同单词" },
  { id: "minutes5", kind: "seconds", target: 300, reward: 5, label: "累计听力 5 分钟" },
  { id: "minutes15", kind: "seconds", target: 900, reward: 10, label: "累计听力 15 分钟" },
  { id: "minutes30", kind: "seconds", target: 1800, reward: 20, label: "累计听力 30 分钟" },
];

const PET_LEVELS = [
  { level: 1, at: 0, title: "初次相遇" },
  { level: 2, at: 300, title: "认真学习" },
  { level: 3, at: 900, title: "默契伙伴" },
  { level: 4, at: 1800, title: "最佳学伴" },
  { level: 5, at: 3600, title: "星光搭档" },
];

export function gameDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function emptyDaily(date) {
  return {
    date,
    words: [],
    seconds: 0,
    claimed: [],
    earned: 0,
  };
}

function initialState(date) {
  return {
    coins: 0,
    streak: 0,
    totalStudySeconds: 0,
    daily: emptyDaily(date),
    pet: {
      id: "red-panda",
      name: "小熊猫",
      level: 1,
      title: "初次相遇",
      mood: 78,
      satiety: 72,
      energy: 84,
      bond: 12,
      action: "idle",
    },
    room: {
      id: "bedroom",
      ownedFurniture: ["bed", "desk", "chair", "window", "rug"],
    },
    history: [],
  };
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function levelFor(seconds) {
  let found = PET_LEVELS[0];
  for (const item of PET_LEVELS) {
    if (seconds >= item.at) found = item;
  }
  return found;
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createGameEngine({
  storage = globalThis.localStorage,
  now = () => new Date(),
} = {}) {
  let listeners = new Set();
  let endTimer = null;
  let state;

  function read() {
    try {
      const raw = storage?.getItem(GAME_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function save() {
    try {
      storage?.setItem(GAME_STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      /* localStorage can be unavailable in privacy mode. */
    }
  }

  function notify() {
    const snapshot = api.snapshot();
    listeners.forEach((listener) => {
      try { listener(snapshot); } catch (_) { /* isolate UI errors */ }
    });
  }

  function ensureToday() {
    const currentDate = now();
    const today = gameDateKey(currentDate);
    if (state.daily.date === today) return false;

    const yesterdayDate = new Date(currentDate);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = gameDateKey(yesterdayDate);
    const studiedYesterday = state.daily.date === yesterday
      && (state.daily.words.length > 0 || state.daily.seconds > 0);
    state.streak = studiedYesterday ? state.streak + 1 : 0;
    state.daily = emptyDaily(today);
    return true;
  }

  function normalize(raw) {
    const base = initialState(gameDateKey(now()));
    if (!raw || typeof raw !== "object") return base;
    const merged = {
      ...base,
      ...raw,
      daily: { ...base.daily, ...(raw.daily || {}) },
      pet: { ...base.pet, ...(raw.pet || {}) },
      room: { ...base.room, ...(raw.room || {}) },
      history: Array.isArray(raw.history) ? raw.history.slice(-100) : [],
    };
    merged.daily.words = Array.isArray(merged.daily.words) ? merged.daily.words : [];
    merged.daily.claimed = Array.isArray(merged.daily.claimed) ? merged.daily.claimed : [];
    return merged;
  }

  state = normalize(read());
  if (ensureToday()) save();

  const api = {
    snapshot() {
      ensureToday();
      const level = levelFor(Number(state.totalStudySeconds) || 0);
      const nextLevel = PET_LEVELS.find((item) => item.level === level.level + 1) || null;
      return {
        ...copy(state),
        studying: Boolean(state.studying),
        tasks: DAILY_TASKS.map((task) => {
          const progress = task.kind === "words" ? state.daily.words.length : state.daily.seconds;
          return {
            ...task,
            progress: Math.min(task.target, progress),
            completed: progress >= task.target,
            claimed: state.daily.claimed.includes(task.id),
          };
        }),
        pet: {
          ...copy(state.pet),
          level: level.level,
          levelTitle: level.title,
          nextLevelAt: nextLevel ? nextLevel.at : null,
          levelProgress: nextLevel
            ? Math.min(1, (state.totalStudySeconds - level.at) / (nextLevel.at - level.at))
            : 1,
        },
      };
    },

    recordListening({ wordId, lemma, seconds }) {
      const changedDate = ensureToday();
      const duration = Math.max(0, Math.min(60, Number(seconds) || 0));
      if (duration < 0.15) return this.snapshot();
      const id = String(lemma || wordId || "").trim().toLowerCase();
      if (id && !state.daily.words.includes(id)) state.daily.words.push(id);
      state.daily.seconds = Math.round((Number(state.daily.seconds) + duration) * 10) / 10;
      state.totalStudySeconds = Math.round((Number(state.totalStudySeconds) + duration) * 10) / 10;
      state.streak = Math.max(1, state.streak);
      const level = levelFor(state.totalStudySeconds);
      state.pet.level = level.level;
      state.pet.title = level.title;
      state.pet.mood = clamp(state.pet.mood + 0.35);
      state.pet.bond = clamp(state.pet.bond + 0.2);
      state.pet.energy = clamp(state.pet.energy - 0.15);
      save();
      notify();
      return this.snapshot(changedDate);
    },

    claimTask(taskId) {
      ensureToday();
      const task = DAILY_TASKS.find((item) => item.id === taskId);
      if (!task) return { ok: false, message: "任务不存在" };
      if (state.daily.claimed.includes(task.id)) return { ok: false, message: "奖励已经领取" };
      const progress = task.kind === "words" ? state.daily.words.length : state.daily.seconds;
      if (progress < task.target) return { ok: false, message: "任务尚未完成" };
      state.daily.claimed.push(task.id);
      state.daily.earned += task.reward;
      state.coins += task.reward;
      state.history.push({ at: now().toISOString(), type: "task_reward", task: task.id, coins: task.reward });
      save();
      notify();
      return { ok: true, reward: task.reward, state: this.snapshot() };
    },

    interact(kind = "pet") {
      const actions = {
        pet: { action: "happy", mood: 4, bond: 2 },
        feed: { action: "eat", satiety: 12, mood: 2 },
        play: { action: "play", mood: 8, energy: -6, bond: 3 },
        rest: { action: "sleep", energy: 12, mood: 1 },
        read: { action: "read", mood: 3, energy: -2, bond: 2 },
      };
      const change = actions[kind] || actions.pet;
      state.pet.action = change.action;
      for (const key of ["mood", "satiety", "energy", "bond"]) {
        if (change[key]) state.pet[key] = clamp(state.pet[key] + change[key]);
      }
      save();
      notify();
      return this.snapshot();
    },

    setStudying(studying) {
      if (endTimer) {
        clearTimeout(endTimer);
        endTimer = null;
      }
      state.studying = Boolean(studying);
      state.pet.action = studying ? "study" : "idle";
      if (!studying) {
        endTimer = setTimeout(() => {
          endTimer = null;
          state.pet.action = "idle";
          notify();
        }, 2200);
      }
      notify();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    reset() {
      state = initialState(gameDateKey(now()));
      save();
      notify();
    },
  };

  return api;
}

export const game = createGameEngine();

let trackingStarted = false;

export function initGameTracking() {
  if (trackingStarted || typeof window === "undefined") return;
  trackingStarted = true;
  const updateTopCoins = (snapshot = game.snapshot()) => {
    const node = typeof document !== "undefined" ? document.getElementById("top-coin-count") : null;
    if (node) node.textContent = String(snapshot.coins);
  };
  game.subscribe(updateTopCoins);
  updateTopCoins();
  window.addEventListener("wordbook:audio-start", () => game.setStudying(true));
  window.addEventListener("wordbook:audio-resumed", () => game.setStudying(true));
  window.addEventListener("wordbook:audio-paused", () => game.setStudying(false));
  window.addEventListener("wordbook:audio-ended", (event) => {
    const detail = event.detail || {};
    game.recordListening(detail);
    game.setStudying(false);
  });
  window.addEventListener("wordbook:audio-stopped", () => game.setStudying(false));
}
