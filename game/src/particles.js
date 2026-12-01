// A small, pooled particle layer: fireflies, embers, spores, dust and spectral
// wisps. Additive particles are drawn after lighting, so they read as light.

import { TAU, clamp } from './config.js';

const TYPES = {
  firefly: { additive: true, drag: 0.6, gravity: 0, life: [3, 7], size: [1.1, 2.4] },
  ember: { additive: true, drag: 0.9, gravity: -18, life: [0.6, 1.6], size: [1, 2.6] },
  spore: { additive: false, drag: 0.2, gravity: -2, life: [4, 9], size: [0.8, 1.8] },
  dust: { additive: false, drag: 0.8, gravity: 8, life: [0.6, 1.4], size: [0.8, 1.6] },
  wisp: { additive: true, drag: 0.4, gravity: -6, life: [1.2, 2.8], size: [2, 5] },
  leaf: { additive: false, drag: 0.5, gravity: 10, life: [2, 5], size: [1, 2.2] },
};

export class Particles {
  constructor(max = 520) {
    this.max = max;
    this.items = [];
  }

  spawn(type, x, y, opts = {}) {
    if (this.items.length >= this.max) return;
    const def = TYPES[type] ?? TYPES.dust;
    const life = opts.life ?? def.life[0] + Math.random() * (def.life[1] - def.life[0]);
    this.items.push({
      type,
      x,
      y,
      vx: opts.vx ?? (Math.random() - 0.5) * 16,
      vy: opts.vy ?? (Math.random() - 0.5) * 16,
      life,
      age: 0,
      size: opts.size ?? def.size[0] + Math.random() * (def.size[1] - def.size[0]),
      color: opts.color ?? null,
      phase: Math.random() * TAU,
      spin: opts.spin ?? (Math.random() - 0.5) * 4,
      drag: def.drag,
      gravity: def.gravity,
      additive: def.additive,
    });
  }

  burst(type, x, y, count, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = (opts.speed ?? 30) * (0.35 + Math.random() * 0.9);
      this.spawn(type, x, y, {
        ...opts,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (opts.lift ?? 0),
      });
    }
  }

  update(dt) {
    const items = this.items;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i];
      p.age += dt;
      if (p.age >= p.life) {
        items.splice(i, 1);
        continue;
      }
      const drag = Math.pow(p.drag, dt);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * dt;
      if (p.type === 'firefly') {
        p.vx += Math.sin(p.age * 2.1 + p.phase) * 8 * dt;
        p.vy += Math.cos(p.age * 1.7 + p.phase * 1.3) * 8 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.phase += p.spin * dt;
    }
  }

  draw(ctx, t) {
    let additive = false;
    ctx.save();
    for (const p of this.items) {
      if (p.additive !== additive) {
        ctx.globalCompositeOperation = p.additive ? 'lighter' : 'source-over';
        additive = p.additive;
      }
      const k = p.age / p.life;
      const fade = Math.sin(Math.min(1, k * 1.2) * Math.PI);
      let color = p.color;
      if (color === null) {
        if (p.type === 'firefly') color = '150,240,210';
        else if (p.type === 'ember') color = '255,150,70';
        else if (p.type === 'wisp') color = '150,100,220';
        else if (p.type === 'leaf') color = '90,72,42';
        else if (p.type === 'spore') color = '170,220,200';
        else color = '180,190,180';
      }
      const a = clamp(fade * (p.type === 'firefly' ? 0.9 : 0.75), 0, 1);
      ctx.fillStyle = `rgba(${color},${a})`;
      if (p.type === 'wisp') {
        ctx.globalAlpha = a * 0.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + k * 1.8), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.type === 'firefly' ? 1 + Math.sin(t * 4 + p.phase) * 0.25 : 1), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
