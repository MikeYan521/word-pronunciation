import { el, mount, toast, progressBar } from "../ui.js";
import { game } from "../core/game.js?v=20261228-2";
import { onUnmount } from "../lifecycle.js?v=20261228-2";
import { RoomView } from "../game/room-view.js?v=20261228-2";

const PET_ACTION_TEXT = {
  idle: "小熊猫在房间里自由活动。",
  walk: "小熊猫正在房间里散步。",
  study: "加油学习！我陪你一起听单词。",
  happy: "和你在一起真开心！",
  sleep: "小熊猫躺在床上打起了小呼噜。",
  play: "小熊猫在地毯上玩球。",
  eat: "小熊猫正在吃点心。",
  read: "小熊猫抱着英语书认真翻看。",
};

const QUICK_NAV = [
  ["home", "#/game", "主页"],
  ["pets", "#/game/pets", "宠物"],
  ["furniture", "#/game/furniture", "家具"],
  ["shop", "#/game/shop", "商店"],
  ["backpack", "#/game/backpack", "背包"],
  ["scenes", "#/game/scenes", "场景"],
];

const QUICK_ICONS = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.2 12 4l8.5 7.2v8.3a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z" fill="currentColor"/><path d="M2.3 11.7 12 3.3l9.7 8.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pets: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="14.8" rx="5.3" ry="4.5" fill="currentColor"/><circle cx="6.2" cy="10.3" r="2.2" fill="currentColor"/><circle cx="10" cy="6.8" r="2.2" fill="currentColor"/><circle cx="14.4" cy="6.8" r="2.2" fill="currentColor"/><circle cx="18" cy="10.4" r="2.1" fill="currentColor"/></svg>',
  furniture: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11.2V8.4A2.4 2.4 0 0 1 7.4 6h9.2A2.4 2.4 0 0 1 19 8.4v2.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4.2 11.7a2 2 0 0 1 2-1.9h11.6a2 2 0 0 1 2 1.9v4.2a1.8 1.8 0 0 1-1.8 1.8H6a1.8 1.8 0 0 1-1.8-1.8zm2.2 6v2m11.2-2v2" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  shop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5.2h2.1l2 10.3h9.8l2-7.1H6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.1" cy="19" r="1.5" fill="currentColor"/><circle cx="17.2" cy="19" r="1.5" fill="currentColor"/></svg>',
  backpack: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7.5V6.4a4 4 0 0 1 8 0v1.1" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><rect x="5" y="7.5" width="14" height="13" rx="3.5" fill="currentColor"/><rect x="8" y="12.5" width="8" height="5" rx="1.6" fill="#fff5e5"/></svg>',
  scenes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6.2-5.4 6.2-11.1a6.2 6.2 0 1 0-12.4 0C5.8 15.6 12 21 12 21" fill="currentColor"/><circle cx="12" cy="9.8" r="2.5" fill="#fff5e5"/></svg>',
};

function formatSeconds(value) {
  const total = Math.max(0, Math.round(Number(value) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function scene(snapshot) {
  const action = snapshot.pet.action || "idle";
  return el("section", { class: "game-room-card" }, [
    el("div", {
      class: "game-room illustrated-room interactive-room",
      dataset: { action },
    }, [
      el("div", { class: "room-edit-toolbar" }, [
        el("button", {
          class: "btn small room-edit-toggle",
          type: "button",
          text: "布置房间",
          "aria-pressed": "false",
        }),
        el("button", {
          class: "btn small room-edit-reset",
          type: "button",
          text: "恢复默认",
          hidden: true,
        }),
        el("span", {
          class: "room-edit-hint",
          text: "拖动家具调整位置；方向键微调，Esc 取消",
          hidden: true,
        }),
      ]),
      el("div", {
        class: "pet-speech",
        role: "status",
        "aria-live": "polite",
        text: PET_ACTION_TEXT[action] || PET_ACTION_TEXT.idle,
      }),
      el("div", {
        class: "study-indicator",
        text: "● 正在陪学",
        hidden: !snapshot.studying,
      }),
    ]),
    el("div", { class: "pet-interactions" }, [
      el("button", { class: "btn small", text: "抚摸", onclick: () => game.interact("pet") }),
      el("button", { class: "btn small", text: "喂食", onclick: () => game.interact("feed") }),
      el("button", { class: "btn small", text: "玩耍", onclick: () => game.interact("play") }),
      el("button", { class: "btn small", text: "休息", onclick: () => game.interact("rest") }),
      el("button", { class: "btn small", text: "一起读", onclick: () => game.interact("read") }),
    ]),
  ]);
}

function taskList(snapshot) {
  return el("div", { class: "task-list" }, snapshot.tasks.map((task) => {
    const progress = task.kind === "seconds"
      ? `${formatSeconds(task.progress)} / ${formatSeconds(task.target)}`
      : `${task.progress} / ${task.target}`;
    return el("div", {
      class: `daily-task ${task.completed ? "completed" : ""} ${task.claimed ? "claimed" : ""}`,
    }, [
      el("div", { class: "daily-task-copy" }, [
        el("div", { class: "task-title-line" }, [
          el("span", { class: "task-name", text: task.label }),
          el("span", { class: "task-progress", text: `${progress} · +${task.reward}` }),
        ]),
        progressBar(
          task.kind === "words" ? task.progress : (task.progress / 60),
          task.kind === "words" ? task.target : (task.target / 60),
          task.kind === "words" ? "green" : "",
        ),
      ]),
      task.claimed
        ? el("span", { class: "tag ok", text: "已领取" })
        : el("button", {
          class: `btn small ${task.completed ? "primary" : ""}`,
          text: task.completed ? "领取" : "未完成",
          disabled: !task.completed,
          onclick: () => {
            const result = game.claimTask(task.id);
            if (!result.ok) toast(result.message, "err");
            else toast(`获得 ${result.reward} 金币`, "ok");
          },
        }),
    ]);
  }));
}

function dailyPanel(snapshot) {
  return el("aside", { class: "game-side-card daily-panel" }, [
    el("div", { class: "game-side-head" }, [
      el("h2", { text: "今日学习任务" }),
    ]),
    el("div", { class: "daily-summary" }, [
      el("div", {}, [
        el("strong", { text: String(snapshot.daily.words.length) }),
        el("span", { text: "今日听词" }),
      ]),
      el("div", {}, [
        el("strong", { text: formatSeconds(snapshot.daily.seconds) }),
        el("span", { text: "累计听力" }),
      ]),
      el("div", {}, [
        el("strong", { text: String(snapshot.daily.earned) }),
        el("span", { text: "今日金币" }),
      ]),
    ]),
    taskList(snapshot),
  ]);
}

function petPanel(snapshot) {
  const pet = snapshot.pet;
  return el("aside", { class: "game-side-card" }, [
    el("div", { class: "game-side-head" }, [
      el("h2", { text: pet.name }),
      el("span", { class: "tag", text: `Lv.${pet.level} ${pet.levelTitle}` }),
    ]),
    el("div", { class: "level-row" }, [
      el("span", { class: "tiny muted", text: pet.nextLevelAt ? `下一等级 ${formatSeconds(pet.nextLevelAt)}` : "已达最高等级" }),
      el("span", { class: "tiny muted", text: `陪学 ${formatSeconds(snapshot.totalStudySeconds)}` }),
    ]),
    progressBar(Math.round((pet.levelProgress || 0) * 100), 100, "green"),
    el("div", { class: "pet-state-list" }, [
      ["开心", pet.mood, "state-mood"],
      ["饱腹", pet.satiety, "state-food"],
      ["精力", pet.energy, "state-energy"],
      ["亲密", pet.bond, "state-bond"],
    ].map(([label, value, cls]) => el("div", { class: "pet-state-row" }, [
      el("span", { class: `state-icon ${cls}`, text: label.slice(0, 1) }),
      el("span", { text: label }),
      progressBar(value, 100, "green"),
      el("strong", { text: Math.round(value) }),
    ]))),
    el("div", { class: "pet-room-note" }, [
      el("span", { class: "pet-room-note-dot" }),
      el("span", {
        text: snapshot.studying ? "正在书桌旁陪你学习" : "可以在卧室里自由活动、吃饭和睡觉",
      }),
    ]),
  ]);
}

function quickNav(active = "home") {
  return el("nav", { class: "buddy-quick-nav" }, QUICK_NAV.map(([key, href, label]) =>
    el("a", { href, class: key === active ? "active" : "" }, [
      el("span", { class: "quick-icon", html: QUICK_ICONS[key] }),
      el("span", { text: label }),
    ])));
}

function placeholderPage(tab, snapshot) {
  const pages = {
    farm: {
      title: "农场",
      text: "农场将在下一阶段开放。这里会复用卧室的网格与宠物行为系统，用于种植、浇水和收获。",
      badge: "待开放",
    },
    shop: {
      title: "商店",
      text: "宠物、家具和种子商店将在后续阶段开放。当前金币已经持久保存。",
      badge: "待开放",
    },
    backpack: {
      title: "背包",
      text: "背包将集中展示已购买的宠物用品、种子和农作物。",
      badge: "待开放",
    },
    pets: {
      title: "宠物",
      text: "当前拥有小熊猫，它已经能在卧室中自主散步并响应喂食、玩耍和休息。",
      badge: "1 只宠物",
    },
    furniture: {
      title: "家具",
      text: "卧室已有 8 件可移动家具。返回家园并点击“布置房间”，即可拖拽摆放。",
      badge: "8 件家具",
    },
    scenes: {
      title: "场景",
      text: "温馨卧室已解锁。农场、森林、海边和花园将在后续阶段开放。",
      badge: "1 / 5",
    },
  };
  const page = pages[tab] || pages.shop;
  return el("section", { class: "placeholder-panel" }, [
    el("div", { class: "placeholder-art" }, [
      el("img", { src: new URL("../../assets/red-panda-hero.png?v=20261215-7", import.meta.url).href, alt: "" }),
    ]),
    el("div", { class: "placeholder-copy" }, [
      el("span", { class: "tag", text: page.badge }),
      el("h1", { text: page.title }),
      el("p", { class: "small muted", text: page.text }),
      el("div", { class: "placeholder-coins", text: `当前金币：${snapshot.coins}` }),
      el("a", { class: "btn primary", href: "#/game", text: "返回我的家园" }),
    ]),
  ]);
}

export async function render(root, tab = "home") {
  let previousCoins = null;
  let unsubscribe = null;
  let roomView = null;
  let homeRoot = null;
  let stageNode = null;
  let roomHost = null;
  let speechNode = null;
  let studyNode = null;
  let editToggle = null;
  let editReset = null;
  let editHint = null;
  let editing = false;

  function refreshEditablePanels(snapshot) {
    if (!stageNode) return;
    const daily = stageNode.querySelector(".daily-panel");
    const pet = stageNode.querySelector(".game-side-card:not(.daily-panel)");
    if (daily) daily.replaceWith(dailyPanel(snapshot));
    if (pet) pet.replaceWith(petPanel(snapshot));
  }

  function syncScene(snapshot) {
    if (!roomHost || !roomView) return;
    const action = snapshot.pet.action || "idle";
    roomHost.dataset.action = action;
    if (speechNode) speechNode.textContent = PET_ACTION_TEXT[action] || PET_ACTION_TEXT.idle;
    if (studyNode) studyNode.hidden = !snapshot.studying;
    const reduced = Boolean(snapshot.world?.settings?.reducedMotion);
    roomView.setReducedMotion(reduced);
    roomView.sync(snapshot.world, { petAction: action });
  }

  function setEditing(next) {
    editing = Boolean(next);
    roomView?.setEditing(editing);
    stageNode?.classList.toggle("is-editing", editing);
    if (editToggle) {
      editToggle.textContent = editing ? "完成布置" : "布置房间";
      editToggle.setAttribute("aria-pressed", editing ? "true" : "false");
    }
    if (editReset) editReset.hidden = !editing;
    if (editHint) editHint.hidden = !editing;
    if (speechNode) speechNode.hidden = editing;
  }

  function attachHome(snapshot) {
    homeRoot = root.querySelector(".buddy-home-shell");
    stageNode = homeRoot?.querySelector(".buddy-stage-layout");
    roomHost = homeRoot?.querySelector(".interactive-room");
    speechNode = homeRoot?.querySelector(".pet-speech");
    studyNode = homeRoot?.querySelector(".study-indicator");
    editToggle = homeRoot?.querySelector(".room-edit-toggle");
    editReset = homeRoot?.querySelector(".room-edit-reset");
    editHint = homeRoot?.querySelector(".room-edit-hint");
    if (!stageNode || !roomHost) return;

    roomView?.destroy();
    roomView = new RoomView(roomHost, {
      world: snapshot.world,
      reducedMotion: Boolean(snapshot.world?.settings?.reducedMotion),
      onPetClick: () => game.interact("pet"),
      onPetSettled: (position) => game.setPetPosition(position),
      onMoveFurniture: (id, x, y) => {
        const result = game.moveFurniture(id, x, y);
        if (!result.ok) toast(result.message, "err");
        return result;
      },
      onEditingChange: (next) => {
        editing = next;
        stageNode.classList.toggle("is-editing", editing);
        if (editToggle) {
          editToggle.textContent = editing ? "完成布置" : "布置房间";
          editToggle.setAttribute("aria-pressed", editing ? "true" : "false");
        }
        if (editReset) editReset.hidden = !editing;
        if (editHint) editHint.hidden = !editing;
        if (speechNode) speechNode.hidden = editing;
      },
    });

    editToggle?.addEventListener("click", () => setEditing(!editing));
    editReset?.addEventListener("click", () => {
      if (!window.confirm("把房间家具恢复到默认位置？单词书和学习进度不会受影响。")) return;
      game.resetRoom();
      toast("家具已恢复默认位置", "ok");
    });
    editToggle?.focus({ preventScroll: true });
    editToggle?.blur();
    syncScene(snapshot);
  }

  function drawInitial(snapshot) {
    const coinGain = previousCoins !== null && snapshot.coins > previousCoins;
    previousCoins = snapshot.coins;
    if (tab !== "home") {
      mount(root,
        el("div", { class: "game-page-head" }, [
          el("div", {}, [
            el("div", { class: "eyebrow", text: "ENGLISH BUDDY" }),
            el("h1", { text: "我的小世界" }),
          ]),
          el("div", { class: `coin-wallet ${coinGain ? "coin-gain" : ""}` }, [
            el("span", { class: "coin-dot" }),
            el("span", { text: `${snapshot.coins} 金币` }),
          ]),
        ]),
        placeholderPage(tab, snapshot),
        quickNav(tab),
      );
      return;
    }
    mount(root,
      el("div", { class: "buddy-home-shell" }, [
        el("div", { class: `buddy-stage-layout coin-mirror ${coinGain ? "coin-gain" : ""}` }, [
          scene(snapshot),
          dailyPanel(snapshot),
          petPanel(snapshot),
        ]),
        el("div", { class: "buddy-bottom-dock" }, [
          quickNav("home"),
          el("a", { class: "game-start-btn", href: "#/" }, [
            el("span", { class: "game-start-icon", text: "▶" }),
            el("span", {}, [
              el("strong", { text: "开始学习" }),
              el("small", { text: "让小熊猫陪你一起听单词" }),
            ]),
          ]),
        ]),
      ]),
    );
    attachHome(snapshot);
  }

  function update(snapshot) {
    const coinGain = previousCoins !== null && snapshot.coins > previousCoins;
    previousCoins = snapshot.coins;
    if (tab !== "home") {
      drawInitial(snapshot);
      return;
    }
    stageNode?.classList.toggle("coin-gain", coinGain);
    refreshEditablePanels(snapshot);
    syncScene(snapshot);
  }

  drawInitial(game.snapshot());
  unsubscribe = game.subscribe(update);
  onUnmount(() => {
    if (unsubscribe) unsubscribe();
    if (roomView) roomView.destroy();
    roomView = null;
    editing = false;
  });
}
