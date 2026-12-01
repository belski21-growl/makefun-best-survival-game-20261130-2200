// Screen-space lighting: a dark ambient veil with soft holes punched by every
// light, then warm and cool blooms added on top. The world stays readable because
// the lantern's falloff is gradual, never a hard circle.
//
// Coordinate contract: every helper here works in CSS pixels, exactly like
// Camera.worldToScreen and the rest of the renderer. The backing canvas is
// allocated at device resolution (w*dpr x h*dpr) and every draw sets the
// transform to (dpr, 0, 0, dpr, 0, 0), so lighting lands on the same pixels as
// the world at any pixel ratio and never leaves an uncovered rectangle.

import { PALETTE, TAU, clamp } from './config.js';

export class Lighting {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.fogPhase = 0;
  }

  _resize(w, h, dpr) {
    if (this.w !== w || this.h !== h || this.dpr !== dpr) {
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      this.canvas.width = Math.max(1, Math.round(w * dpr));
      this.canvas.height = Math.max(1, Math.round(h * dpr));
      this.canvasCssW = w;
      this.canvasCssH = h;
    }
  }

  /**
   * lights: [{ x, y, r, strength, warm, color }] in world coordinates.
   * ambient: 0 (bright dusk) .. 1 (deep night).
   * dpr: device pixel ratio; all maths stay in CSS pixels.
   */
  draw(ctx, w, h, cam, lights, ambient, t, dpr = 1) {
    this._resize(w, h, dpr);
    const lc = this.ctx;
    lc.setTransform(dpr, 0, 0, dpr, 0, 0);
    lc.clearRect(0, 0, w, h);

    // Ambient veil: cold, blue-violet, kept light enough that the world reads.
    const darkness = 0.14 + ambient * 0.72;
    const base = lc.createRadialGradient(w * 0.5, h * 0.42, h * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    base.addColorStop(0, `rgba(7,13,20,${darkness * 0.72})`);
    base.addColorStop(0.55, `rgba(5,10,17,${darkness})`);
    base.addColorStop(1, `rgba(3,6,11,${Math.min(0.85, darkness + 0.10)})`);
    lc.fillStyle = base;
    lc.fillRect(0, 0, w, h);

    // Punch soft holes for each light.
    lc.globalCompositeOperation = 'destination-out';
    for (const light of lights) {
      const p = cam.worldToScreen(light.x, light.y, w, h);
      const r = light.r * cam.zoom;
      if (p.x < -r || p.y < -r || p.x > w + r || p.y > h + r) continue;
      const g = lc.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      const s = clamp(light.strength, 0, 1);
      g.addColorStop(0, `rgba(0,0,0,${0.95 * s})`);
      g.addColorStop(0.18, `rgba(0,0,0,${0.82 * s})`);
      g.addColorStop(0.42, `rgba(0,0,0,${0.52 * s})`);
      g.addColorStop(0.7, `rgba(0,0,0,${0.2 * s})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath();
      lc.arc(p.x, p.y, r, 0, TAU);
      lc.fill();
    }
    lc.globalCompositeOperation = 'source-over';

    // Composite the veil in CSS-pixel space, so it covers the whole frame even
    // when the backing store is 2x. The source is device-sized, hence the
    // explicit destination size.
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.canvas, 0, 0, this.canvas.width, this.canvas.height, 0, 0, w, h);

    // A faint moon-wash lifts the deepest shadows without flattening the scene.
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(22,34,36,0.10)';
    ctx.fillRect(0, 0, w, h);

    // Additive blooms: warm amber for fire, cool teal for glowcaps.
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const p = cam.worldToScreen(light.x, light.y, w, h);
      const r = light.r * cam.zoom;
      if (p.x < -r || p.y < -r || p.x > w + r || p.y > h + r) continue;
      const color = light.color ?? (light.warm ? '255,170,70' : '80,220,205');
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      const a = (light.warm ? 0.17 : 0.12) * clamp(light.strength, 0, 1) * (light.bloom ?? 1);
      g.addColorStop(0, `rgba(${color},${a * 1.4})`);
      g.addColorStop(0.35, `rgba(${color},${a * 0.6})`);
      g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';

    // Vignette and a thin blue edge.
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(2,5,9,0)');
    vg.addColorStop(0.72, 'rgba(2,5,9,0.08)');
    vg.addColorStop(1, 'rgba(2,5,9,0.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /** Night and dawn colour washes. Screen space, drawn over the light veil. */
  drawTint(ctx, w, h, run, t, dpr = 1) {
    if (!run) return;
    if (run.phase === 'night') {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'multiply';
      const a = 0.30 + Math.sin(t * 0.3) * 0.02;
      ctx.fillStyle = `rgba(10,16,44,${a})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      // A cool moonlight gradient from the upper left.
      const g = ctx.createLinearGradient(0, 0, w * 0.7, h);
      g.addColorStop(0, 'rgba(120,160,220,0.10)');
      g.addColorStop(0.6, 'rgba(70,100,160,0.03)');
      g.addColorStop(1, 'rgba(30,40,80,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } else if (run.phase === 'dawn') {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,186,120,0.16)');
      g.addColorStop(0.55, 'rgba(255,150,90,0.05)');
      g.addColorStop(1, 'rgba(120,80,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  /** A few slow, low-contrast fog bands, drawn in screen space. When the Hollow
   *  is close, extra banks gather around it; a hole at its centre keeps the
   *  body black so only the eyes and crown burn through. */
  drawFog(ctx, w, h, t, dpr = 1, presence = 0, focus = null) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i++) {
      const y = h * (0.3 + i * 0.18) + Math.sin(t * 0.07 + i * 2) * 12;
      const x = ((t * (5 + i * 2) + i * 300) % (w + 500)) - 250;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 320 + i * 80);
      g.addColorStop(0, `rgba(40,72,78,${0.045 + i * 0.01})`);
      g.addColorStop(0.5, `rgba(30,58,64,${0.025 + i * 0.008})`);
      g.addColorStop(1, 'rgba(20,40,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, 360 + i * 80, 90 + i * 20, 0, 0, TAU);
      ctx.fill();
    }

    if (presence > 0.02 && focus) {
      const z = focus.zoom || 1;
      for (let i = 0; i < 3; i++) {
        const wobX = Math.sin(t * 0.5 + i * 2.1) * 14 * z;
        const wobY = Math.cos(t * 0.42 + i * 1.4) * 9 * z;
        const r = (150 + i * 52) * z;
        const g = ctx.createRadialGradient(focus.x + wobX, focus.y + wobY, 0, focus.x + wobX, focus.y + wobY, r);
        g.addColorStop(0, 'rgba(58,74,84,0)');
        g.addColorStop(0.40, 'rgba(58,74,84,0)');
        g.addColorStop(0.62, `rgba(62,80,92,${0.15 * presence})`);
        g.addColorStop(0.82, `rgba(54,70,82,${0.09 * presence})`);
        g.addColorStop(1, 'rgba(40,56,70,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(focus.x + wobX, focus.y + wobY, r * 1.12, r * 0.78, 0.12 * i, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
