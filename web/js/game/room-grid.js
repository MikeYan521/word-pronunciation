import { FURNITURE_CATALOG, ROOM } from "./catalog.js?v=20261228-1";

export const GRID_SNAP = 0.25;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function snapGrid(value, step = GRID_SNAP) {
  return Math.round(Number(value) / step) * step;
}

export function footprintRect(object) {
  const meta = FURNITURE_CATALOG[object?.catalogId];
  if (!meta) return null;
  const halfW = meta.footprint.w / 2;
  const halfH = meta.footprint.h / 2;
  return {
    left: Number(object.x) - halfW,
    right: Number(object.x) + halfW,
    top: Number(object.y) - halfH,
    bottom: Number(object.y) + halfH,
  };
}

export function rectsOverlap(a, b, margin = 0.08) {
  return !(
    a.right + margin <= b.left
    || a.left - margin >= b.right
    || a.bottom + margin <= b.top
    || a.top - margin >= b.bottom
  );
}

export function inRoom(rect, padding = 0.15) {
  return rect.left >= padding
    && rect.right <= ROOM.cols - padding
    && rect.top >= 0.3
    && rect.bottom <= ROOM.rows - 0.16;
}

export function canPlaceObject(world, objectId, x, y) {
  const objects = world?.room?.objects || [];
  const moving = objects.find((object) => object.id === objectId);
  if (!moving) return { ok: false, reason: "家具不存在" };
  const meta = FURNITURE_CATALOG[moving.catalogId];
  if (!meta) return { ok: false, reason: "家具配置不存在" };
  const candidate = { ...moving, x, y };
  const rect = footprintRect(candidate);
  if (!inRoom(rect)) return { ok: false, reason: "这里超出了房间范围" };
  if (meta.solid) {
    for (const other of objects) {
      if (other.id === objectId) continue;
      const otherMeta = FURNITURE_CATALOG[other.catalogId];
      if (!otherMeta?.solid) continue;
      const otherRect = footprintRect(other);
      if (otherRect && rectsOverlap(rect, otherRect, 0.1)) {
        return { ok: false, reason: `会挡住${otherMeta.name}` };
      }
    }
  }
  return { ok: true, rect };
}

export function isWalkable(world, x, y, padding = 0.34) {
  const margin = padding;
  if (x < 2.9 || x > 8.45 || y < 3.05 || y > 6.8) return false;
  for (const object of world?.room?.objects || []) {
    const meta = FURNITURE_CATALOG[object.catalogId];
    if (!meta?.solid) continue;
    const rect = footprintRect(object);
    if (
      x >= rect.left - margin
      && x <= rect.right + margin
      && y >= rect.top - margin
      && y <= rect.bottom + margin
    ) return false;
  }
  return true;
}

export function nearestWalkable(world, x, y, step = 0.25) {
  const startX = snapGrid(clamp(x, 2.9, 8.45), step);
  const startY = snapGrid(clamp(y, 3.05, 6.8), step);
  if (isWalkable(world, startX, startY)) return { x: startX, y: startY };
  for (let radius = step; radius <= 4; radius += step) {
    const candidates = [];
    for (let dx = -radius; dx <= radius; dx += step) {
      for (let dy = -radius; dy <= radius; dy += step) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const nx = startX + dx;
        const ny = startY + dy;
        if (isWalkable(world, nx, ny)) candidates.push({ x: nx, y: ny });
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      return candidates[0];
    }
  }
  return { x: 6, y: 5.5 };
}

export function findPath(world, from, to) {
  const step = 0.5;
  const start = nearestWalkable(world, from.x, from.y, step);
  let goal = nearestWalkable(world, to.x, to.y, step);
  if (Math.hypot(start.x - goal.x, start.y - goal.y) < step * 0.9) return [goal];
  const key = (p) => `${Math.round(p.x / step)},${Math.round(p.y / step)}`;
  const startKey = key(start);
  const goalKey = key(goal);
  const queue = [start];
  const parents = new Map([[startKey, null]]);
  const directions = [
    [step, 0],
    [-step, 0],
    [0, step],
    [0, -step],
    [step, step],
    [step, -step],
    [-step, step],
    [-step, -step],
  ];
  let found = false;
  while (queue.length) {
    const current = queue.shift();
    if (key(current) === goalKey) {
      found = true;
      break;
    }
    if (parents.size > 900) break;
    for (const [dx, dy] of directions) {
      const next = {
        x: Math.round((current.x + dx) / step) * step,
        y: Math.round((current.y + dy) / step) * step,
      };
      const nextKey = key(next);
      if (parents.has(nextKey) || !isWalkable(world, next.x, next.y, 0.3)) continue;
      if (dx && dy && (
        !isWalkable(world, current.x + dx, current.y, 0.3)
        || !isWalkable(world, current.x, current.y + dy, 0.3)
      )) continue;
      parents.set(nextKey, current);
      queue.push(next);
    }
  }
  if (!found) return [nearestWalkable(world, goal.x, goal.y, step)];
  const path = [];
  let cursor = goal;
  while (cursor) {
    path.push(cursor);
    cursor = parents.get(key(cursor));
  }
  path.reverse();
  path.shift();
  return path.length ? path : [goal];
}

export function wallBoundsFor(object) {
  const meta = FURNITURE_CATALOG[object?.catalogId];
  if (!meta) return null;
  return {
    minX: meta.footprint.w / 2 + 0.12,
    maxX: ROOM.cols - meta.footprint.w / 2 - 0.12,
    minY: 0.38 + meta.footprint.h / 2,
    maxY: ROOM.rows - meta.footprint.h / 2 - 0.15,
  };
}
