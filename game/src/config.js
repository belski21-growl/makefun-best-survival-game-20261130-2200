// EMBERFALL: shared constants, palette and small math helpers.
// The palette is the art direction in one place: cold twilight greens and blues,
// with warm amber reserved for light, embers and the Hollow's antlers.

export const TAU = Math.PI * 2;

export const WORLD = {
  width: 2400,
  height: 1800,
  seed: 20261201,
};

export const VIEW = {
  scale: 1.35,
  minScale: 0.85,
  maxScale: 1.6,
};

export const PALETTE = {
  void: '#060a0f',
  night: '#0a1118',
  deep: '#0e1a22',
  ground0: '#1e3329',
  ground1: '#264436',
  ground2: '#2e4f3f',
  ground3: '#3a5f4b',
  moss: '#3f6b50',
  mossLight: '#548a68',
  path: '#4a4636',
  pathLight: '#625c46',
  pathDark: '#302d22',
  leaf: '#4a3f2a',
  stone: '#4a5a55',
  stoneLight: '#6e8078',
  stoneDark: '#2c3a36',
  stoneMoss: '#44624c',
  teal: '#6fe0d0',
  tealBright: '#aaf8e8',
  tealDim: '#3a8a82',
  tealDeep: '#1a4a46',
  amber: '#ffbf5e',
  amberBright: '#ffe8b0',
  amberCore: '#fff8e2',
  amberDeep: '#e07a30',
  ember: '#ff8a3a',
  cream: '#f7efdd',
  creamDim: '#d6cab0',
  skin: '#d6a87e',
  skinLight: '#f0cfa8',
  skinShadow: '#9a6a4c',
  skinDeep: '#6e4834',
  cloak: '#28483f',
  cloakLight: '#3c6a58',
  cloakDark: '#16291f',
  cloakEdge: '#5f8670',
  leather: '#5a4230',
  leatherLight: '#806048',
  leatherDark: '#34251a',
  metal: '#8a897d',
  metalLight: '#c8c6b6',
  metalDark: '#45453e',
  wood: '#6a5338',
  woodLight: '#8a6b4a',
  woodDark: '#3a2b1c',
  hollowBody: '#211830',
  hollowMid: '#2e2142',
  hollowLight: '#453463',
  hollowRim: '#7a58a0',
  hollowWisp: '#9a72c8',
  eye: '#ff9a3c',
  eyeCore: '#fff0c8',
  red: '#d9534f',
  gold: '#d4b26a',
  goldDim: '#8a6f3e',
};

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const smoothstep = (t) => t * t * (3 - 2 * t);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const dist2 = (ax, ay, bx, by) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
};

/** A soft elliptical shadow, used under every grounded object. */
export function groundShadow(ctx, x, y, rx, ry, alpha = 0.45, color = '0,0,0') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(0.55, `rgba(${color},${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / Math.max(rx, ry));
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(rx, ry), 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

/** A radial glow that adds light without a hard edge. */
export function radialGlow(ctx, x, y, r, rgb, alpha = 1, inner = '255,255,255') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${inner},${0.95 * alpha})`);
  g.addColorStop(0.18, `rgba(${rgb},${0.65 * alpha})`);
  g.addColorStop(0.55, `rgba(${rgb},${0.18 * alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** A rounded organic blob path: used for canopies, moss, cloaks and spectral mass. */
export function blobPath(ctx, cx, cy, rx, ry, wobble = 0.16, points = 12, phase = 0) {
  ctx.beginPath();
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * TAU;
    const w = 1 + Math.sin(a * 3 + phase) * wobble + Math.cos(a * 5 - phase * 0.7) * wobble * 0.5;
    const x = cx + Math.cos(a) * rx * w;
    const y = cy + Math.sin(a) * ry * w;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** A quadratic feather/leaf shape. */
export function leafPath(ctx, cx, cy, len, wid, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
  ctx.closePath();
  ctx.restore();
}
