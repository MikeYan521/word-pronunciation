export const PET_FRAME = Object.freeze({ width: 520, height: 450, count: 14 });

export const PET_FRAME_RANGES = Object.freeze({
  idle: { frames: [0, 1], fps: 2.1 },
  walk: { frames: [2, 3], fps: 7.2 },
  study: { frames: [4, 5], fps: 1.7 },
  read: { frames: [4, 5], fps: 1.7 },
  eat: { frames: [6, 7], fps: 3.2 },
  sleep: { frames: [8, 9], fps: 0.72 },
  happy: { frames: [10, 11], fps: 4.8 },
  play: { frames: [12, 13], fps: 4.5 },
});

export function frameState(action, elapsedSeconds, reducedMotion = false) {
  const range = PET_FRAME_RANGES[action] || PET_FRAME_RANGES.idle;
  if (reducedMotion) return { frame: range.frames[0], range };
  const index = Math.floor(elapsedSeconds * range.fps) % range.frames.length;
  return { frame: range.frames[index], range };
}

export class PetSpritePlayer {
  constructor(canvas, {
    src,
    action = "idle",
    reducedMotion = false,
    pixelRatio = 1,
  }) {
    this.canvas = canvas;
    this.context = canvas?.getContext?.("2d") || null;
    this.src = src;
    this.action = action;
    this.reducedMotion = reducedMotion;
    this.elapsed = 0;
    this.frame = 0;
    this.loaded = false;
    this.destroyed = false;
    this.pixelRatio = Math.max(1, Math.min(2, Number(pixelRatio) || 1));
    if (canvas) {
      canvas.width = PET_FRAME.width;
      canvas.height = PET_FRAME.height;
      canvas.style.aspectRatio = `${PET_FRAME.width} / ${PET_FRAME.height}`;
    }
    this.image = new Image();
    this.image.decoding = "async";
    this.image.addEventListener("load", () => {
      if (this.destroyed) return;
      this.loaded = true;
      this.draw();
    }, { once: true });
    this.image.src = src;
  }

  setAction(action) {
    const next = PET_FRAME_RANGES[action] ? action : "idle";
    if (next === this.action) return;
    this.action = next;
    this.elapsed = 0;
    this.frame = PET_FRAME_RANGES[next].frames[0];
    this.draw();
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    this.draw();
  }

  update(dtMs) {
    if (this.destroyed || this.reducedMotion) {
      if (this.reducedMotion) {
        const next = frameState(this.action, 0, true).frame;
        if (next !== this.frame) {
          this.frame = next;
          this.draw();
        }
      }
      return;
    }
    this.elapsed += Math.max(0, Math.min(120, Number(dtMs) || 0)) / 1000;
    const next = frameState(this.action, this.elapsed).frame;
    if (next !== this.frame) {
      this.frame = next;
      this.draw();
    }
  }

  draw() {
    if (!this.loaded || !this.context || this.destroyed) return;
    const { width, height } = PET_FRAME;
    this.context.clearRect(0, 0, width, height);
    this.context.drawImage(
      this.image,
      this.frame * width,
      0,
      width,
      height,
      0,
      0,
      width,
      height,
    );
  }

  destroy() {
    this.destroyed = true;
    this.context = null;
    this.image = null;
  }
}
