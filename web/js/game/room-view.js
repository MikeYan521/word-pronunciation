import { FURNITURE_CATALOG, ROOM } from "./catalog.js?v=20261228-2";
import { PetBrain } from "./pet-brain.js?v=20261228-2";
import {
  canPlaceObject,
  clamp,
  snapGrid,
} from "./room-grid.js?v=20261228-2";
import { PetSpritePlayer } from "./sprite-player.js?v=20261228-2";

const ASSET_BASE = new URL("../../assets/", import.meta.url);
const VERSION = "20261215-7";

function assetUrl(name) {
  const url = new URL(name, ASSET_BASE);
  url.searchParams.set("v", VERSION);
  return url.href;
}

export class RoomView {
  constructor(host, {
    world,
    reducedMotion = false,
    onMoveFurniture = () => ({ ok: true }),
    onPetClick = () => {},
    onPetSettled = () => {},
    onEditingChange = () => {},
  }) {
    this.host = host;
    this.world = world;
    this.reducedMotion = Boolean(reducedMotion);
    this.onMoveFurniture = onMoveFurniture;
    this.onPetClick = onPetClick;
    this.onPetSettled = onPetSettled;
    this.onEditingChange = onEditingChange;
    this.editable = false;
    this.selectedId = null;
    this.drag = null;
    this.destroyed = false;
    this.objectNodes = new Map();
    this.objectSignature = "";
    this.raf = 0;
    this.lastFrame = 0;

    this.background = document.createElement("img");
    this.background.className = "room-shell-bg";
    this.background.src = assetUrl("bedroom-shell.svg");
    this.background.alt = "";
    this.background.draggable = false;

    this.gridOverlay = document.createElement("div");
    this.gridOverlay.className = "room-grid-overlay";
    this.gridOverlay.setAttribute("aria-hidden", "true");

    this.actors = document.createElement("div");
    this.actors.className = "room-actors";
    this.furnitureLayer = document.createElement("div");
    this.furnitureLayer.className = "room-furniture-layer";
    this.actors.append(this.furnitureLayer);
    host.append(this.background, this.gridOverlay, this.actors);

    this.tooltip = document.createElement("div");
    this.tooltip.className = "room-drag-status";
    this.tooltip.hidden = true;
    host.append(this.tooltip);

    const pet = world.pets?.[0] || {};
    this.petElement = document.createElement("button");
    this.petElement.type = "button";
    this.petElement.className = "room-pet";
    this.petElement.title = "摸摸小熊猫";
    this.petElement.setAttribute("aria-label", "摸摸小熊猫");
    this.petCanvas = document.createElement("canvas");
    this.petCanvas.className = "room-pet-canvas";
    this.petCanvas.setAttribute("aria-hidden", "true");
    this.petElement.append(this.petCanvas);
    this.petElement.addEventListener("click", () => this.onPetClick());
    this.actors.append(this.petElement);

    this.sprite = new PetSpritePlayer(this.petCanvas, {
      src: assetUrl("red-panda-sprite.webp"),
      action: "idle",
      reducedMotion: this.reducedMotion,
      pixelRatio: globalThis.devicePixelRatio || 1,
    });
    this.brain = new PetBrain({
      world,
      position: pet.position,
      onAction: (action) => this.setVisualAction(action),
      onSettled: (position) => this.onPetSettled(position),
    });
    this.brain.setEnabled(!this.reducedMotion && world.settings?.roaming !== false);
    this.sync(world);
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame((time) => this.frame(time));
  }

  frame(time) {
    if (this.destroyed) return;
    const dt = Math.max(0, Math.min(80, time - this.lastFrame));
    this.lastFrame = time;
    this.brain.update(dt);
    this.sprite.update(dt);
    this.positionPet();
    this.raf = requestAnimationFrame((next) => this.frame(next));
  }

  objectSignatureFor(world) {
    return (world?.room?.objects || [])
      .map((object) => `${object.id}:${object.catalogId}`)
      .sort()
      .join("|");
  }

  sync(world, { petAction } = {}) {
    if (this.destroyed || !world) return;
    this.world = world;
    const objects = world.room?.objects || [];
    const signature = this.objectSignatureFor(world);
    const roomChanged = signature !== this.objectSignature || this.brain.world !== world;
    const activePet = world.pets?.[0];

    for (const object of objects) {
      let button = this.objectNodes.get(object.id);
      if (!button) {
        button = this.createObjectNode(object);
        this.objectNodes.set(object.id, button);
        this.furnitureLayer.append(button);
      }
      this.positionObject(button, object);
    }
    for (const [id, node] of [...this.objectNodes]) {
      if (objects.some((object) => object.id === id)) continue;
      node.remove();
      this.objectNodes.delete(id);
    }

    if (roomChanged) {
      this.objectSignature = signature;
      this.brain.setWorld(world);
    }

    const nextAction = String(petAction || activePet?.action || "idle");
    if (nextAction !== this.brain.desiredAction) this.brain.setAction(nextAction);
    this.brain.setEnabled(!this.editable && !this.reducedMotion && world.settings?.roaming !== false);
    this.sprite.setReducedMotion(this.reducedMotion);
    this.positionPet();
  }

  createObjectNode(object) {
    const meta = FURNITURE_CATALOG[object.catalogId];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "room-furniture";
    button.dataset.objectId = object.id;
    button.dataset.catalogId = object.catalogId;
    button.setAttribute("aria-label", `${meta.name}，进入布置模式后可拖动`);
    button.addEventListener("pointerdown", (event) => this.handlePointerDown(event, object.id));
    button.addEventListener("pointermove", (event) => this.handlePointerMove(event));
    button.addEventListener("pointerup", (event) => this.handlePointerUp(event, true));
    button.addEventListener("pointercancel", (event) => this.handlePointerUp(event, false));
    button.addEventListener("keydown", (event) => this.handleObjectKeydown(event, object.id));
    const img = document.createElement("img");
    img.src = assetUrl(meta.asset);
    img.alt = "";
    img.draggable = false;
    button.append(img);
    return button;
  }

  positionObject(button, object, override = null) {
    const meta = FURNITURE_CATALOG[object.catalogId];
    const x = override?.x ?? object.x;
    const y = override?.y ?? object.y;
    const leftPercent = (x / ROOM.cols) * 100;
    const visualBottom = y + meta.footprint.h / 2;
    const bottomPercent = ((ROOM.rows - visualBottom) / ROOM.rows) * 100;
    const widthPercent = (meta.widthUnits / ROOM.cols) * 100;
    button.style.left = `${leftPercent}%`;
    button.style.bottom = `${bottomPercent}%`;
    button.style.width = `${widthPercent}%`;
    button.style.zIndex = String(Math.round(visualBottom * 100) + meta.layerOffset);
  }

  positionPet() {
    const position = this.brain.position;
    const bottomPercent = ((ROOM.rows - position.y) / ROOM.rows) * 100;
    this.petElement.style.left = `${(position.x / ROOM.cols) * 100}%`;
    this.petElement.style.bottom = `${bottomPercent}%`;
    this.petElement.style.width = `${(ROOM.petSize / ROOM.cols) * 100}%`;
    this.petElement.style.zIndex = String(Math.round(position.y * 100) + 22);
  }

  setVisualAction(action) {
    const next = String(action || "idle");
    this.host.dataset.visualAction = next;
    this.sprite.setAction(next);
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    this.sprite.setReducedMotion(this.reducedMotion);
    this.brain.setEnabled(!this.editable && !this.reducedMotion && this.world.settings?.roaming !== false);
  }

  setEditing(editing) {
    const next = Boolean(editing);
    if (next === this.editable) return;
    this.editable = next;
    this.host.classList.toggle("is-editing", this.editable);
    this.brain.setEnabled(!this.editable && !this.reducedMotion && this.world.settings?.roaming !== false);
    if (!this.editable) {
      this.selectedId = null;
      this.cancelDrag();
      this.refreshSelection();
    }
    this.onEditingChange(this.editable);
  }

  refreshSelection() {
    for (const [id, node] of this.objectNodes) {
      const selected = id === this.selectedId;
      node.classList.toggle("is-selected", selected);
      node.setAttribute("aria-pressed", selected ? "true" : "false");
      const movable = this.editable;
      node.tabIndex = movable ? 0 : -1;
      const meta = FURNITURE_CATALOG[node.dataset.catalogId];
      node.setAttribute("aria-label", movable ? `${meta.name}，可拖动或使用方向键移动` : `${meta.name}`);
    }
  }

  handlePointerDown(event, objectId) {
    if (!this.editable || event.button > 0) return;
    const node = this.objectNodes.get(objectId);
    const object = this.world.room.objects.find((item) => item.id === objectId);
    if (!node || !object) return;
    event.preventDefault();
    this.cancelDrag();
    this.selectedId = objectId;
    this.refreshSelection();
    node.setPointerCapture?.(event.pointerId);
    const hostRect = this.host.getBoundingClientRect();
    this.drag = {
      pointerId: event.pointerId,
      node,
      objectId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: object.x,
      startY: object.y,
      lastValid: { x: object.x, y: object.y },
      hostWidth: Math.max(1, hostRect.width),
      hostHeight: Math.max(1, hostRect.height),
      moved: false,
      invalidReason: "",
    };
    node.classList.add("is-dragging");
    this.showTooltip(`${FURNITURE_CATALOG[object.catalogId].name}：拖动到空位`);
  }

  handlePointerMove(event) {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const candidate = {
      x: snapGrid(drag.startX + (dx / drag.hostWidth) * ROOM.cols),
      y: snapGrid(drag.startY - (dy / drag.hostHeight) * ROOM.rows),
    };
    const validity = canPlaceObject(this.world, drag.objectId, candidate.x, candidate.y);
    if (validity.ok) {
      drag.lastValid = candidate;
      drag.invalidReason = "";
      drag.node.classList.remove("is-invalid");
      drag.node.classList.add("is-valid");
      this.positionObject(drag.node, this.world.room.objects.find((item) => item.id === drag.objectId), candidate);
      this.showTooltip("松手即可放到这里");
    } else {
      drag.invalidReason = validity.reason;
      drag.node.classList.add("is-invalid");
      drag.node.classList.remove("is-valid");
      this.showTooltip(validity.reason);
    }
  }

  handlePointerUp(event, commit = true) {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const object = this.world.room.objects.find((item) => item.id === drag.objectId);
    if (!object) return this.cancelDrag();
    drag.node.classList.remove("is-dragging", "is-valid", "is-invalid");
    drag.node.releasePointerCapture?.(event.pointerId);
    const target = commit ? drag.lastValid : { x: drag.startX, y: drag.startY };
    const changed = drag.moved && (target.x !== drag.startX || target.y !== drag.startY);
    this.drag = null;
    this.positionObject(drag.node, object, changed ? target : null);
    if (changed) {
      const result = this.onMoveFurniture(drag.objectId, target.x, target.y);
      if (result && result.ok === false) {
        this.positionObject(drag.node, object, null);
        this.showTooltip(result.message || "这个位置放不下", 1800);
        return;
      }
      object.x = target.x;
      object.y = target.y;
      this.brain.setWorld(this.world);
      this.showTooltip("位置已保存", 1200);
    } else {
      this.showTooltip(commit ? "位置未改变" : "已取消移动", 1000);
    }
  }

  cancelDrag() {
    if (!this.drag) return;
    const drag = this.drag;
    drag.node.classList.remove("is-dragging", "is-valid", "is-invalid");
    drag.node.releasePointerCapture?.(drag.pointerId);
    const object = this.world.room.objects.find((item) => item.id === drag.objectId);
    if (object) this.positionObject(drag.node, object, null);
    this.drag = null;
    this.showTooltip("已取消移动", 900);
  }

  handleObjectKeydown(event, objectId) {
    if (!this.editable) return;
    if (event.key === "Escape") {
      if (this.drag) {
        event.preventDefault();
        this.cancelDrag();
      }
      return;
    }
    const moves = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    this.selectedId = objectId;
    this.refreshSelection();
    const object = this.world.room.objects.find((item) => item.id === objectId);
    if (!object) return;
    const x = snapGrid(clamp(object.x + move[0] * 0.25, 0, ROOM.cols));
    const y = snapGrid(clamp(object.y + move[1] * 0.25, 0, ROOM.rows));
    const validity = canPlaceObject(this.world, objectId, x, y);
    if (!validity.ok) {
      this.showTooltip(validity.reason, 1300);
      return;
    }
    const result = this.onMoveFurniture(objectId, x, y);
    if (!result || result.ok !== false) {
      object.x = x;
      object.y = y;
      this.positionObject(this.objectNodes.get(objectId), object);
      this.brain.setWorld(this.world);
      this.showTooltip("位置已保存", 1000);
    } else {
      this.showTooltip(result.message || "这个位置放不下", 1300);
    }
  }

  showTooltip(text, duration = 0) {
    clearTimeout(this.tooltipTimer);
    this.tooltip.textContent = text;
    this.tooltip.hidden = false;
    if (duration) {
      this.tooltipTimer = setTimeout(() => {
        this.tooltip.hidden = true;
      }, duration);
    }
  }

  hideTooltip() {
    clearTimeout(this.tooltipTimer);
    this.tooltip.hidden = true;
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.tooltipTimer);
    this.drag?.node?.releasePointerCapture?.(this.drag.pointerId);
    this.drag = null;
    this.sprite.destroy();
    this.objectNodes.clear();
  }
}
