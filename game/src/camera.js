// A damped follow camera with a little look-ahead, plus trauma-based shake
// (the shake is visual only: it never moves the simulation).

import { clamp, lerp } from './config.js';

export class Camera {
  constructor(w, h) {
    this.x = w / 2;
    this.y = h / 2;
    this.zoom = 1.15;
    this.trauma = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.time = 0;
  }

  set(x, y) {
    this.x = x;
    this.y = y;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  addTrauma(amount) {
    this.trauma = clamp(this.trauma + amount, 0, 1);
  }

  follow(target, dt, look = null) {
    const tx = target.x + (look ? look.x : 0);
    const ty = target.y + (look ? look.y : 0);
    const k = 1 - Math.pow(0.0015, dt);
    this.x = lerp(this.x, tx, k);
    this.y = lerp(this.y, ty, k);
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma * 10;
    this.shakeX = Math.sin(this.time * 31.7) * s + Math.sin(this.time * 17.3) * s * 0.4;
    this.shakeY = Math.sin(this.time * 27.1 + 1.7) * s * 0.7;
  }

  /** Apply the world transform (device pixels included). UI is drawn after resetting. */
  apply(ctx, w, h, dpr) {
    const z = this.zoom;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, (w * dpr) / 2 - (this.x + this.shakeX) * dpr * z, (h * dpr) / 2 - (this.y + this.shakeY) * dpr * z);
  }

  screenToWorld(sx, sy, w, h) {
    return {
      x: (sx - w / 2) / this.zoom + this.x + this.shakeX,
      y: (sy - h / 2) / this.zoom + this.y + this.shakeY,
    };
  }

  worldToScreen(wx, wy, w, h) {
    return {
      x: (wx - this.x - this.shakeX) * this.zoom + w / 2,
      y: (wy - this.y - this.shakeY) * this.zoom + h / 2,
    };
  }
}
