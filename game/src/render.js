// Scene assembly: ground, depth-sorted objects, the two characters, screen-space
// lighting, additive particles and fog. This file owns draw order, nothing else.

import { PALETTE, VIEW, TAU, clamp, lerp } from './config.js';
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
    this.presence = 0; // look/sound proximity to the Hollow, 0..1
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

    // Proximity presence: purely visual/audio, shared by fog, vignette and the
    // heartbeat. It never changes the Hollow's state machine.
    const h = this.hollow;
    const p = this.player;
    if (h && p) {
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      const near = clamp(1 - d / 920, 0, 1);
      const hunt = ['chase', 'windup', 'lunge', 'smash'].includes(h.state) ? 0.16 : 0;
      const target = clamp(Math.pow(near, 1.35) * 0.94 + hunt, 0, 1);
      this.presence = lerp(this.presence, target, 1 - Math.pow(0.12, Math.max(0.001, dt)));
    }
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
    // Antler heat: a wide amber well that lights the ground and cuts through
    // the veil, and two red eye lights that announce the head before the body.
    const pres = this.presence || 0;
    lights.push({ x: h.x + (h.dir > 0 ? 30 : -30) * h.scale, y: h.y - 112 * h.scale, r: 150, strength: 0.62 + 0.18 * pres, warm: true, color: '255,150,60', bloom: 0.42 });
    lights.push({ x: h.x + (h.dir > 0 ? 44 : -44) * h.scale, y: h.y - 78 * h.scale, r: 70, strength: 0.34, warm: true, color: '255,120,50', bloom: 0.5 });
    lights.push({ x: h.x + (h.dir > 0 ? 66 : -66) * h.scale, y: h.y - 76 * h.scale, r: 38, strength: 0.30 + 0.16 * pres, warm: false, color: '255,42,28', bloom: 0.7 });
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

    // The Hollow's antler heat also punches a warm hole in the light veil.
    lighting.draw(ctx, w, h, camera, this._lights(), this.ambient, t, dpr);
    if (this.run) lighting.drawTint(ctx, w, h, this.run, t, dpr);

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

    // Fog is screen-space. Around the Hollow it thickens into a slow halo.
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const hs = camera.worldToScreen(hollow.x, hollow.y - 60, w, h);
    lighting.drawFog(ctx, w, h, t, dpr, this.presence, { x: hs.x, y: hs.y, zoom: camera.zoom });
    this._drawPresence(ctx, dpr, t);
    ctx.restore();
  }

  /**
   * Final screen-space presence layer, drawn after the fog so nothing washes it
   * out: the closer the stag, the harder the edges close in, and the two red
   * eyes plus the cracked amber crown stay legible through the murk.
   */
  _drawPresence(ctx, dpr, t) {
    const p = this.presence;
    const { w, h, camera, hollow } = this;
    if (p <= 0.015) return;

    // 1. The dark closes in from the corners as it approaches.
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.47, h * 0.30, w * 0.5, h * 0.5, Math.max(w, h) * 0.70);
    vg.addColorStop(0, 'rgba(3,1,6,0)');
    vg.addColorStop(0.62, `rgba(3,1,6,${0.10 * p})`);
    vg.addColorStop(1, `rgba(2,0,4,${0.62 * p})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    const s = hollow.scale;
    const z = camera.zoom;
    const eyeL = camera.worldToScreen(hollow.x + hollow.dir * 66 * s, hollow.y - 76 * s, w, h);
    const eyeR = camera.worldToScreen(hollow.x + hollow.dir * 58 * s, hollow.y - 75 * s, w, h);
    if (eyeL.x < -80 || eyeL.x > w + 80 || eyeL.y < -80 || eyeL.y > h + 80) return;

    const breath = 0.82 + 0.18 * Math.sin(t * 2.2);

    // 2. Red eye bloom, additive and warm, unaffected by fog or the veil.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of [eyeL, eyeR]) {
      const r = (11 + 15 * p) * z;
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
      g.addColorStop(0, `rgba(255,74,46,${(0.42 + 0.20 * p) * breath})`);
      g.addColorStop(0.32, `rgba(225,20,14,${(0.20 + 0.12 * p) * breath})`);
      g.addColorStop(1, 'rgba(120,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, TAU);
      ctx.fill();
      // A hard little core so the point survives any fog band.
      ctx.fillStyle = `rgba(255,196,176,${0.55 * breath})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 1.6 * z, 0, TAU);
      ctx.fill();
    }

    // 3. The cracked crown glows through the mist in front of it.
    const crown = camera.worldToScreen(hollow.x + hollow.dir * 40 * s, hollow.y - 122 * s, w, h);
    const cr = 58 * z;
    const cg = ctx.createRadialGradient(crown.x, crown.y, 0, crown.x, crown.y, cr);
    const cp = 0.5 + 0.5 * Math.sin(t * 1.7 + 0.8);
    cg.addColorStop(0, `rgba(255,170,80,${0.10 + 0.06 * cp})`);
    cg.addColorStop(0.45, `rgba(220,110,40,${0.05 + 0.03 * cp})`);
    cg.addColorStop(1, 'rgba(120,40,10,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(crown.x, crown.y, cr, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}