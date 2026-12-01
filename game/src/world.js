// The forest: terrain, trees, rocks, glowcaps, ruins and resources.
// Terrain is painted once into an offscreen canvas; objects are drawn per frame
// with a depth sort so the player and the Hollow weave through the world.

import {
  PALETTE,
  TAU,
  WORLD,
  clamp,
  blobPath,
  groundShadow,
  radialGlow,
} from './config.js';
import { makeRng, range, pick, chance, hash2, fbm2 } from './random.js';

const P = PALETTE;

export class World {
  constructor(seed = WORLD.seed, width = WORLD.width, height = WORLD.height) {
    this.seed = seed;
    this.w = width;
    this.h = height;
    this.rng = makeRng(seed);
    this.trees = [];
    this.rocks = [];
    this.mushrooms = [];
    this.resources = [];
    this.ruins = null;
    this.shrineSites = [];
    this.clearings = [];
    this.colliders = [];
    this.pathPoints = [];
    this.ground = null;
    this._paintTerrain();
    this._placeRuins();
    this._placeShrines();
    this._placeTrees();
    this._placeRocks();
    this._placeMushrooms();
    this._placeResources();
    this._placeAmbient();
  }

  // ---------------------------------------------------------------- terrain

  _paintTerrain() {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d');
    const rng = this.rng;

    const base = ctx.createLinearGradient(0, 0, 0, this.h);
    base.addColorStop(0, '#15241f');
    base.addColorStop(0.45, '#1e332a');
    base.addColorStop(0.8, '#24402f');
    base.addColorStop(1, '#192c22');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, this.w, this.h);

    // Broad organic ground variation: large, soft colour fields.
    const groundColors = [P.ground1, P.ground2, P.ground3, P.moss, '#2a4738', '#223a2e', '#345a44'];
    for (let i = 0; i < 220; i++) {
      const x = range(rng, -80, this.w + 80);
      const y = range(rng, -80, this.h + 80);
      const rx = range(rng, 70, 260);
      const ry = range(rng, 40, 160);
      ctx.globalAlpha = range(rng, 0.05, 0.16);
      ctx.fillStyle = pick(rng, groundColors);
      blobPath(ctx, x, y, rx, ry, range(rng, 0.08, 0.22), 9, rng() * TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Dirt path: a winding trail from the lower left to the ruins plateau.
    this.pathPoints = this._buildPath();
    this._paintPath(ctx, this.pathPoints);

    // Moss beds: clustered soft blobs with tiny speckles.
    for (let i = 0; i < 90; i++) {
      const x = range(rng, 0, this.w);
      const y = range(rng, 0, this.h);
      const rx = range(rng, 18, 80);
      const ry = range(rng, 10, 40);
      ctx.globalAlpha = range(rng, 0.10, 0.28);
      ctx.fillStyle = pick(rng, ['#3a6248', '#487a56', '#315a42', '#568a62']);
      blobPath(ctx, x, y, rx, ry, 0.2, 11, rng() * TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Grass tufts: thousands of short strokes in three value steps.
    const grass = ['#3a6248', '#4a7a58', '#5a8f66', '#335a42', '#6aa878'];
    for (let i = 0; i < 2600; i++) {
      const x = range(rng, 0, this.w);
      const y = range(rng, 0, this.h);
      const n = 2 + Math.floor(rng() * 3);
      const baseAng = -Math.PI / 2 + range(rng, -0.7, 0.7);
      ctx.strokeStyle = pick(rng, grass);
      ctx.globalAlpha = range(rng, 0.18, 0.55);
      ctx.lineWidth = range(rng, 0.7, 1.5);
      for (let j = 0; j < n; j++) {
        const a = baseAng + range(rng, -0.35, 0.35);
        const len = range(rng, 3, 10);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.55, x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Fallen leaves, tiny stones and twigs.
    for (let i = 0; i < 520; i++) {
      const x = range(rng, 0, this.w);
      const y = range(rng, 0, this.h);
      const kind = rng();
      if (kind < 0.5) {
        ctx.fillStyle = pick(rng, ['#5a4a2e', '#6e5c38', '#4a3d26', '#7e6a44', '#3e3422']);
        ctx.globalAlpha = range(rng, 0.18, 0.5);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rng() * TAU);
        ctx.beginPath();
        ctx.ellipse(0, 0, range(rng, 1.5, 4.5), range(rng, 0.7, 2), 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (kind < 0.85) {
        ctx.fillStyle = pick(rng, ['#4e5f5b', '#5c6a65', '#3e4a46']);
        ctx.globalAlpha = range(rng, 0.2, 0.5);
        ctx.beginPath();
        ctx.arc(x, y, range(rng, 0.8, 2.2), 0, TAU);
        ctx.fill();
      } else {
        ctx.strokeStyle = pick(rng, ['#4a3a24', '#5e4a2e']);
        ctx.globalAlpha = range(rng, 0.2, 0.45);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + range(rng, -8, 8), y + range(rng, -6, 6));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Roots near tree clusters are painted later by the trees themselves.

    // Thin cracks and dark seams, for a world that has been here a long time.
    for (let i = 0; i < 55; i++) {
      const x = range(rng, 0, this.w);
      const y = range(rng, 0, this.h);
      ctx.strokeStyle = 'rgba(5,9,8,0.35)';
      ctx.lineWidth = range(rng, 0.8, 2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      let px = x;
      let py = y;
      const n = 3 + Math.floor(rng() * 5);
      for (let j = 0; j < n; j++) {
        px += range(rng, -14, 14);
        py += range(rng, -14, 14);
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // A faint mottled luminance field breaks any remaining flatness.
    const img = ctx.getImageData(0, 0, this.w, this.h);
    const d = img.data;
    for (let y = 0; y < this.h; y += 2) {
      for (let x = 0; x < this.w; x += 2) {
        const n = (fbm2(x * 0.01, y * 0.01, this.seed, 3) - 0.5) * 12;
        const i = (y * this.w + x) * 4;
        d[i] = clamp(d[i] + n, 0, 255);
        d[i + 1] = clamp(d[i + 1] + n, 0, 255);
        d[i + 2] = clamp(d[i + 2] + n * 0.8, 0, 255);
      }
    }
    ctx.putImageData(img, 0, 0);

    this.ground = c;
  }

  _buildPath() {
    const pts = [];
    const a = { x: 120, y: 1600 };
    const b = { x: 640, y: 1280 };
    const c = { x: 1100, y: 1380 };
    const d = { x: 1540, y: 1050 };
    const e = { x: 1840, y: 800 };
    for (let i = 0; i <= 140; i++) {
      const t = i / 140;
      // Two cubic segments, joined.
      let x;
      let y;
      if (t < 0.5) {
        const u = t * 2;
        const v = 1 - u;
        x = v * v * v * a.x + 3 * v * v * u * b.x + 3 * v * u * u * c.x + u * u * u * c.x;
        y = v * v * v * a.y + 3 * v * v * u * b.y + 3 * v * u * u * c.y + u * u * u * c.y;
      } else {
        const u = (t - 0.5) * 2;
        const v = 1 - u;
        x = v * v * v * c.x + 3 * v * v * u * c.x + 3 * v * u * u * d.x + u * u * u * e.x;
        y = v * v * v * c.y + 3 * v * v * u * c.y + 3 * v * u * u * d.y + u * u * u * e.y;
      }
      pts.push({ x, y });
    }
    return pts;
  }

  _paintPath(ctx, pts) {
    const rng = this.rng;
    // Organic edge: overlapping discs, then a lighter centre.
    for (const pass of [
      { color: '#2a4030', r: 48, alpha: 0.16 },
      { color: P.pathDark, r: 34, alpha: 0.7 },
      { color: P.path, r: 28, alpha: 0.85 },
      { color: P.pathLight, r: 16, alpha: 0.22 },
    ]) {
      ctx.globalAlpha = pass.alpha;
      ctx.fillStyle = pass.color;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const r = pass.r * (0.75 + Math.sin(i * 0.7) * 0.16 + rng() * 0.12);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r * 1.25, r, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Path detail: pebbles, dust, hoof/foot scuffs.
    for (let i = 0; i < 260; i++) {
      const p = pts[Math.floor(rng() * pts.length)];
      const x = p.x + range(rng, -30, 30);
      const y = p.y + range(rng, -18, 18);
      const kind = rng();
      if (kind < 0.45) {
        ctx.fillStyle = pick(rng, ['#4a4640', '#5a564c', '#3a3832', '#6a6454']);
        ctx.globalAlpha = range(rng, 0.25, 0.6);
        ctx.beginPath();
        ctx.arc(x, y, range(rng, 1, 3), 0, TAU);
        ctx.fill();
      } else if (kind < 0.75) {
        ctx.strokeStyle = 'rgba(20,18,14,0.5)';
        ctx.globalAlpha = range(rng, 0.2, 0.4);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + range(rng, -7, 7), y + range(rng, -3, 3));
        ctx.stroke();
      } else {
        ctx.fillStyle = pick(rng, ['#3a2f1d', '#4a3c24']);
        ctx.globalAlpha = range(rng, 0.2, 0.45);
        ctx.beginPath();
        ctx.ellipse(x, y, range(rng, 1.5, 3.5), range(rng, 0.8, 1.6), rng() * TAU, 0, TAU);
        ctx.fill();
      }
    }
    // Grass tufts soften the path edge so it does not read as a painted stripe.
    for (let i = 0; i < 380; i++) {
      const p = pts[Math.floor(rng() * pts.length)];
      const side = rng() < 0.5 ? -1 : 1;
      const off = range(rng, 28, 48);
      const x = p.x + side * off + range(rng, -9, 9);
      const y = p.y + range(rng, -18, 18);
      const n = 2 + Math.floor(rng() * 3);
      const baseAng = -Math.PI / 2 + range(rng, -0.9, 0.9);
      ctx.strokeStyle = pick(rng, ['#3a6248', '#4a7a58', '#335a42', '#568a62']);
      ctx.globalAlpha = range(rng, 0.25, 0.6);
      ctx.lineWidth = range(rng, 0.7, 1.4);
      for (let j = 0; j < n; j++) {
        const a = baseAng + range(rng, -0.35, 0.35);
        const len = range(rng, 3, 9);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.55, x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    }
    // A few darker edge shadows anchor the path into the grass.
    for (let i = 0; i < 90; i++) {
      const p = pts[Math.floor(rng() * pts.length)];
      const side = rng() < 0.5 ? -1 : 1;
      const x = p.x + side * range(rng, 30, 42);
      const y = p.y + range(rng, -16, 16);
      ctx.fillStyle = 'rgba(8,14,10,0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y, range(rng, 5, 12), range(rng, 2, 5), rng() * TAU, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _placeRuins() {
    const x = 2100;
    const y = 1500;
    this.ruins = {
      x,
      y,
      seed: this.seed + 71,
      pillars: [
        { x: x - 96, y: y + 18, h: 96, w: 26, broken: false },
        { x: x - 28, y: y - 22, h: 138, w: 30, broken: false },
        { x: x + 58, y: y + 34, h: 54, w: 24, broken: true },
        { x: x + 132, y: y + 6, h: 82, w: 22, broken: true },
      ],
      rubble: [],
      runes: [],
    };
    const rng = makeRng(this.seed + 72);
    for (let i = 0; i < 22; i++) {
      this.ruins.rubble.push({
        x: x + range(rng, -170, 170),
        y: y + range(rng, -50, 90),
        r: range(rng, 4, 16),
        a: rng() * TAU,
        tone: pick(rng, ['#33413d', '#3f4c46', '#28332f', '#4b5650']),
      });
    }
    for (let i = 0; i < 7; i++) {
      this.ruins.runes.push({ a: (i / 7) * TAU + 0.3, r: 54 + (i % 2) * 12, glyph: i % 4 });
    }
    for (const p of this.ruins.pillars) {
      this.colliders.push({ x: p.x, y: p.y, r: p.w * 0.9 });
    }
  }

  /** The three beacon sites. Landmarks first, so trees keep their distance. */
  _placeShrines() {
    const sites = [
      { id: 'moss', name: 'Moss Altar', x: 706, y: 738 },
      { id: 'ridge', name: 'Ridge Stone', x: 1846, y: 546 },
      { id: 'ash', name: 'Ash Circle', x: 748, y: 1512 },
    ];
    for (const s of sites) {
      this.shrineSites.push({
        ...s,
        lit: false,
        seed: this.seed + s.x * 7 + s.y * 13,
        burn: 0,
      });
      this.clearings.push({ x: s.x, y: s.y, r: 152 });
    }
    // Two small pillar colliders flank each dais, leaving the approach open.
    for (const s of this.shrineSites) {
      this.colliders.push({ x: s.x - 52, y: s.y - 6, r: 13 });
      this.colliders.push({ x: s.x + 52, y: s.y - 6, r: 13 });
    }
  }

  _inClearing(x, y) {
    for (const c of this.clearings) {
      if (Math.hypot(x - c.x, y - c.y) < c.r) return true;
    }
    return false;
  }

  _placeTrees() {
    const rng = makeRng(this.seed + 11);
    const types = ['oak', 'oak', 'pine', 'oak', 'dead', 'willow', 'pine', 'oak'];
    // Hand-placed framing trees for the opening composition.
    const anchors = [
      { x: 900, y: 1100, s: 1.35, t: 'oak' },
      { x: 1230, y: 1080, s: 1.1, t: 'pine' },
      { x: 760, y: 1210, s: 1.2, t: 'willow' },
      { x: 1940, y: 1120, s: 1.45, t: 'oak' },
      { x: 2060, y: 920, s: 1.15, t: 'pine' },
      { x: 1480, y: 780, s: 1.05, t: 'oak' },
      { x: 900, y: 1480, s: 1.25, t: 'oak' },
      { x: 1700, y: 1420, s: 1.05, t: 'dead' },
      { x: 560, y: 980, s: 1.1, t: 'oak' },
      { x: 1320, y: 720, s: 0.95, t: 'willow' },
      { x: 1020, y: 1300, s: 1.3, t: 'oak' },
      { x: 1880, y: 1220, s: 1.25, t: 'pine' },
    ];
    for (const a of anchors) {
      this.trees.push(this._makeTree(a.x, a.y, a.s, a.t, rng));
    }
    // Scattered forest, kept out of the clearing and the ruins.
    let guard = 0;
    while (this.trees.length < 46 && guard++ < 500) {
      const x = range(rng, 80, this.w - 80);
      const y = range(rng, 80, this.h - 80);
      if (Math.hypot(x - 1360, y - 1100) < 330) continue;
      if (Math.hypot(x - 1780, y - 830) < 230) continue;
      if (this._inClearing(x, y)) continue;
      const s = range(rng, 0.72, 1.28);
      this.trees.push(this._makeTree(x, y, s, pick(rng, types), rng));
    }
    for (const t of this.trees) {
      this.colliders.push({ x: t.x, y: t.y, r: 13 * t.scale });
    }
  }

  _makeTree(x, y, scale, type, rng) {
    const seed = Math.floor(rng() * 1e9);
    const r = makeRng(seed);
    const canopy = [];
    const count = type === 'pine' ? 7 : type === 'dead' ? 0 : 6 + Math.floor(r() * 4);
    for (let i = 0; i < count; i++) {
      canopy.push({
        x: range(r, -52, 52) * scale,
        y: range(r, -72, -12) * scale,
        rx: range(r, 22, 54) * scale,
        ry: range(r, 16, 38) * scale,
        tone: r(),
        phase: r() * TAU,
      });
    }
    return {
      x,
      y,
      scale,
      type,
      seed,
      canopy,
      height: (type === 'pine' ? 190 : type === 'dead' ? 160 : 150) * scale,
      trunkW: (type === 'pine' ? 7 : 10) * scale,
      lean: range(r, -0.06, 0.06),
    };
  }

  _placeRocks() {
    const rng = makeRng(this.seed + 23);
    const spots = [
      [1120, 1180, 1.1], [1500, 1160, 0.8], [1660, 980, 1.3], [1230, 920, 0.7],
      [840, 1080, 0.9], [1820, 1260, 1.0], [1040, 1340, 0.6], [1600, 760, 0.85],
    ];
    for (const [x, y, s] of spots) {
      this.rocks.push(this._makeRock(x, y, s, rng));
    }
    for (let i = 0; i < 26; i++) {
      const x = range(rng, 60, this.w - 60);
      const y = range(rng, 60, this.h - 60);
      if (Math.hypot(x - 1360, y - 1100) < 220) continue;
      if (this._inClearing(x, y)) continue;
      this.rocks.push(this._makeRock(x, y, range(rng, 0.45, 1.1), rng));
    }
    for (const r of this.rocks) {
      if (r.size > 12) this.colliders.push({ x: r.x, y: r.y, r: r.size * 0.8 });
    }
  }

  _makeRock(x, y, scale, rng) {
    const n = 7 + Math.floor(rng() * 4);
    const pts = [];
    const size = range(rng, 10, 26) * scale;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const r = size * range(rng, 0.65, 1.15);
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.62 });
    }
    return {
      x, y, size, pts, seed: Math.floor(rng() * 1e9),
      moss: rng() < 0.7,
      tone: rng(),
    };
  }

  _placeMushrooms() {
    const rng = makeRng(this.seed + 37);
    const spots = [
      [1120, 1290, 1.4], [1440, 1240, 0.95], [1580, 940, 0.8],
      [980, 1190, 0.75], [1260, 1010, 0.7], [1860, 1080, 0.9],
      [880, 880, 0.8], [720, 1380, 0.9], [1660, 1340, 0.7],
    ];
    for (const [x, y, s] of spots) {
      this.mushrooms.push(this._makeMushroomCluster(x, y, s, rng));
    }
    for (let i = 0; i < 10; i++) {
      const x = range(rng, 80, this.w - 80);
      const y = range(rng, 80, this.h - 80);
      if (Math.hypot(x - 1360, y - 1100) < 220) continue;
      if (this._inClearing(x, y)) continue;
      this.mushrooms.push(this._makeMushroomCluster(x, y, range(rng, 0.55, 1.0), rng));
    }
  }

  _makeMushroomCluster(x, y, scale, rng) {
    const count = 3 + Math.floor(rng() * 5);
    const caps = [];
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU;
      const d = range(rng, 0, 22) * scale;
      caps.push({
        x: Math.cos(a) * d,
        y: Math.sin(a) * d * 0.5,
        h: range(rng, 7, 18) * scale,
        w: range(rng, 4, 9) * scale,
        lean: range(rng, -0.3, 0.3),
        hue: rng(),
        phase: rng() * TAU,
      });
    }
    return { x, y, scale, caps, seed: Math.floor(rng() * 1e9) };
  }

  _placeResources() {
    const rng = makeRng(this.seed + 53);
    const add = (kind, x, y, amount = 1, s = 1) =>
      this.resources.push({
        kind,
        x,
        y,
        amount,
        scale: s,
        seed: Math.floor(rng() * 1e9),
        taken: false,
      });

    // A tutorial ring around the clearing: each material within a short walk.
    add('ember', 1370, 1120, 2, 1.05);
    add('glowcap', 1246, 1268, 2, 1.0);
    add('moonwood', 1490, 1260, 2, 1.0);
    add('resin', 1680, 1200, 1, 0.9);
    add('glowcap', 1160, 1080, 2, 0.85);

    // West wood, toward the Moss Altar.
    add('moonwood', 900, 1120, 2, 0.9);
    add('ember', 1030, 980, 2, 0.8);
    add('resin', 760, 1080, 2, 0.95);
    add('glowcap', 520, 1000, 2, 0.9);
    add('moonwood', 600, 862, 2, 1.0);
    add('ember', 486, 1226, 2, 0.9);

    // North path, toward the Ridge Stone.
    add('ember', 1500, 700, 2, 0.95);
    add('moonwood', 1722, 646, 2, 1.0);
    add('glowcap', 1330, 640, 2, 0.95);
    add('resin', 1836, 880, 2, 0.9);
    add('ember', 1908, 604, 1, 0.8);

    // South and the ash flats.
    add('ember', 906, 1650, 2, 0.9);
    add('moonwood', 1104, 1604, 2, 1.0);
    add('resin', 1298, 1548, 2, 0.95);
    add('glowcap', 792, 1426, 2, 1.0);
    add('moonwood', 1720, 1470, 2, 0.9);

    // East, on the way to the ruins.
    add('ember', 1968, 1204, 2, 0.9);
    add('moonwood', 2084, 1348, 2, 1.0);
    add('resin', 2180, 1604, 2, 0.9);
    add('glowcap', 1760, 1302, 2, 0.85);
    add('ember', 2246, 1092, 2, 0.9);
    add('resin', 1660, 1640, 1, 0.8);
  }

  _placeAmbient() {
    const rng = makeRng(this.seed + 97);
    this.fireflySpots = [];
    for (let i = 0; i < 64; i++) {
      this.fireflySpots.push({
        x: range(rng, 0, this.w),
        y: range(rng, 0, this.h),
        phase: rng() * TAU,
        speed: range(rng, 0.4, 1.2),
        amp: range(rng, 8, 30),
        hue: rng() < 0.75 ? 'teal' : 'amber',
      });
    }
  }

  // ---------------------------------------------------------------- collision

  collides(x, y, r) {
    if (x < 40 || y < 40 || x > this.w - 40 || y > this.h - 40) return true;
    for (const c of this.colliders) {
      const dx = x - c.x;
      const dy = y - c.y;
      const rr = r + c.r;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- drawing

  drawGround(ctx, cam, w, h) {
    const z = cam.zoom;
    const vw = w / z;
    const vh = h / z;
    const x = clamp(cam.x - vw / 2, 0, this.w);
    const y = clamp(cam.y - vh / 2, 0, this.h);
    const sx = clamp(x - 40, 0, this.w);
    const sy = clamp(y - 40, 0, this.h);
    const sw = clamp(vw + 80, 0, this.w - sx);
    const sh = clamp(vh + 80, 0, this.h - sy);
    if (sw > 0 && sh > 0) ctx.drawImage(this.ground, sx, sy, sw, sh, sx, sy, sw, sh);
  }

  /** Every object's base y, for the depth sort. */
  collectDrawables(out, view) {
    const { x0, y0, x1, y1 } = view;
    const visible = (x, y, m = 160) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;
    for (const t of this.trees) if (visible(t.x, t.y, 240)) out.push({ y: t.y, kind: 'tree', ref: t });
    for (const r of this.rocks) if (visible(r.x, r.y, 80)) out.push({ y: r.y, kind: 'rock', ref: r });
    for (const m of this.mushrooms) if (visible(m.x, m.y, 80)) out.push({ y: m.y, kind: 'mushrooms', ref: m });
    for (const r of this.resources) if (!r.taken && visible(r.x, r.y, 80)) out.push({ y: r.y, kind: 'resource', ref: r });
    for (const s of this.shrineSites) if (visible(s.x, s.y, 200)) out.push({ y: s.y + 16, kind: 'shrine', ref: s });
    if (this.ruins && visible(this.ruins.x, this.ruins.y, 260)) out.push({ y: this.ruins.y + 80, kind: 'ruins', ref: this.ruins });
    return out;
  }

  drawObject(ctx, item, t) {
    switch (item.kind) {
      case 'tree': this._drawTree(ctx, item.ref, t); break;
      case 'rock': this._drawRock(ctx, item.ref); break;
      case 'mushrooms': this._drawMushrooms(ctx, item.ref, t); break;
      case 'resource': this._drawResource(ctx, item.ref, t); break;
      case 'shrine': this._drawShrine(ctx, item.ref, t); break;
      case 'ruins': this._drawRuins(ctx, item.ref, t); break;
    }
  }

  _drawTree(ctx, tree, t) {
    const { x, y, scale, type, seed } = tree;
    const rng = makeRng(seed);
    groundShadow(ctx, x + 6, y + 2, 58 * scale, 18 * scale, 0.5);
    ctx.save();
    ctx.translate(x, y);
    if (type === 'pine') {
      this._drawPine(ctx, tree, t, rng);
    } else if (type === 'dead') {
      this._drawDeadTree(ctx, tree, t, rng);
    } else if (type === 'willow') {
      this._drawWillow(ctx, tree, t, rng);
    } else {
      this._drawOak(ctx, tree, t, rng);
    }
    ctx.restore();
  }

  _trunk(ctx, tree, rng, color = '#4a3926') {
    const s = tree.scale;
    const h = tree.type === 'pine' ? 150 * s : 92 * s;
    const w = tree.trunkW;
    const lean = tree.lean * h;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.bezierCurveTo(-w * 0.8, -h * 0.35, -w * 0.55 + lean, -h * 0.7, -w * 0.4 + lean, -h);
    ctx.lineTo(w * 0.4 + lean, -h);
    ctx.bezierCurveTo(w * 0.55 + lean, -h * 0.7, w * 0.8, -h * 0.35, w, 0);
    ctx.closePath();
    ctx.fill();
    // bark
    ctx.strokeStyle = 'rgba(20,14,9,0.55)';
    ctx.lineWidth = 0.8 * s;
    for (let i = 0; i < 4; i++) {
      const off = -w * 0.5 + (i / 3) * w;
      ctx.beginPath();
      ctx.moveTo(off, -h * 0.08);
      ctx.quadraticCurveTo(off + 2 * s, -h * 0.4, off + lean + (i % 2 ? 2 : -2) * s, -h * 0.9);
      ctx.stroke();
    }
    // roots
    ctx.strokeStyle = color;
    ctx.lineWidth = 3 * s;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.85 + i * 0.12);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * w * 0.4, -2);
      ctx.quadraticCurveTo(Math.cos(a) * w * 1.6, 2, Math.cos(a) * w * 2.4, 4);
      ctx.stroke();
    }
  }

  _drawOak(ctx, tree, t, rng) {
    const s = tree.scale;
    this._trunk(ctx, tree, rng, '#4a3926');
    // branches
    ctx.strokeStyle = '#4a3926';
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (i - 1.5) * 0.6 + tree.lean;
      const len = (52 + i * 8) * s;
      ctx.lineWidth = (4 - i * 0.5) * s;
      ctx.beginPath();
      ctx.moveTo(0, -72 * s);
      ctx.quadraticCurveTo(Math.cos(a) * len * 0.5, -72 * s + Math.sin(a) * len * 0.7, Math.cos(a) * len, -72 * s + Math.sin(a) * len);
      ctx.stroke();
    }
    // canopy: dark base, mid, light, cool rim
    const blobs = tree.canopy;
    const tones = [
      { col: '#182a21', ox: 0, oy: 0, k: 1.0, alpha: 1 },
      { col: '#223d2f', ox: -3, oy: -5, k: 0.9, alpha: 0.95 },
      { col: '#305741', ox: -7, oy: -11, k: 0.72, alpha: 0.8 },
      { col: '#457a54', ox: -12, oy: -16, k: 0.48, alpha: 0.55 },
      { col: '#5c9468', ox: -16, oy: -22, k: 0.28, alpha: 0.3 },
    ];
    for (const tone of tones) {
      ctx.fillStyle = tone.col;
      ctx.globalAlpha = tone.alpha;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        blobPath(ctx, b.x + tone.ox * s, b.y + tone.oy * s, b.rx * tone.k, b.ry * tone.k, 0.18, 10, b.phase + t * 0.05);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // leaf flecks along the canopy edge
    ctx.fillStyle = '#6a9e72';
    for (let i = 0; i < 26; i++) {
      const b = blobs[Math.floor(rng() * blobs.length)];
      const a = rng() * TAU;
      const x = b.x - 8 * s + Math.cos(a) * b.rx * 0.62;
      const y = b.y - 12 * s + Math.sin(a) * b.ry * 0.62;
      ctx.globalAlpha = range(rng, 0.2, 0.55);
      ctx.beginPath();
      ctx.ellipse(x, y, 1.4 * s, 0.8 * s, a, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // warm rim from the lantern side (right/lower)
    ctx.strokeStyle = 'rgba(120,150,90,0.18)';
    ctx.lineWidth = 2 * s;
    for (let i = 0; i < 3; i++) {
      const b = blobs[i * 2 % blobs.length];
      ctx.beginPath();
      ctx.arc(b.x + 2 * s, b.y + 2 * s, Math.min(b.rx, b.ry) * 0.82, -0.2, 1.1);
      ctx.stroke();
    }
  }

  _drawPine(ctx, tree, t, rng) {
    const s = tree.scale;
    this._trunk(ctx, tree, rng, '#2c241a');
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const k = i / (tiers - 1);
      const y = -36 * s - k * 122 * s;
      const w = (56 - k * 34) * s;
      const h = (34 - k * 8) * s;
      const dark = i % 2 === 0 ? '#172820' : '#1c3026';
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(0, y - h);
      const steps = 7;
      for (let j = 0; j <= steps; j++) {
        const u = j / steps;
        const xx = -w + u * w * 2;
        const yy = y + Math.sin(u * Math.PI * 3 + tree.seed) * 4 * s;
        ctx.lineTo(xx * (0.7 + 0.3 * (1 - k)), yy);
      }
      ctx.lineTo(0, y + h * 0.4);
      ctx.closePath();
      ctx.fill();
      // mid and rim
      ctx.fillStyle = '#264434';
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, y - h);
      for (let j = 0; j <= steps; j += 2) {
        const u = j / steps;
        ctx.lineTo((-w + u * w * 2) * 0.72, y + 2 * s);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(60,100,72,0.35)';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(0, y - h * 0.8);
      ctx.lineTo(-w * 0.55, y + 2 * s);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(20,32,26,0.8)';
      ctx.beginPath();
      ctx.moveTo(0, y - h * 0.8);
      ctx.lineTo(w * 0.55, y + 2 * s);
      ctx.stroke();
    }
    // a few needle clumps
    ctx.fillStyle = '#356044';
    for (let i = 0; i < 16; i++) {
      const y = -range(rng, 38, 155) * s;
      const side = rng() < 0.5 ? -1 : 1;
      const x = side * range(rng, 18, 46) * s;
      ctx.globalAlpha = range(rng, 0.25, 0.6);
      ctx.beginPath();
      ctx.ellipse(x, y, range(rng, 2, 6) * s, range(rng, 1, 2.5) * s, range(rng, -0.6, 0.6), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawDeadTree(ctx, tree, t, rng) {
    const s = tree.scale;
    const h = 132 * s;
    ctx.strokeStyle = '#5a5044';
    ctx.lineCap = 'round';
    ctx.lineWidth = 8 * s;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-4 * s, -40 * s, 6 * s, -90 * s, -2 * s, -h);
    ctx.stroke();
    ctx.lineWidth = 4 * s;
    const branches = [
      [-2, -h * 0.78, -44, -h * 0.92, -62, -h * 1.04],
      [0, -h * 0.9, 34, -h * 1.02, 54, -h * 1.12],
      [-1, -h * 0.62, 38, -h * 0.76, 58, -h * 0.8],
      [-3, -h * 0.55, -34, -h * 0.64, -48, -h * 0.78],
    ];
    for (const b of branches) {
      ctx.beginPath();
      ctx.moveTo(b[0] * s, b[1]);
      ctx.quadraticCurveTo(b[2] * s, b[3], b[4] * s, b[4] * 0 + b[5]);
      ctx.stroke();
    }
    // smaller twigs
    ctx.lineWidth = 1.4 * s;
    ctx.strokeStyle = '#6e6456';
    for (let i = 0; i < 14; i++) {
      const bx = range(rng, -58, 58) * s;
      const by = -range(rng, 80, 160) * s;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + range(rng, -16, 16) * s, by + range(rng, -18, -4) * s);
      ctx.stroke();
    }
    // moss at the base
    ctx.fillStyle = 'rgba(52,86,60,0.55)';
    for (let i = 0; i < 5; i++) {
      blobPath(ctx, range(rng, -16, 16) * s, range(rng, -6, 4) * s, range(rng, 4, 11) * s, range(rng, 2, 5) * s, 0.2, 8, rng() * TAU);
      ctx.fill();
    }
  }

  _drawWillow(ctx, tree, t, rng) {
    const s = tree.scale;
    this._trunk(ctx, tree, rng, '#4a3926');
    const blobs = tree.canopy;
    ctx.fillStyle = '#1a2e24';
    for (const b of blobs) {
      blobPath(ctx, b.x, b.y - 18 * s, b.rx * 1.1, b.ry * 0.9, 0.2, 10, b.phase);
      ctx.fill();
    }
    ctx.fillStyle = '#2b4a36';
    for (const b of blobs) {
      blobPath(ctx, b.x - 6 * s, b.y - 26 * s, b.rx * 0.78, b.ry * 0.62, 0.2, 10, b.phase + 1);
      ctx.fill();
    }
    ctx.fillStyle = '#417a50';
    for (let i = 0; i < 30; i++) {
      const b = blobs[Math.floor(rng() * blobs.length)];
      const x = b.x - 8 * s + range(rng, -b.rx, b.rx) * 0.6;
      const y = b.y - 30 * s + range(rng, -b.ry, b.ry) * 0.4;
      ctx.globalAlpha = range(rng, 0.2, 0.5);
      ctx.beginPath();
      ctx.ellipse(x, y, range(rng, 1.4, 3.4) * s, range(rng, 0.8, 1.5) * s, range(rng, -0.8, 0.8), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // hanging strands
    for (let i = 0; i < 22; i++) {
      const x = range(rng, -64, 64) * s;
      const y = range(rng, -110, -58) * s;
      const len = range(rng, 14, 58) * s;
      ctx.strokeStyle = `rgba(52,92,62,${range(rng, 0.25, 0.6)})`;
      ctx.lineWidth = range(rng, 0.7, 1.4) * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + range(rng, -6, 6) * s, y + len * 0.6, x + range(rng, -3, 3) * s, y + len);
      ctx.stroke();
    }
  }

  _drawRock(ctx, rock) {
    const { x, y, size, pts } = rock;
    groundShadow(ctx, x + 2, y + 1, size * 1.05, size * 0.3, 0.5);
    ctx.save();
    ctx.translate(x, y);
    const g = ctx.createLinearGradient(-size, -size, size, size);
    g.addColorStop(0, '#5e6e66');
    g.addColorStop(0.45, '#46564f');
    g.addColorStop(1, '#2c3a35');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
    // facets
    ctx.strokeStyle = 'rgba(10,14,13,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const p = pts[i * 2 % pts.length];
      ctx.beginPath();
      ctx.moveTo(p.x * 0.2, p.y * 0.2);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    // top highlight
    ctx.fillStyle = 'rgba(150,165,150,0.30)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x * 0.5, pts[0].y * 0.5);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x * 0.7, pts[i].y * 0.7);
    ctx.closePath();
    ctx.fill();
    if (rock.moss) {
      ctx.fillStyle = 'rgba(48,82,56,0.65)';
      blobPath(ctx, -size * 0.2, -size * 0.28, size * 0.45, size * 0.18, 0.24, 8, rock.seed);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawMushrooms(ctx, cluster, t) {
    const { x, y, scale, caps } = cluster;
    // Ground light.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, x, y - 4, 42 * scale, '70,220,205', 0.16, '160,255,240');
    ctx.restore();
    groundShadow(ctx, x, y + 1, 20 * scale, 7 * scale, 0.35);
    ctx.save();
    ctx.translate(x, y);
    for (const cap of caps) {
      const sway = Math.sin(t * 1.2 + cap.phase) * 0.8 * scale;
      const cx = cap.x + sway;
      const cy = cap.y;
      const topY = cy - cap.h;
      // stem
      ctx.strokeStyle = '#7f8f7f';
      ctx.lineWidth = 1.6 * scale;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(cx + cap.lean * 6 * scale, cy - cap.h * 0.5, cx + cap.lean * 4 * scale, topY + 1 * scale);
      ctx.stroke();
      // cap underside
      ctx.fillStyle = '#2a4a45';
      ctx.beginPath();
      ctx.ellipse(cx + cap.lean * 4 * scale, topY + 1.5 * scale, cap.w * 1.05, cap.w * 0.34, 0, 0, TAU);
      ctx.fill();
      // cap
      const hue = cap.hue;
      const colA = hue < 0.7 ? '#5fe0d0' : '#9a6de0';
      const colB = hue < 0.7 ? '#2f9f98' : '#5a3a9a';
      const g = ctx.createRadialGradient(cx + cap.lean * 4 * scale - cap.w * 0.3, topY - cap.w * 0.35, 0, cx + cap.lean * 4 * scale, topY, cap.w * 1.2);
      g.addColorStop(0, colA);
      g.addColorStop(0.55, colB);
      g.addColorStop(1, '#173430');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx + cap.lean * 4 * scale, topY, cap.w, cap.w * 0.72, 0, Math.PI, TAU);
      ctx.closePath();
      ctx.fill();
      // spots
      ctx.fillStyle = 'rgba(200,255,245,0.55)';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + cap.phase;
        ctx.beginPath();
        ctx.arc(cx + cap.lean * 4 * scale + Math.cos(a) * cap.w * 0.45, topY - Math.sin(a) * cap.w * 0.25 - 1, 0.7 * scale, 0, TAU);
        ctx.fill();
      }
      // glow rim
      ctx.strokeStyle = 'rgba(140,255,235,0.35)';
      ctx.lineWidth = 0.8 * scale;
      ctx.beginPath();
      ctx.ellipse(cx + cap.lean * 4 * scale, topY, cap.w * 0.96, cap.w * 0.68, 0, Math.PI, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawResource(ctx, res, t) {
    const { x, y, scale } = res;
    if (res.kind === 'ember') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialGlow(ctx, x, y - 8 * scale, 46 * scale, '255,140,50', 0.28, '255,230,170');
      ctx.restore();
      groundShadow(ctx, x, y + 1, 16 * scale, 6 * scale, 0.35);
      ctx.save();
      ctx.translate(x, y);
      const rng = makeRng(res.seed);
      const shards = [
        [-8, 0, -5, -16, 0, -7],
        [0, 0, 2, -26, 6, -4],
        [7, 0, 12, -18, 14, -3],
        [-3, 0, -1, -12, 3, -4],
      ];
      for (const s of shards) {
        const h = s[3] * scale;
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#ffcf7a');
        g.addColorStop(0.4, '#ff8a32');
        g.addColorStop(1, '#a83c16');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(s[0] * scale, -1);
        ctx.lineTo(s[1] * scale + (rng() - 0.5) * 2, h);
        ctx.lineTo(s[2] * scale, -2);
        ctx.lineTo(s[4] * scale, s[5] * scale);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,210,140,0.65)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(s[0] * scale, -1);
        ctx.lineTo(s[1] * scale, h);
        ctx.stroke();
      }
      // sparks
      ctx.fillStyle = 'rgba(255,230,180,0.9)';
      for (let i = 0; i < 4; i++) {
        const a = t * 1.4 + i * 1.7;
        ctx.beginPath();
        ctx.arc(Math.sin(a) * 10 * scale, -14 * scale - (i % 3) * 5 * scale + Math.cos(a * 1.3) * 3, 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    } else if (res.kind === 'moonwood') {
      groundShadow(ctx, x, y + 1, 20 * scale, 7 * scale, 0.4);
      ctx.save();
      ctx.translate(x, y);
      const rng = makeRng(res.seed);
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * 9 * scale;
        const oy = -i * 4 * scale;
        const len = (30 + i * 5) * scale;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(-0.18 + i * 0.16);
        ctx.fillStyle = '#4a3a26';
        ctx.beginPath();
        ctx.roundRect(-len / 2, -5 * scale, len, 10 * scale, 4 * scale);
        ctx.fill();
        // bark
        ctx.strokeStyle = 'rgba(20,14,9,0.5)';
        ctx.lineWidth = 0.9;
        for (let j = 0; j < 4; j++) {
          ctx.beginPath();
          ctx.moveTo(-len / 2 + 4, -3 * scale + j * 2 * scale);
          ctx.lineTo(len / 2 - 6, -3 * scale + j * 2 * scale + (rng() - 0.5) * 2);
          ctx.stroke();
        }
        // cut end
        ctx.fillStyle = '#8a6a44';
        ctx.beginPath();
        ctx.ellipse(len / 2 - 1, 0, 2.2 * scale, 5 * scale, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,42,24,0.7)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.ellipse(len / 2 - 1, 0, 1.2 * scale, 3 * scale, 0, 0, TAU);
        ctx.stroke();
        // teal moss
        ctx.fillStyle = 'rgba(70,140,120,0.35)';
        ctx.beginPath();
        ctx.ellipse(-len * 0.2, -4 * scale, len * 0.22, 2 * scale, 0.1, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (res.kind === 'glowcap') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialGlow(ctx, x, y - 12 * scale, 40 * scale, '90,235,215', 0.24, '210,255,245');
      ctx.restore();
      groundShadow(ctx, x, y + 1, 20 * scale, 7 * scale, 0.3);
      ctx.save();
      ctx.translate(x, y);
      const rng = makeRng(res.seed);
      const caps = [
        { x: 0, y: 0, h: 20, w: 12 },
        { x: -11, y: 3, h: 13, w: 8 },
        { x: 10, y: 2, h: 15, w: 9 },
      ];
      for (const c of caps) {
        const cx = c.x * scale;
        const h = c.h * scale;
        // Stem.
        const sg = ctx.createLinearGradient(cx, -h, cx, 0);
        sg.addColorStop(0, '#cfe6d6');
        sg.addColorStop(1, '#6d8a7a');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(cx - 2.2 * scale, 0);
        ctx.quadraticCurveTo(cx - 1.4 * scale, -h * 0.6, cx - 1.0 * scale, -h);
        ctx.lineTo(cx + 1.4 * scale, -h);
        ctx.quadraticCurveTo(cx + 2.0 * scale, -h * 0.55, cx + 2.6 * scale, 0);
        ctx.closePath();
        ctx.fill();
        // Cap.
        const w = c.w * scale;
        const cg = ctx.createLinearGradient(cx, -h - w * 0.5, cx, -h + 2);
        cg.addColorStop(0, '#b8fff0');
        cg.addColorStop(0.45, '#59d9c2');
        cg.addColorStop(1, '#2b7d78');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cx, -h, w, w * 0.55, 0, Math.PI, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(230,255,250,0.75)';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(cx - w * 0.5 + rng() * w, -h - w * 0.1 - rng() * w * 0.3, 0.8 * scale, 0, TAU);
          ctx.fill();
        }
      }
      // Drifting spores.
      ctx.fillStyle = 'rgba(190,255,240,0.8)';
      for (let i = 0; i < 3; i++) {
        const a = t * 1.1 + i * 2.1;
        ctx.beginPath();
        ctx.arc(Math.sin(a) * 12 * scale, -18 * scale - (i % 2) * 7 * scale + Math.cos(a) * 3, 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    } else {
      groundShadow(ctx, x, y + 1, 18 * scale, 6 * scale, 0.4);
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#2c2118';
      ctx.beginPath();
      ctx.ellipse(0, -6 * scale, 14 * scale, 8 * scale, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3a2b1c';
      ctx.beginPath();
      ctx.ellipse(0, -8 * scale, 11 * scale, 6 * scale, 0, 0, TAU);
      ctx.fill();
      // amber blobs
      const g = ctx.createRadialGradient(-2, -11 * scale, 0, 0, -10 * scale, 12 * scale);
      g.addColorStop(0, '#ffe2a0');
      g.addColorStop(0.35, '#ffb347');
      g.addColorStop(0.8, '#b85e1e');
      g.addColorStop(1, '#5a2c0e');
      ctx.fillStyle = g;
      blobPath(ctx, 0, -10 * scale, 8 * scale, 5 * scale, 0.22, 9, res.seed);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,245,210,0.85)';
      ctx.beginPath();
      ctx.ellipse(-2.5 * scale, -12 * scale, 2 * scale, 1.2 * scale, -0.4, 0, TAU);
      ctx.fill();
      // drip
      ctx.fillStyle = '#d98430';
      ctx.beginPath();
      ctx.moveTo(4 * scale, -8 * scale);
      ctx.quadraticCurveTo(5 * scale, -2 * scale, 4 * scale, 0);
      ctx.quadraticCurveTo(3 * scale, -2 * scale, 3 * scale, -8 * scale);
      ctx.fill();
      ctx.restore();
    }
  }

  /** A beacon site: stone dais, two flanking pillars, a bowl waiting for fire. */
  _drawShrine(ctx, site, t) {
    const { x, y } = site;
    const rng = makeRng(site.seed);
    const lit = site.burn;
    ctx.save();
    groundShadow(ctx, x + 3, y + 6, 82, 24, 0.55);

    // ---- back pillars
    for (const side of [-1, 1]) {
      const px = x + side * 52;
      const py = y - 8;
      ctx.save();
      ctx.translate(px, py);
      groundShadow(ctx, 2, 2, 18, 7, 0.45);
      const g = ctx.createLinearGradient(-10, 0, 10, 0);
      g.addColorStop(0, '#2b3a35');
      g.addColorStop(0.42, '#4c615902');
      g.addColorStop(0.44, '#54695f');
      g.addColorStop(0.8, '#33443d');
      g.addColorStop(1, '#1e2b26');
      ctx.fillStyle = g;
      const h = side < 0 ? 58 : 48;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(-7, -h);
      ctx.lineTo(2, -h - 5);
      ctx.lineTo(8, -h + 3);
      ctx.lineTo(7, 0);
      ctx.closePath();
      ctx.fill();
      // Capital and crack.
      ctx.fillStyle = '#5f746a';
      ctx.beginPath();
      ctx.roundRect(-10, -h - 4, 20, 5, 1.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,26,22,0.6)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-3, -h + 8);
      ctx.lineTo(1, -h * 0.55);
      ctx.lineTo(-2, -h * 0.3);
      ctx.stroke();
      // Carved rune, cold teal.
      ctx.strokeStyle = `rgba(86,196,180,${0.22 + lit * 0.5})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-2, -h * 0.62);
      ctx.lineTo(3, -h * 0.56);
      ctx.lineTo(0, -h * 0.5);
      ctx.lineTo(4, -h * 0.44);
      ctx.stroke();
      // Moss.
      ctx.fillStyle = 'rgba(74,124,84,0.4)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(-6 + rng() * 12, -h * rng() * 0.5, 4 + rng() * 3, 2, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // ---- dais
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#233029';
    ctx.beginPath();
    ctx.ellipse(0, 8, 78, 27, 0, 0, TAU);
    ctx.fill();
    const stone = ctx.createLinearGradient(0, -20, 0, 30);
    stone.addColorStop(0, '#556b60');
    stone.addColorStop(0.5, '#42554c');
    stone.addColorStop(1, '#2a3933');
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 24, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4d625a';
    ctx.beginPath();
    ctx.ellipse(0, -5, 68, 20, 0, 0, TAU);
    ctx.fill();
    // Carved rings.
    for (const rr of [58, 40]) {
      ctx.strokeStyle = `rgba(120,160,146,0.28)`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, -5, rr, rr * 0.29, 0, 0, TAU);
      ctx.stroke();
    }
    // Rune ticks around the outer ring.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const cx = Math.cos(a) * 58;
      const cy = -5 + Math.sin(a) * 17;
      ctx.strokeStyle = lit > 0.05
        ? `rgba(255,206,124,${0.25 + lit * 0.6})`
        : 'rgba(96,132,120,0.22)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx * 0.93, -5 + (cy + 5) * 0.93);
      ctx.lineTo(cx, cy);
      if (i % 3 === 0) ctx.lineTo(cx * 0.9, cy + 5);
      ctx.stroke();
    }
    // Crack ember: a hairline that glows once the site wakes.
    if (lit > 0.05) {
      ctx.strokeStyle = `rgba(255,150,70,${lit * 0.5})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-42, 2);
      ctx.lineTo(-16, -4);
      ctx.lineTo(-4, 2);
      ctx.lineTo(22, -6);
      ctx.stroke();
    }
    ctx.restore();

    // ---- pedestal + bowl
    ctx.save();
    ctx.translate(x, y - 4);
    ctx.fillStyle = '#2f3d36';
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(-9, -20);
    ctx.lineTo(9, -20);
    ctx.lineTo(13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a5d54';
    ctx.beginPath();
    ctx.ellipse(0, -20, 14, 5, 0, 0, TAU);
    ctx.fill();
    // Bowl.
    ctx.fillStyle = '#3c4d45';
    ctx.beginPath();
    ctx.moveTo(-15, -22);
    ctx.quadraticCurveTo(0, -10, 15, -22);
    ctx.quadraticCurveTo(12, -30, 0, -30);
    ctx.quadraticCurveTo(-12, -30, -15, -22);
    ctx.fill();
    ctx.fillStyle = lit > 0.05 ? '#180e08' : '#241a12';
    ctx.beginPath();
    ctx.ellipse(0, -25, 11, 3.6, 0, 0, TAU);
    ctx.fill();
    // Crust of old resin in the bowl.
    ctx.fillStyle = `rgba(150,86,38,${0.5 - lit * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(0, -24.5, 7, 2.2, 0, 0, TAU);
    ctx.fill();

    if (lit > 0.02) {
      // Flame: layered, flickering, taller than the bowl.
      const fl = 0.82 + 0.12 * Math.sin(t * 6.7) + 0.06 * Math.sin(t * 11.3 + 2);
      ctx.globalCompositeOperation = 'lighter';
      radialGlow(ctx, 0, -34, 50 * lit, '255,168,80', 0.24 * lit, '255,240,200');
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(t * (2.4 + i) + i * 2) * (1.2 + i * 0.8);
        const hh = (18 + i * 7) * lit * fl;
        ctx.fillStyle = `rgba(${255 - i * 10},${150 + i * 32},${70 + i * 40},${(0.5 - i * 0.13) * lit})`;
        ctx.beginPath();
        ctx.moveTo(-5 + i, -28);
        ctx.quadraticCurveTo(-6 + sway, -28 - hh * 0.6, sway * 0.6, -28 - hh);
        ctx.quadraticCurveTo(6 + sway, -28 - hh * 0.55, 5 - i, -28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = `rgba(255,250,224,${0.85 * lit})`;
      ctx.beginPath();
      ctx.ellipse(0, -32, 2.4 * lit, 5.4 * lit * fl, 0, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';

      // A shaft of warm light above the bowl.
      const shaft = ctx.createLinearGradient(0, -34, 0, -34 - 230 * lit);
      shaft.addColorStop(0, `rgba(255,190,110,${0.16 * lit})`);
      shaft.addColorStop(0.5, `rgba(255,180,100,${0.07 * lit})`);
      shaft.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = shaft;
      ctx.beginPath();
      ctx.moveTo(-9, -34);
      ctx.lineTo(-30, -34 - 230 * lit);
      ctx.lineTo(30, -34 - 230 * lit);
      ctx.lineTo(9, -34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  _drawRuins(ctx, ruins, t) {
    const { x, y } = ruins;
    const rng = makeRng(ruins.seed);
    // Ground shadow and a worn stone floor.
    groundShadow(ctx, x, y + 32, 190, 54, 0.45);
    ctx.save();
    // rune circle
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(80,220,205,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y + 32, 104, 32, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    for (const rune of ruins.runes) {
      const rx = x + Math.cos(rune.a) * rune.r;
      const ry = y + Math.sin(rune.a) * rune.r * 0.32 + 32;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(rune.a);
      ctx.strokeStyle = 'rgba(100,230,215,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (rune.glyph === 0) {
        ctx.moveTo(-3, -4); ctx.lineTo(0, 4); ctx.lineTo(3, -4);
      } else if (rune.glyph === 1) {
        ctx.arc(0, 0, 3, 0, TAU);
      } else if (rune.glyph === 2) {
        ctx.moveTo(-3, 3); ctx.lineTo(0, -4); ctx.lineTo(3, 3);
        ctx.moveTo(-1.5, 0); ctx.lineTo(1.5, 0);
      } else {
        ctx.moveTo(-3, -3); ctx.lineTo(3, -3); ctx.lineTo(-3, 3); ctx.lineTo(3, 3);
      }
      ctx.stroke();
      ctx.restore();
    }
    // rubble
    for (const r of ruins.rubble) {
      ctx.fillStyle = r.tone;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.6, r.a, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,11,0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    // pillars, drawn back to front by y
    const sorted = ruins.pillars.slice().sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      this._drawPillar(ctx, p, rng, t);
    }
    ctx.restore();
  }

  _drawPillar(ctx, p, rng, t) {
    const left = p.x - 0;
    const top = p.y - p.h;
    ctx.save();
    ctx.translate(0, 0);
    // shadow
    ctx.fillStyle = 'rgba(4,8,7,0.4)';
    ctx.beginPath();
    ctx.ellipse(left + 2, p.y + 2, p.w * 1.3, p.w * 0.4, 0, 0, TAU);
    ctx.fill();
    // base
    ctx.fillStyle = '#28332f';
    ctx.fillRect(left - p.w * 0.9, p.y - 6, p.w * 1.8, 8);
    // shaft
    const g = ctx.createLinearGradient(left - p.w, 0, left + p.w, 0);
    g.addColorStop(0, '#56665e');
    g.addColorStop(0.45, '#44534c');
    g.addColorStop(0.7, '#38453f');
    g.addColorStop(1, '#283330');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(left - p.w * 0.6, p.y - 4);
    ctx.lineTo(left - p.w * 0.45, top + (p.broken ? 4 : 0));
    if (p.broken) {
      ctx.lineTo(left - p.w * 0.1, top + 10);
      ctx.lineTo(left + p.w * 0.2, top + 2);
      ctx.lineTo(left + p.w * 0.45, top + 12);
    } else {
      ctx.lineTo(left + p.w * 0.45, top);
      ctx.lineTo(left + p.w * 0.6, top);
    }
    ctx.lineTo(left + p.w * 0.6, p.y - 4);
    ctx.closePath();
    ctx.fill();
    // fluting
    ctx.strokeStyle = 'rgba(10,16,14,0.45)';
    ctx.lineWidth = 1;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(left + i * p.w * 0.3, p.y - 8);
      ctx.lineTo(left + i * p.w * 0.25, top + 6);
      ctx.stroke();
    }
    // capital
    if (!p.broken) {
      ctx.fillStyle = '#3c4943';
      ctx.fillRect(left - p.w * 0.85, top - 8, p.w * 1.7, 9);
      ctx.fillStyle = '#4c5a53';
      ctx.fillRect(left - p.w * 0.7, top - 10, p.w * 1.4, 3);
    }
    // moss
    ctx.fillStyle = 'rgba(52,90,62,0.5)';
    for (let i = 0; i < 4; i++) {
      blobPath(ctx, left + range(rng, -p.w * 0.5, p.w * 0.5), p.y - range(rng, 6, p.h * 0.6), range(rng, 3, 8), range(rng, 2, 5), 0.25, 8, rng() * TAU);
      ctx.fill();
    }
    // carved runes
    ctx.strokeStyle = 'rgba(90,220,205,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const ry = p.y - 20 - i * 16;
      ctx.beginPath();
      ctx.moveTo(left - 3, ry);
      ctx.lineTo(left + 3, ry - 4);
      ctx.lineTo(left - 2, ry - 8);
      ctx.stroke();
    }
    ctx.restore();
  }
}
