import { DEFAULT_OBJECT_IDS, makeDefaultObject } from "./catalog.js?v=20261228-2";
import { activePet, normalizeWorld, updateActivePet } from "./schema.js?v=20261228-2";
import { canPlaceObject, clamp, nearestWalkable } from "./room-grid.js?v=20261228-2";

const INTERACTIONS = {
  pet: { action: "happy", mood: 4, bond: 2 },
  feed: { action: "eat", satiety: 12, mood: 2 },
  play: { action: "play", mood: 8, energy: -6, bond: 3 },
  rest: { action: "sleep", energy: 12, mood: 1 },
  read: { action: "read", mood: 3, energy: -2, bond: 2 },
};

const PET_ACTIONS = new Set(["idle", "walk", "study", "happy", "sleep", "play", "eat", "read"]);
const MAX_OFFLINE_HOURS = 12;

function timeMs(now) {
  if (now instanceof Date) return now.getTime();
  const numeric = Number(now);
  return Number.isFinite(numeric) ? numeric : Date.now();
}

function clampNeeds(needs) {
  return {
    mood: clamp(Number(needs.mood) || 0, 0, 100),
    satiety: clamp(Number(needs.satiety) || 0, 0, 100),
    energy: clamp(Number(needs.energy) || 0, 0, 100),
    bond: clamp(Number(needs.bond) || 0, 0, 100),
  };
}

export function advancePetNeeds(world, now = Date.now()) {
  const nowValue = timeMs(now);
  return updateActivePet(world, (pet) => {
    const elapsed = Math.max(0, Math.min(MAX_OFFLINE_HOURS, (nowValue - Number(pet.lastUpdated || nowValue)) / 3600000));
    if (elapsed <= 0) return { ...pet, lastUpdated: nowValue };
    const sleeping = pet.action === "sleep";
    return {
      ...pet,
      needs: clampNeeds({
        mood: pet.needs.mood - elapsed * 0.8,
        satiety: pet.needs.satiety - elapsed * 1.45,
        energy: sleeping ? pet.needs.energy + elapsed * 3.6 : pet.needs.energy - elapsed * 0.35,
        bond: pet.needs.bond,
      }),
      lastUpdated: nowValue,
    };
  });
}

function moveFurniture(world, action) {
  const objectId = String(action.id || "");
  const x = Number(action.x);
  const y = Number(action.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, message: "家具位置无效", state: world };
  }
  const validity = canPlaceObject(world, objectId, x, y);
  if (!validity.ok) return { ok: false, message: validity.reason, state: world };
  const next = normalizeWorld(world);
  next.room.objects = next.room.objects.map((object) => (
    object.id === objectId ? { ...object, x, y } : object
  ));
  return { ok: true, state: next };
}

export function applyWorldAction(world, action = {}, now = Date.now()) {
  const base = normalizeWorld(world);
  const nowValue = timeMs(now);
  const type = String(action.type || "");

  if (type === "furniture/move") return moveFurniture(base, action);

  if (type === "furniture/reset") {
    const next = normalizeWorld(base);
    next.room.objects = DEFAULT_OBJECT_IDS.map(makeDefaultObject).filter(Boolean);
    return { ok: true, state: next };
  }

  if (type === "pet/interact") {
    const change = INTERACTIONS[action.kind] || INTERACTIONS.pet;
    const next = updateActivePet(base, (pet) => ({
      ...pet,
      action: change.action,
      needs: clampNeeds({
        ...pet.needs,
        mood: pet.needs.mood + (change.mood || 0),
        satiety: pet.needs.satiety + (change.satiety || 0),
        energy: pet.needs.energy + (change.energy || 0),
        bond: pet.needs.bond + (change.bond || 0),
      }),
      lastUpdated: nowValue,
    }));
    return { ok: true, state: next };
  }

  if (type === "pet/adjust") {
    const delta = action.delta && typeof action.delta === "object" ? action.delta : {};
    const next = updateActivePet(base, (pet) => ({
      ...pet,
      needs: clampNeeds({
        mood: pet.needs.mood + (Number(delta.mood) || 0),
        satiety: pet.needs.satiety + (Number(delta.satiety) || 0),
        energy: pet.needs.energy + (Number(delta.energy) || 0),
        bond: pet.needs.bond + (Number(delta.bond) || 0),
      }),
      lastUpdated: nowValue,
    }));
    return { ok: true, state: next };
  }

  if (type === "pet/action") {
    const nextAction = PET_ACTIONS.has(action.action) ? action.action : "idle";
    const next = updateActivePet(base, (pet) => ({
      ...pet,
      action: nextAction,
      lastUpdated: nowValue,
    }));
    return { ok: true, state: next };
  }

  if (type === "pet/position") {
    const next = updateActivePet(base, (pet) => {
      const spot = nearestWalkable(base, Number(action.x), Number(action.y), 0.25);
      return {
        ...pet,
        position: spot,
        lastUpdated: nowValue,
      };
    });
    return { ok: true, state: next };
  }

  if (type === "pet/tick") {
    return { ok: true, state: advancePetNeeds(base, nowValue) };
  }

  return { ok: false, message: "未知操作", state: base };
}

export function worldPetView(world) {
  const pet = activePet(world);
  return {
    id: pet.id,
    name: pet.name,
    action: pet.action,
    mood: pet.needs.mood,
    satiety: pet.needs.satiety,
    energy: pet.needs.energy,
    bond: pet.needs.bond,
    position: pet.position,
  };
}
