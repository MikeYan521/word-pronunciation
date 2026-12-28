import {
  DEFAULT_OBJECT_IDS,
  FURNITURE_CATALOG,
  ROOM,
  makeDefaultObject,
} from "./catalog.js?v=20261228-2";

export const GAME_SCHEMA_VERSION = 2;
export const WORLD_VERSION = 1;

function clamp(value, min = 0, max = 100) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(min, Math.min(max, numeric)) : min;
}

function finite(value, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function strictDefaultWorld() {
  return {
    version: WORLD_VERSION,
    sceneId: ROOM.id,
    activePetId: "red-panda",
    pets: [
      {
        id: "red-panda",
        species: "red-panda",
        name: "小熊猫",
        level: 1,
        needs: {
          mood: 78,
          satiety: 72,
          energy: 84,
          bond: 12,
        },
        action: "idle",
        position: { x: 6.15, y: 5.55 },
        lastUpdated: Date.now(),
      },
    ],
    room: {
      id: ROOM.id,
      objects: DEFAULT_OBJECT_IDS.map(makeDefaultObject).filter(Boolean),
    },
    inventory: {
      furniture: Object.fromEntries(Object.keys(FURNITURE_CATALOG).map((id) => [id, 1])),
    },
    settings: {
      roaming: true,
      reducedMotion: false,
      sound: true,
    },
  };
}

function normalizeObject(raw) {
  if (!raw || typeof raw !== "object") return null;
  const catalogId = String(raw.catalogId || raw.id || "");
  if (!FURNITURE_CATALOG[catalogId]) return null;
  return {
    id: String(raw.id || catalogId),
    catalogId,
    x: clamp(finite(raw.x, FURNITURE_CATALOG[catalogId].default.x), 0.4, ROOM.cols - 0.4),
    y: clamp(finite(raw.y, FURNITURE_CATALOG[catalogId].default.y), 0.35, ROOM.rows - 0.25),
    rotation: finite(raw.rotation, 0),
    flip: Boolean(raw.flip),
  };
}

export function normalizeWorld(raw, fallback = {}) {
  const base = strictDefaultWorld();
  const source = raw && typeof raw === "object" ? raw : {};
  const sourcePets = Array.isArray(source.pets) ? source.pets : [];
  const sourcePet = sourcePets.find((pet) => pet && pet.id === "red-panda")
    || sourcePets[0]
    || {};
  const needs = sourcePet.needs && typeof sourcePet.needs === "object" ? sourcePet.needs : {};
  const position = sourcePet.position && typeof sourcePet.position === "object" ? sourcePet.position : {};
  const fallbackPet = fallback.pet && typeof fallback.pet === "object" ? fallback.pet : {};

  const pet = {
    ...base.pets[0],
    id: "red-panda",
    species: "red-panda",
    name: String(sourcePet.name || fallbackPet.name || base.pets[0].name).slice(0, 18),
    level: Math.max(1, Math.round(finite(sourcePet.level, finite(fallbackPet.level, 1)))),
    needs: {
      mood: clamp(finite(needs.mood, finite(fallbackPet.mood, base.pets[0].needs.mood))),
      satiety: clamp(finite(needs.satiety, finite(fallbackPet.satiety, base.pets[0].needs.satiety))),
      energy: clamp(finite(needs.energy, finite(fallbackPet.energy, base.pets[0].needs.energy))),
      bond: clamp(finite(needs.bond, finite(fallbackPet.bond, base.pets[0].needs.bond))),
    },
    action: String(sourcePet.action || fallbackPet.action || "idle"),
    position: {
      x: clamp(finite(position.x, base.pets[0].position.x), 2.9, 8.45),
      y: clamp(finite(position.y, base.pets[0].position.y), 3.05, 6.8),
    },
    lastUpdated: finite(sourcePet.lastUpdated, Date.now()),
  };
  if (!["idle", "walk", "study", "happy", "sleep", "play", "eat", "read"].includes(pet.action)) {
    pet.action = "idle";
  }

  const rawObjects = Array.isArray(source.room?.objects)
    ? source.room.objects
    : Array.isArray(source.objects)
      ? source.objects
      : null;
  const objects = rawObjects
    ? rawObjects.map(normalizeObject).filter(Boolean)
    : base.room.objects;
  const seen = new Set();
  const uniqueObjects = objects.filter((object) => {
    if (seen.has(object.id)) return false;
    seen.add(object.id);
    return true;
  });
  for (const object of base.room.objects) {
    if (!uniqueObjects.some((candidate) => candidate.catalogId === object.catalogId)) {
      uniqueObjects.push(object);
    }
  }

  const inventory = source.inventory && typeof source.inventory === "object"
    ? { ...base.inventory, ...source.inventory }
    : base.inventory;

  return {
    version: WORLD_VERSION,
    sceneId: ROOM.id,
    activePetId: "red-panda",
    pets: [pet],
    room: { id: ROOM.id, objects: uniqueObjects },
    inventory: {
      furniture: { ...base.inventory.furniture, ...(inventory.furniture || {}) },
    },
    settings: { ...base.settings, ...(source.settings || {}) },
  };
}

export function activePet(world) {
  const safe = normalizeWorld(world);
  return safe.pets.find((pet) => pet.id === safe.activePetId) || safe.pets[0];
}

export function updateActivePet(world, updater) {
  const safe = normalizeWorld(world);
  const next = updater({
    ...safe.pets[0],
    needs: { ...safe.pets[0].needs },
    position: { ...safe.pets[0].position },
  });
  safe.pets = [
    {
      ...safe.pets[0],
      ...(next || {}),
      needs: { ...safe.pets[0].needs, ...(next?.needs || {}) },
      position: { ...safe.pets[0].position, ...(next?.position || {}) },
    },
  ];
  return safe;
}
