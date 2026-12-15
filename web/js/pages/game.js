import { el, mount, toast, progressBar } from "../ui.js";
import { game } from "../core/game.js?v=20261215-2";
import { onUnmount } from "../lifecycle.js?v=20261215-2";

const PET_ACTION_TEXT = {
  idle: "小熊猫在房间里等你。",
  study: "加油学习！我陪你一起听单词。",
  happy: "和你在一起真开心！",
  sleep: "小熊猫打起了小呼噜。",
  play: "小熊猫抱着球玩得很开心。",
  eat: "小熊猫正在吃点心。",
  read: "小熊猫抱着英语书认真翻看。",
};

const QUICK_NAV = [
  ["home", "#/game", "⌂", "主页"],
  ["pets", "#/game/pets", "♧", "宠物"],
  ["furniture", "#/game/furniture", "▣", "家具"],
  ["shop", "#/game/shop", "◈", "商店"],
  ["backpack", "#/game/backpack", "▤", "背包"],
  ["scenes", "#/game/scenes", "◎", "场景"],
];

function formatSeconds(value) {
  const total = Math.max(0, Math.round(Number(value) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function scene(snapshot) {
  const pet = snapshot.pet;
  const action = pet.action || "idle";
  return el("section", { class: "game-room-card" }, [
    el("div", { class: "game-room illustrated-room", dataset: { action } }, [
      el("div", { class: "room-window" }, [
        el("span", { class: "window-sun" }),
        el("span", { class: "window-hill hill-one" }),
        el("span", { class: "window-hill hill-two" }),
        el("span", { class: "window-cloud cloud-one" }),
        el("span", { class: "window-cloud cloud-two" }),
      ]),
      el("span", { class: "window-curtain left" }),
      el("span", { class: "window-curtain right" }),
      el("div", { class: "wall-shelf" }, [
        el("span", { class: "shelf-book blue" }),
        el("span", { class: "shelf-book peach" }),
        el("span", { class: "shelf-book green" }),
        el("span", { class: "shelf-book cream" }),
      ]),
      el("div", { class: "wall-frame frame-one" }, [el("span", { text: "❀" })]),
      el("div", { class: "wall-frame frame-two" }, [el("span", { text: "⌂" })]),
      el("div", { class: "room-bed" }, [
        el("span", { class: "bed-headboard" }),
        el("span", { class: "bed-pillow" }),
        el("span", { class: "bed-blanket" }),
        el("span", { class: "bed-toy" }),
      ]),
      el("div", { class: "room-nightstand" }, [
        el("span", { class: "night-lamp" }),
        el("span", { class: "night-handle" }),
      ]),
      el("div", { class: "room-rug" }, [
        el("span", { class: "rug-paw one" }),
        el("span", { class: "rug-paw two" }),
      ]),
      el("div", { class: "room-desk" }, [
        el("span", { class: "desk-lamp" }),
        el("span", { class: "desk-book" }),
        el("span", { class: "desk-paper" }),
      ]),
      el("div", { class: "room-chair" }, [el("span", { class: "chair-paw" })]),
      el("div", { class: "room-beanbag" }),
      el("div", { class: "room-plant" }, [
        el("span", { class: "plant-pot" }),
        el("span", { class: "plant-leaf one" }),
        el("span", { class: "plant-leaf two" }),
        el("span", { class: "plant-leaf three" }),
      ]),
      el("div", { class: "rug-books" }, [
        el("span", { class: "rug-book blue" }),
        el("span", { class: "rug-book orange" }),
      ]),
      el("span", { class: "room-ball" }),
      el("button", {
        class: "game-pet-wrap",
        type: "button",
        title: "摸摸小熊猫",
        "aria-label": "摸摸小熊猫",
        onclick: () => game.interact("pet"),
      }, [
        el("img", {
          class: "game-pet",
          src: new URL("../../assets/red-panda.svg", import.meta.url).href,
          alt: "小熊猫",
        }),
        action === "study" || action === "read"
          ? el("span", { class: "pet-book", text: "ABC" })
          : null,
        action === "sleep" ? el("span", { class: "pet-zzz", text: "Z z z" }) : null,
        action === "happy" || action === "play"
          ? el("span", { class: "pet-spark", text: "✦" })
          : null,
      ]),
      el("div", { class: "pet-speech", text: PET_ACTION_TEXT[action] || PET_ACTION_TEXT.idle }),
      snapshot.studying ? el("div", { class: "study-indicator", text: "● 正在陪学" }) : null,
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
        el("div", { class: "task-name", text: task.label }),
        el("div", { class: "task-progress", text: `${progress} · +${task.reward} 金币` }),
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
  ]);
}

function quickNav(active = "home") {
  return el("nav", { class: "buddy-quick-nav" }, QUICK_NAV.map(([key, href, icon, label]) =>
    el("a", { href, class: key === active ? "active" : "" }, [
      el("span", { class: "quick-icon", text: icon }),
      el("span", { text: label }),
    ])));
}

function placeholderPage(tab, snapshot) {
  const pages = {
    farm: {
      title: "农场",
      text: "农场将在下一阶段开放。这里会用于开垦土地、种植、浇水和收获。",
      badge: "待开放",
    },
    shop: {
      title: "商店",
      text: "宠物、家具和种子商店将在第二阶段开放。当前金币已经持久保存。",
      badge: "待开放",
    },
    backpack: {
      title: "背包",
      text: "背包将集中展示已购买的宠物用品、种子和农作物。",
      badge: "待开放",
    },
    pets: {
      title: "宠物",
      text: "当前拥有小熊猫。未来可以在宠物商店解锁小猫、小狗和兔子。",
      badge: "1 只宠物",
    },
    furniture: {
      title: "家具",
      text: "当前已拥有床、书桌、椅子、窗户和地毯。自由摆放将在第二阶段开放。",
      badge: "5 件家具",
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
      el("img", { src: new URL("../../assets/red-panda.svg", import.meta.url).href, alt: "" }),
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

  function draw(snapshot = game.snapshot(), preserveScroll = false) {
    const scrollY = window.scrollY;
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
    } else {
      mount(root,
        el("div", { class: "game-page-head" }, [
          el("div", {}, [
            el("div", { class: "eyebrow", text: "ENGLISH BUDDY · LEARN · GROW · PLAY" }),
            el("h1", { text: "我的家园" }),
            el("div", { class: "small muted", text: "认真听单词，和小熊猫一起把房间变得更温馨。" }),
          ]),
          el("div", { class: `coin-wallet ${coinGain ? "coin-gain" : ""}` }, [
            el("span", { class: "coin-dot" }),
            el("span", { text: `${snapshot.coins} 金币` }),
            el("a", { class: "coin-plus", href: "#/game/shop", text: "+" }),
          ]),
        ]),
        el("div", { class: "game-layout" }, [
          dailyPanel(snapshot),
          scene(snapshot),
          petPanel(snapshot),
        ]),
        quickNav("home"),
        el("div", { class: "game-start-wrap" }, [
          el("a", { class: "btn primary game-start-btn", href: "#/", text: "开始学习，让小熊猫陪你一起听单词" }),
        ]),
      );
    }
    if (preserveScroll) {
      requestAnimationFrame(() => window.scrollTo({ top: scrollY, behavior: "auto" }));
    }
  }

  draw();
  unsubscribe = game.subscribe((snapshot) => draw(snapshot, true));
  onUnmount(() => {
    if (unsubscribe) unsubscribe();
  });
}
