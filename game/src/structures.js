// Everything the Keeper builds: barricades that stop the Hollow, snares that
// burn it, and the ghost preview that shows where a build will land. Shrine
// sites are landmarks owned by the world; this file owns player-made objects.

import { TAU, clamp, groundShadow, radialGlow } from './config.js';
import { makeRng } from './random.js';

const BARRICADE_R = 26;

export class Structures {
  constructor(world) {
    this.world = world;
    this.items = [];
    this.nextId = 1;
    this.ghost = null; // { recipe, x, y, valid }
  }

  add(type, x, y) {
    const item = {
      id: this.nextId++,
      type,
      x,
      y,
      t: 0,
      hp: type === 'barricade' ? 78 : 0,
      maxHp: 78,
      armed: type === 'snare',
      seed: Math.floor(Math.abs(x * 31 + y * 17)) % 100000,
      flash: 0,
      hitTimer: 0,
      debris: [],
    };
    this.items.push(item);
    if (type === 'barricade') {
      this.world.colliders.push({ x, y: y - 4, r: BARRICADE_R, structure: item });
    }
    return item;
  }

  /** Nothing may be built on top of something else, or inside a tree. */
  canPlace(x, y, structuresToo = true) {
    const w = this.world;
    if (x < 80 || y < 80 || x > w.w - 80 || y > w.h - 80) return false;
    if (w.collides(x, y, 14)) return false;
    for (const s of w.shrineSites || []) {
      if (Math.hypot(x - s.x, y - s.y) < 96) return false;
    }
    if (Math.hypot(x - w.ruins.x, y - w.ruins.y) < 190) return false;
    if (structuresToo) {
      for (const it of this.items) {
        if (Math.hypot(x - it.x, y - it.y) < 58) return false;
      }
    }
    return true;
  }

  nearest(x, y, r) {
    let best = null;
    let bestD = r;
    for (const it of this.items) {
      const d = Math.hypot(x - it.x, y - it.y);
      if (d < bestD) { bestD = d; best = it; }
    }
    return best;
  }

  /** Blocks the Hollow and the Keeper, but never the build ghost. */
  blockAt(x, y, r = 8) {
    for (const it of this.items) {
      if (it.type !== 'barricade' || it.hp <= 0) continue;
      const dx = x - it.x;
      const dy = y - (it.y - 4);
      const rr = r + BARRICADE_R;
      if (dx * dx + dy * dy < rr * rr) return it;
    }
    return null;
  }

  update(dt, ctx) {
    const { hollow, run, particles } = ctx;
    for (const it of this.items) {
      it.t += dt;
      it.flash = Math.max(0, it.flash - dt * 2.5);
      it.hitTimer = Math.max(0, it.hitTimer - dt);
      for (const d of it.debris) {
        d.vy += 320 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
        d.rot += d.spin * dt;
      }
      it.debris = it.debris.filter((d) => d.life > 0);

      if (it.type === 'snare' && it.armed) {
        const d = Math.hypot(hollow.x - it.x, hollow.y - it.y);
        if (d < 40 && hollow.state !== 'stagger' && hollow.hp > 0) {
          it.armed = false;
          it.flash = 1;
          hollow.stagger(3.6);
          hollow.damage(22);
          run.emit('The snare bites. The Hollow reels.', 'good');
          if (particles) {
            particles.burst('ember', it.x, it.y - 6, 18, { speed: 90, size: 1.6, life: 0.8 });
            particles.burst('wisp', it.x, it.y - 10, 8, { speed: 40, size: 3, life: 1.4 });
          }
        }
      }
    }
  }

  damage(item, amount) {
    item.hp -= amount;
    item.flash = 1;
    item.hitTimer = 0.4;
    const rng = makeRng(item.seed + Math.floor(item.hp));
    for (let i = 0; i < 4; i++) {
      item.debris.push({
        x: item.x + (rng() - 0.5) * 26,
        y: item.y - 18 - rng() * 20,
        vx: (rng() - 0.5) * 90,
        vy: -40 - rng() * 80,
        rot: 0,
        spin: (rng() - 0.5) * 8,
        life: 0.6 + rng() * 0.5,
        len: 3 + rng() * 6,
      });
    }
    if (item.hp <= 0) {
      const idx = this.world.colliders.findIndex((c) => c.structure === item);
      if (idx >= 0) this.world.colliders.splice(idx, 1);
    }
  }

  // -------------------------------------------------------------- drawing

  collect(out, view) {
    const { x0, y0, x1, y1 } = view;
    for (const it of this.items) {
      if (it.x < x0 - 120 || it.x > x1 + 120 || it.y < y0 - 140 || it.y > y1 + 140) continue;
      out.push({ y: it.y, kind: 'structure', ref: it });
    }
  }

  drawItem(ctx, it, t) {
    if (it.type === 'barricade') this._drawBarricade(ctx, it, t);
    else this._drawSnare(ctx, it, t);
  }

  _drawBarricade(ctx, it, t) {
    const rng = makeRng(it.seed);
    const damaged = clamp(1 - it.hp / it.maxHp, 0, 1);
    const sink = damaged * 10;
    groundShadow(ctx, it.x + 3, it.y + 3, 52, 15, 0.55);
    ctx.save();
    ctx.translate(it.x, it.y);
    // Lean keeps the wall from reading as a row of identical posts.
    const lean = (rng() - 0.5) * 0.12;
    ctx.rotate(lean);

    // Fallen bracing log along the base.
    ctx.fillStyle = '#3a2c1d';
    ctx.beginPath();
    ctx.roundRect(-46, -8 - sink * 0.3, 92, 9, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(168,140,96,0.35)';
    ctx.beginPath();
    ctx.roundRect(-44, -7 - sink * 0.3, 88, 2.4, 1.2);
    ctx.fill();

    const stakes = [
      { x: -38, h: 52, w: 7.5, a: -0.16 },
      { x: -18, h: 66, w: 8.5, a: -0.06 },
      { x: 4, h: 58, w: 8.0, a: 0.05 },
      { x: 24, h: 70, w: 9.0, a: 0.12 },
      { x: 43, h: 48, w: 7.0, a: 0.2 },
    ];
    for (let i = 0; i < stakes.length; i++) {
      const s = stakes[i];
      const broken = damaged > 0.62 && (i === 1 || i === 4);
      const h = broken ? s.h * 0.42 : s.h - sink;
      ctx.save();
      ctx.translate(s.x, -6);
      ctx.rotate(s.a);
      // Stake: split moonwood, pale sapwood core, dark bark edge.
      const g = ctx.createLinearGradient(-s.w / 2, 0, s.w / 2, 0);
      g.addColorStop(0, '#2c241a');
      g.addColorStop(0.35, '#6b5a3f');
      g.addColorStop(0.62, '#8f7c58');
      g.addColorStop(1, '#3a3024');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-s.w / 2, 0);
      ctx.lineTo(-s.w / 2 + 0.8, -h + 7);
      ctx.lineTo(0, -h);
      ctx.lineTo(s.w / 2 - 0.6, -h + 8);
      ctx.lineTo(s.w / 2, 0);
      ctx.closePath();
      ctx.fill();
      // Cut face and grain.
      ctx.fillStyle = '#c9b489';
      ctx.beginPath();
      ctx.moveTo(-s.w / 2 + 1.1, -h + 7.4);
      ctx.lineTo(0, -h + 1.6);
      ctx.lineTo(s.w / 2 - 0.9, -h + 8.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,44,26,0.5)';
      ctx.lineWidth = 0.7;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(-s.w * 0.22 + k * 1.6, -h * 0.16);
        ctx.lineTo(-s.w * 0.16 + k * 1.6, -h * 0.8);
        ctx.stroke();
      }
      // Charring at the base once it has been hit.
      if (damaged > 0.2) {
        ctx.fillStyle = `rgba(28,16,12,${0.3 + damaged * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(0, -4, s.w * 0.55, 8 + damaged * 6, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    // Lashings: two ropes binding the stakes together.
    ctx.strokeStyle = '#5b4a2e';
    ctx.lineWidth = 2.2;
    for (const yy of [-20, -40]) {
      ctx.beginPath();
      ctx.moveTo(-44, yy);
      ctx.quadraticCurveTo(0, yy + 3, 44, yy - 1);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(198,168,110,0.35)';
    ctx.lineWidth = 0.9;
    for (const yy of [-21.4, -41.4]) {
      ctx.beginPath();
      ctx.moveTo(-42, yy);
      ctx.quadraticCurveTo(0, yy + 3, 42, yy - 1);
      ctx.stroke();
    }
    // Rope knots.
    ctx.fillStyle = '#6d5a3a';
    for (const k of [-30, -2, 28]) {
      ctx.beginPath();
      ctx.ellipse(k, -21, 2.6, 1.9, 0.4, 0, TAU);
      ctx.fill();
    }
    // Moss creeping up the foot.
    ctx.fillStyle = 'rgba(84,132,86,0.42)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(-40 + i * 19 + rng() * 5, -3 + rng() * 3, 5 + rng() * 4, 2.4 + rng() * 2, 0, 0, TAU);
      ctx.fill();
    }
    // Fresh-hit flash.
    if (it.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,120,60,${it.flash * 0.35})`;
      ctx.beginPath();
      ctx.roundRect(-46, -64, 92, 64, 8);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // Flying splinters.
    for (const d of it.debris) {
      ctx.save();
      ctx.translate(d.x - it.x, d.y - it.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = `rgba(190,164,116,${clamp(d.life * 1.6, 0, 1)})`;
      ctx.fillRect(-d.len / 2, -1, d.len, 2);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawSnare(ctx, it, t) {
    const armed = it.armed;
    const pulse = 0.55 + 0.45 * Math.sin(t * (armed ? 3.2 : 1.2) + it.seed);
    ctx.save();
    ctx.translate(it.x, it.y);
    // Charred ground ring.
    ctx.fillStyle = 'rgba(18,14,10,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 13, 0, 0, TAU);
    ctx.fill();
    // Resin rune ring.
    ctx.strokeStyle = armed ? `rgba(255,132,58,${0.55 + pulse * 0.35})` : 'rgba(120,70,40,0.4)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 11, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = armed ? `rgba(255,196,110,${0.4 + pulse * 0.3})` : 'rgba(150,96,52,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 8, 0, 0, TAU);
    ctx.stroke();
    // Rune ticks.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const x = Math.cos(a) * 30;
      const y = Math.sin(a) * 11;
      ctx.strokeStyle = armed ? `rgba(255,150,70,${0.4 + pulse * 0.4})` : 'rgba(120,70,40,0.3)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x * 0.86, y * 0.86);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    // Ember core: a shard driven into the ground.
    ctx.fillStyle = armed ? '#ffd8a0' : '#7a5230';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(4, -4);
    ctx.lineTo(1.4, 2);
    ctx.lineTo(-3.4, -3.6);
    ctx.closePath();
    ctx.fill();
    // Teeth around the ring.
    ctx.fillStyle = '#4a3624';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      ctx.save();
      ctx.translate(Math.cos(a) * 24, Math.sin(a) * 8);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(5, -3);
      ctx.lineTo(7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (armed) {
      ctx.globalCompositeOperation = 'lighter';
      radialGlow(ctx, 0, -6, 34, '255,140,60', 0.18 + pulse * 0.14, '255,220,160');
      ctx.globalCompositeOperation = 'source-over';
    }
    if (it.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      radialGlow(ctx, 0, -8, 70 * it.flash + 20, '255,160,80', it.flash * 0.5, '255,240,200');
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  drawGhost(ctx, recipeId, x, y, valid, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.55 + Math.sin(t * 4) * 0.12;
    if (recipeId === 'barricade') {
      groundShadow(ctx, 2, 3, 52, 15, 0.35);
      ctx.strokeStyle = valid ? '255,225,170' : '255,110,90';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 46, 16, 0, 0, TAU);
      ctx.stroke();
      // Wireframe stakes.
      ctx.fillStyle = valid ? 'rgba(220,205,165,0.5)' : 'rgba(220,110,90,0.5)';
      for (let i = 0; i < 5; i++) {
        const sx = -38 + i * 19;
        ctx.beginPath();
        ctx.moveTo(sx - 3.5, -4);
        ctx.lineTo(sx - 1, -54);
        ctx.lineTo(sx, -60);
        ctx.lineTo(sx + 3, -52);
        ctx.lineTo(sx + 3.5, -4);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = valid ? '255,214,150' : '255,110,90';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 12, 0, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = valid ? 'rgba(255,150,70,0.35)' : 'rgba(220,90,70,0.3)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 9, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
