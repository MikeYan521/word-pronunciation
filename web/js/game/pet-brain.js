import { PET_ANCHORS, ROOM } from "./catalog.js?v=20261228-1";
import { findPath, isWalkable, nearestWalkable } from "./room-grid.js?v=20261228-1";

const MOVING_ACTIONS = new Set(["study", "read", "sleep", "eat", "play"]);
const FIXED_ACTIONS = new Set(["study", "read", "sleep", "eat", "play", "happy"]);
const SPEED = 2.45;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export class PetBrain {
  constructor({
    world,
    position = { x: 6, y: 5.5 },
    random = Math.random,
    onAction = () => {},
    onSettled = () => {},
    speed = SPEED,
  } = {}) {
    this.world = world;
    this.random = random;
    this.onAction = onAction;
    this.onSettled = onSettled;
    this.speed = speed;
    this.position = nearestWalkable(world, position.x, position.y);
    this.desiredAction = "idle";
    this.visualAction = "idle";
    this.path = [];
    this.target = null;
    this.waitMs = 900 + this.random() * 1400;
    this.arrived = true;
    this.enabled = true;
  }

  setWorld(world) {
    this.world = world;
    if (!isWalkable(world, this.position.x, this.position.y, 0.26)) {
      this.position = nearestWalkable(world, this.position.x, this.position.y);
      this.path = [];
      this.target = null;
      this.arrived = true;
      this.onSettled({ ...this.position });
    }
    if (FIXED_ACTIONS.has(this.desiredAction)) this.routeToAction(this.desiredAction);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) this.waitMs = 600 + this.random() * 800;
  }

  setAction(action) {
    const next = String(action || "idle");
    if (next === this.desiredAction && this.desiredAction !== "walk") return;
    this.desiredAction = next;
    this.path = [];
    this.target = null;
    this.arrived = true;
    if (FIXED_ACTIONS.has(next)) {
      this.routeToAction(next);
      return;
    }
    if (next === "idle") this.waitMs = 850 + this.random() * 1400;
    this.emitVisual(next === "happy" ? "happy" : "idle");
  }

  anchorFor(action) {
    const anchor = PET_ANCHORS[action];
    if (!anchor) return null;
    const object = (this.world?.room?.objects || []).find((item) => item.id === anchor.objectId)
      || (this.world?.room?.objects || []).find((item) => item.catalogId === anchor.objectId);
    if (!object) return null;
    return {
      x: object.x + anchor.offsetX,
      y: object.y + anchor.offsetY,
    };
  }

  routeToAction(action) {
    const target = this.anchorFor(action);
    if (!target) {
      this.arrived = true;
      this.emitVisual(action);
      return;
    }
    this.routeTo(target, MOVING_ACTIONS.has(action) ? "walk" : action);
  }

  routeTo(target, movingVisual = "walk") {
    const destination = nearestWalkable(this.world, target.x, target.y, 0.25);
    const distance = Math.hypot(destination.x - this.position.x, destination.y - this.position.y);
    if (distance < 0.18) {
      this.position = destination;
      this.arrived = true;
      this.path = [];
      this.target = null;
      this.emitVisual(this.desiredAction);
      this.onSettled({ ...this.position });
      return;
    }
    this.target = destination;
    this.path = findPath(this.world, this.position, destination);
    this.arrived = false;
    this.emitVisual(movingVisual);
  }

  chooseRoamTarget() {
    const candidates = [];
    for (let index = 0; index < 16; index += 1) {
      const x = 3.0 + this.random() * 4.65;
      const y = 3.15 + this.random() * 3.5;
      if (!isWalkable(this.world, x, y, 0.32)) continue;
      const distance = Math.hypot(x - this.position.x, y - this.position.y);
      if (distance > 1.1 && distance < 6.2) candidates.push({ x, y });
    }
    if (!candidates.length) return null;
    return candidates[Math.floor(this.random() * candidates.length)];
  }

  update(dtMs) {
    const dt = Math.max(0, Math.min(80, Number(dtMs) || 0)) / 1000;
    if (!dt) return this.snapshot();
    if (this.path.length) {
      let remaining = this.speed * dt;
      while (remaining > 0 && this.path.length) {
        const waypoint = this.path[0];
        const dx = waypoint.x - this.position.x;
        const dy = waypoint.y - this.position.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= remaining || distance < 0.015) {
          this.position = { x: waypoint.x, y: waypoint.y };
          this.path.shift();
          remaining -= distance;
        } else {
          this.position = {
            x: this.position.x + (dx / distance) * remaining,
            y: this.position.y + (dy / distance) * remaining,
          };
          remaining = 0;
        }
      }
      if (!this.path.length) {
        this.arrived = true;
        this.target = null;
        this.waitMs = 1700 + this.random() * 3200;
        this.emitVisual(FIXED_ACTIONS.has(this.desiredAction) ? this.desiredAction : "idle");
        this.onSettled({ ...this.position });
      }
    } else if (!FIXED_ACTIONS.has(this.desiredAction) && this.enabled) {
      this.waitMs -= dt * 1000;
      if (this.waitMs <= 0) {
        const target = this.chooseRoamTarget();
        if (target) {
          this.routeTo(target, "walk");
        } else {
          this.waitMs = 1400 + this.random() * 1600;
        }
      }
    }
    return this.snapshot();
  }

  emitVisual(action) {
    const next = String(action || "idle");
    if (next === this.visualAction) return;
    this.visualAction = next;
    this.onAction(next);
  }

  snapshot() {
    return {
      x: this.position.x,
      y: this.position.y,
      visualAction: this.visualAction,
      desiredAction: this.desiredAction,
      target: this.target ? { ...this.target } : null,
      path: this.path.map((point) => ({ ...point })),
      arrived: this.arrived,
      enabled: this.enabled,
      clamped: clamp(this.position.x, 0, ROOM.cols),
    };
  }
}
