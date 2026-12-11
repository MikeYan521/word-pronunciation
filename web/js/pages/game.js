import { el, mount, toast, progressBar } from "../ui.js";
import { game } from "../core/game.js?v=20261211-2";
import { onUnmount } from "../lifecycle.js?v=20261211-2";

const PET_ACTION_TEXT = {
  idle: "小熊猫在房间里等你。",
  study: "小熊猫坐在书桌旁陪你听单词。",
  happy: "小熊猫开心地晃了晃尾巴。",
  sleep: "小熊猫蜷在软垫上打盹。",
  play: "小熊猫抱着小球玩得很开心。",
  eat: "小熊猫正在吃点心。",
  read: "小熊猫抱着一本书认真翻看。",
};

function formatSeconds(value) {
  const total = Math.max(0, Math.round(Number(value) || 0));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function scene(snapshot) {
  const pet = snapshot.pet;
  return el("section", { class: "game-room-card" }, [
    el("div", { class: "game-room", dataset: { action: pet.action || "idle" } }, [
      el("div", { class: "room-window" }, [
        el("span", { class: "window-sky" }),
        el("span", { class: "window-cloud cloud-one" }),
        el("span", { class: "window-cloud cloud-two" }),
      ]),
      el("div", { class: "room-bed" }, [
        el("span", { class: "bed-pillow" }),
        el("span", { class: "bed-blanket" }),
      ]),
      el("div", { class: "room-rug" }),
      el("div", { class: "room-desk" }, [
        el("span", { class: "desk-lamp" }),
        el("span", { class: "desk-book" }),
      ]),
      el("div", { class: "room-chair" }),
      el("div", { class: "room-plant" }, [
        el("span", { class: "plant-pot" }),
        el("span", { class: "plant-leaf one" }),
        el("span", { class: "plant-leaf two" }),
      ]),
      el("div", { class: "game-pet-wrap" }, [
        el("img", {
          class: "game-pet",
          src: new URL("../../assets/red-panda.svg", import.meta.url).href,
          alt: "小熊猫",
        }),
      ]),
      el("div", { class: "pet-speech", text: PET_ACTION_TEXT[pet.action] || PET_ACTION_TEXT.idle }),
      snapshot.studying ? el("div", { class: "study-indicator", text: "正在陪学" }) : null,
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
        el("div", { class: "task-progress", text: `${progress} · ${task.reward} 金币` }),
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

function petPanel(snapshot) {
  const pet = snapshot.pet;
  return el("section", { class: "game-side-card" }, [
    el("div", { class: "game-side-head" }, [
      el("h2", { text: pet.name }),
      el("span", { class: "tag", text: `Lv.${pet.level} ${pet.levelTitle}` }),
    ]),
    el("div", { class: "pet-state-list" }, [
      ["心情", pet.mood],
      ["饱腹", pet.satiety],
      ["精力", pet.energy],
      ["亲密", pet.bond],
    ].map(([label, value]) => el("div", { class: "pet-state-row" }, [
      el("span", { text: label }),
      progressBar(value, 100, "green"),
      el("strong", { text: Math.round(value) }),
    ]))),
    el("div", { class: "level-row" }, [
      el("span", { class: "tiny muted", text: pet.nextLevelAt ? `下一等级 ${formatSeconds(pet.nextLevelAt)}` : "已达最高等级" }),
      el("span", { class: "tiny muted", text: `累计陪学 ${formatSeconds(snapshot.totalStudySeconds)}` }),
    ]),
    progressBar(Math.round((pet.levelProgress || 0) * 100), 100, "green"),
  ]);
}

function dailyPanel(snapshot) {
  return el("section", { class: "game-side-card daily-panel" }, [
    el("div", { class: "game-side-head" }, [
      el("h2", { text: "今日听力任务" }),
      el("span", { class: "tag", text: snapshot.daily.date }),
    ]),
    el("p", { class: "small muted", text: "只有完整播放结束的单词音频才会计入任务。" }),
    taskList(snapshot),
  ]);
}

export async function render(root) {
  let previousCoins = null;
  let unsubscribe = null;

  function draw(snapshot = game.snapshot(), preserveScroll = false) {
    const scrollY = window.scrollY;
    const coinGain = previousCoins !== null && snapshot.coins > previousCoins;
    previousCoins = snapshot.coins;
    mount(root,
      el("div", { class: "game-page-head" }, [
        el("div", {}, [
          el("div", { class: "eyebrow", text: "MY LITTLE WORLD" }),
          el("h1", { text: "小熊猫的房间" }),
          el("div", { class: "small muted", text: "认真听单词，和小熊猫一起慢慢建设你们的小世界。" }),
        ]),
        el("div", { class: `coin-wallet ${coinGain ? "coin-gain" : ""}` }, [
          el("span", { class: "coin-dot", "aria-hidden": "true" }),
          el("span", { text: `${snapshot.coins} 金币` }),
        ]),
      ]),
      el("div", { class: "game-layout" }, [
        scene(snapshot),
        el("div", { class: "game-side-column" }, [
          petPanel(snapshot),
          dailyPanel(snapshot),
        ]),
      ]),
    );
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
