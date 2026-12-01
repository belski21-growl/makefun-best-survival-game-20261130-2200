// Scene assembly: ground, depth-sorted objects, the two characters, screen-space
// lighting, additive particles and fog. This file owns draw order, nothing else.

import { PALETTE, VIEW, clamp } from './config.js';
import { makeRng } from './random.js';

export class Scene {
  constructor(ctx, canvas, world, player, hollow, camera, particles, lighting, structures, run) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.world = world;
    this.player = player;
    this.hollow = hollow;
    this.camera = camera;
    this.particles = particles;
    this.lighting = lighting;
    this.structures = structures || null;
    this.run = run || null;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.ambient = 0.55;
    this.rng = makeRng(918273);
    this.ambientTimer = 0;
    this.emberTimer = 0;
    this.wispTimer = 0;
    this.floaters = [];
  }

  addFloater(x, y, text, color = '255,236,196') {
    this.floaters.push({ x, y, text, color, life: 1.15, max: 1.15 });
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
  }

  update(dt, t) {
    if (this.run) this.ambient = this.run.darkness;
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= dt * 18;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 0.20;
      const z = this.camera.zoom;
      const vw = this.w / z;
      const vh = this.h / z;
      const x = this.camera.x + (this.rng() - 0.5) * vw * 1.2;
      const y = this.camera.y + (this.rng() - 0.5) * vh * 1.2;
      const roll = this.rng();
      if (roll < 0.46) {
        this.particles.spawn('firefly', x, y, {
          life: 4 + this.rng() * 5,
          vx: (this.rng() - 0.5) * 10,
          vy: (this.rng() - 0.5) * 10,
          size: 0.9 + this.rng() * 1.3,
        });
      } else if (roll < 0.78) {
        this.particles.spawn('spore', x, y, {
          life: 6 + this.rng() * 5,
          vx: (this.rng() - 0.5) * 6,
          vy: -2 - this.rng() * 4,
          size: 0.7 + this.rng() * 1.0,
        });
      } else {
        this.particles.spawn('dust', x, y, {
          life: 1.2 + this.rng() * 1.6,
          vx: (this.rng() - 0.5) * 8,
          vy: 2 + this.rng() * 6,
          size: 0.6 + this.rng() * 0.8,
        });
      }
    }

    // Embers lift off the lantern and nearby ember shards.
    this.emberTimer -= dt;
    if (this.emberTimer <= 0) {
      this.emberTimer = 0.35;
      const p = this.player;
      this.particles.spawn('ember', p.x + 11 + (this.rng() - 0.5) * 8, p.y - 14 + (this.rng() - 0.5) * 5, {
        life: 0.7 + this.rng() * 1.1,
        vx: (this.rng() - 0.5) * 10,
        vy: -14 - this.rng() * 12,
        size: 0.8 + this.rng() * 1.4,
      });
      for (const r of this.world.resources) {
        if (r.kind === 'ember' && !r.taken && this.rng() < 0.45) {
          this.particles.spawn('ember', r.x + (this.rng() - 0.5) * 12, r.y - 10, {
            life: 0.8 + this.rng() * 1.2,
            vx: (this.rng() - 0.5) * 7,
            vy: -8 - this.rng() * 9,
            size: 0.7 + this.rng() * 1.2,
          });
        }
      }
    }

    // Spectral wisps peel off the Hollow.
    this.wispTimer -= dt;
    if (this.wispTimer <= 0) {
      this.wispTimer = 0.45;
      const h = this.hollow;
      this.particles.spawn('wisp', h.x + (this.rng() - 0.5) * 34, h.y - 40 - this.rng() * 30, {
        life: 1.4 + this.rng() * 1.6,
        vx: (this.rng() - 0.5) * 8,
        vy: -6 - this.rng() * 10,
        size: 2.2 + this.rng() * 3.2,
      });
    }
  }

  _lights() {
    const p = this.player;
    const h = this.hollow;
    const w = this.world;
    const energy = clamp(p.lantern / p.maxLantern, 0, 1);
    const lights = [
      { x: p.x + 11, y: p.y - 17, r: 260 + 160 * energy, strength: 1.0, warm: true, color: '255,170,70' },
      { x: p.x, y: p.y - 20, r: 430, strength: 0.24, warm: true, color: '255,190,120' },
      { x: this.camera.x - 140, y: this.camera.y - 240, r: 780, strength: 0.16, warm: false, color: '120,180,190' },
    ];
    for (const m of w.mushrooms) {
      lights.push({ x: m.x, y: m.y - 6, r: 62 * m.scale, strength: 0.60, warm: false, color: '90,235,215' });
    }
    for (const r of w.resources) {
      if (r.kind === 'ember' && !r.taken) {
        lights.push({ x: r.x, y: r.y - 10, r: 58 * r.scale, strength: 0.55, warm: true, color: '255,140,50' });
      } else if (r.kind === 'glowcap' && !r.taken) {
        lights.push({ x: r.x, y: r.y - 12, r: 54 * r.scale, strength: 0.42, warm: false, color: '90,235,215' });
      }
    }
    for (const s of w.shrineSites || []) {
      if (s.lit) {
        lights.push({ x: s.x, y: s.y - 34, r: 300, strength: 0.95, warm: true, color: '255,178,92' });
        lights.push({ x: s.x, y: s.y, r: 150, strength: 0.5, warm: true, color: '255,205,140' });
      } else {
        lights.push({ x: s.x, y: s.y - 26, r: 66, strength: 0.2, warm: false, color: '110,200,190' });
      }
    }
    if (this.structures) {
      for (const it of this.structures.items) {
        if (it.type === 'snare' && it.armed) {
          lights.push({ x: it.x, y: it.y - 4, r: 66, strength: 0.3, warm: true, color: '255,140,60' });
        }
      }
    }
    if (w.ruins) lights.push({ x: w.ruins.x, y: w.ruins.y + 30, r: 160, strength: 0.36, warm: false, color: '80,220,205' });
    lights.push({ x: h.x + (h.dir > 0 ? 28 : -28), y: h.y - 104, r: 96, strength: 0.45, warm: true, color: '255,150,60' });
    lights.push({ x: h.x + (h.dir > 0 ? 46 : -46), y: h.y - 76, r: 46, strength: 0.25, warm: true, color: '255,170,80' });
    return lights;
  }

  draw(t) {
    const { ctx, w, h, dpr, camera, world, player, hollow, particles, lighting } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060a0f';
    ctx.fillRect(0, 0, w, h);

    camera.apply(ctx, w, h, dpr);
    const z = camera.zoom;
    const vw = w / z;
    const vh = h / z;
    const view = {
      x0: camera.x - vw / 2,
      y0: camera.y - vh / 2,
      x1: camera.x + vw / 2,
      y1: camera.y + vh / 2,
    };

    world.drawGround(ctx, camera, w, h);

    const items = [];
    world.collectDrawables(items, view);
    if (this.structures) this.structures.collect(items, view);
    items.push({ y: player.y, kind: 'player', ref: player });
    items.push({ y: hollow.y, kind: 'hollow', ref: hollow });
    items.sort((a, b) => a.y - b.y);

    for (const item of items) {
      if (item.kind === 'player') player.draw(ctx, t);
      else if (item.kind === 'hollow') hollow.draw(ctx, t);
      else if (item.kind === 'structure') this.structures.drawItem(ctx, item.ref, t);
      else world.drawObject(ctx, item, t);
    }

    if (this.ghost && this.structures) {
      this.structures.drawGhost(ctx, this.ghost.recipe, this.ghost.x, this.ghost.y, this.ghost.valid, t);
    }

    lighting.draw(ctx, w, h, camera, this._lights(), this.ambient, t);
    if (this.run) lighting.drawTint(ctx, w, h, this.run, t);

    // Additive particles stay bright over the light veil.
    ctx.save();
    camera.apply(ctx, w, h, dpr);
    particles.draw(ctx, t);
    ctx.restore();

    // Pickup text rides above the veil so it is never lost in shadow.
    if (this.floaters.length) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = '700 11px "Emberfall Sans", Helvetica, sans-serif';
      ctx.textAlign = 'center';
      for (const f of this.floaters) {
        const p = camera.worldToScreen(f.x, f.y, w, h);
        const a = Math.min(1, f.life / 0.55);
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(4,8,10,${0.75 * a})`;
        ctx.strokeText(f.text, p.x, p.y);
        ctx.fillStyle = `rgba(${f.color},${a})`;
        ctx.fillText(f.text, p.x, p.y);
      }
      ctx.restore();
    }

    // Fog is screen-space and very low contrast.
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lighting.drawFog(ctx, w, h, t);
    ctx.restore();
  }
}
