// The Lantern Keeper: a layered, hand-drawn survivor built from vector shapes.
// The figure is drawn in a three-quarter view that keeps the face readable while
// the body leans and the cloak and lantern answer movement.

import { PALETTE, TAU, clamp, lerp, groundShadow, radialGlow } from './config.js';

const P = PALETTE;

export class Keeper {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.speed = 112;
    this.facing = 0.6;
    this.walkPhase = 0;
    this.moving = false;
    this.scale = 1.25;
    this.health = 82;
    this.maxHealth = 100;
    this.hunger = 64;
    this.maxHunger = 100;
    this.lantern = 76;
    this.maxLantern = 100;
    this.flash = 0;
    this.bob = 0;
    this.lean = 0;
    this.time = 0;
    this.blink = 0;
    this.nextBlink = 3.5;
    this.stepDust = 0;
    this.hidden = false;
    this.knockback = null;
    this.dodge = 0;
    this.dodgeCooldown = 0;
    this.dodgeDir = { x: 1, y: 0 };
    this.gather = 0;
    this.hurt = 0;
    this.sprinting = false;
  }

  update(dt, input, world, extra = {}) {
    this.time += dt;
    const locked = extra.locked === true;
    const axis = locked ? { x: 0, y: 0 } : input.axis();
    const wantedSprint = !locked && (input.down.has('Shift') || input.down.has('shift'));
    this.sprinting = wantedSprint && (axis.x !== 0 || axis.y !== 0);

    // A short roll: the only answer to an antler lunge at close range.
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (!locked && input.pressed.has(' ') && this.dodgeCooldown <= 0 && this.dodge <= 0) {
      const a = axis.x || axis.y ? Math.atan2(axis.y, axis.x) : this.facing;
      this.dodgeDir = { x: Math.cos(a), y: Math.sin(a) };
      this.dodge = 0.2;
      this.dodgeCooldown = 0.62;
      this.onDodge?.();
    }
    if (this.dodge > 0) this.dodge -= dt;

    const speed = this.dodge > 0 ? this.speed * 3.05 : this.speed * (this.sprinting ? 1.42 : 1);
    const mx = this.dodge > 0 ? this.dodgeDir.x : axis.x;
    const my = this.dodge > 0 ? this.dodgeDir.y : axis.y;
    const targetVx = mx * speed;
    const targetVy = my * speed;
    const accel = 1 - Math.pow(0.0001, dt);
    this.vx = lerp(this.vx, targetVx, accel);
    this.vy = lerp(this.vy, targetVy, accel);
    if (Math.abs(this.vx) < 0.5) this.vx = 0;
    if (Math.abs(this.vy) < 0.5) this.vy = 0;

    let nx = this.x + this.vx * dt;
    let ny = this.y + this.vy * dt;
    if (this.knockback && this.knockback.t > 0) {
      this.knockback.t -= dt;
      nx += this.knockback.x * 300 * dt;
      ny += this.knockback.y * 300 * dt;
    }
    const structures = extra.structures;
    const blocked = (x, y) => world.collides(x, y, 8) || (structures && structures.blockAt(x, y, 8));
    if (!blocked(nx, this.y)) this.x = nx;
    else this.vx = 0;
    if (!blocked(this.x, ny)) this.y = ny;
    else this.vy = 0;

    const sp = Math.hypot(this.vx, this.vy);
    this.moving = sp > 3;
    if (this.moving) {
      this.facing = Math.atan2(this.vy, this.vx);
      this.walkPhase += dt * (7.5 + sp * 0.02);
      this.stepDust -= dt;
      if (this.stepDust <= 0) {
        this.stepDust = this.sprinting ? 0.16 : 0.24;
        this.onStep?.();
      }
    } else {
      this.walkPhase += dt * 1.1;
    }
    this.gather = lerp(this.gather, extra.gathering ? 1 : 0, 1 - Math.pow(0.002, dt));
    this.hurt = Math.max(0, this.hurt - dt * 2.6);
    const targetLean = clamp(this.vx / this.speed, -1, 1) * 2.1;
    this.lean = lerp(this.lean, targetLean, 1 - Math.pow(0.002, dt));
    this.bob = this.moving ? Math.sin(this.walkPhase * 2) * 1.15 : Math.sin(this.time * 1.5) * 0.45;
    this.flash = Math.max(0, this.flash - dt * 3);
    this.blink -= dt;
    if (this.blink < -0.12) {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) {
        this.blink = 0.16;
        this.nextBlink = 2.8 + Math.random() * 3.2;
      }
    }
  }

  draw(ctx, t) {
    const p = this;
    groundShadow(ctx, p.x + 1, p.y + 2, 23, 8, 0.7);

    const walk = p.walkPhase;
    const moving = p.moving || p.photoPose;
    const bob = p.photoPose ? 0.7 : p.bob;
    const lean = p.lean * 0.55;
    const cloakSway = moving ? Math.sin(walk) * 1.3 : Math.sin(t * 0.8) * 0.5;
    const lanternSwing = moving ? Math.sin(walk + 0.4) * 0.075 : Math.sin(t * 1.4) * 0.025;

    ctx.save();
    const roll = p.dodge > 0 ? Math.sin(((0.2 - p.dodge) / 0.2) * Math.PI) : 0;
    ctx.translate(p.x + lean * 0.35, p.y - bob + p.gather * 3.4);
    if (roll > 0) ctx.translate(0, -6 * roll);
    ctx.scale(p.scale, p.scale * (1 - roll * 0.12));
    if (roll > 0) ctx.rotate(roll * 0.42 * (p.dodgeDir.x >= 0 ? 1 : -1));
    if (p.gather > 0.01) ctx.rotate(p.gather * 0.05);

    // Backpack sits behind everything.
    this._drawBackpack(ctx, t, moving, walk);

    // Dark cloak back, then the legs, then the torso and front cloth.
    this._drawCloakBack(ctx, cloakSway);
    this._drawLegs(ctx, moving, walk);
    this._drawTorso(ctx, t);
    this._drawBelt(ctx);
    this._drawCloakFront(ctx, cloakSway, t);

    // Left arm (the side away from the lantern).
    this._drawLeftArm(ctx, moving, walk, t);
    this._drawLeftHand(ctx);

    // Hood and face.
    this._drawMantle(ctx, t);
    this._drawHood(ctx, t);
    this._drawFace(ctx, t);

    // Lantern arm in front, then the lantern itself and the hand over its handle.
    this._drawRightArm(ctx, moving, walk, t, lanternSwing);
    this._drawLantern(ctx, t, lanternSwing);
    this._drawLanternGrip(ctx, lanternSwing);

    // Warm rim and cool rim, the last strokes of light.
    this._drawRimLight(ctx, t);

    if (p.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = p.flash * 0.55;
      ctx.fillStyle = '#ff6a5a';
      ctx.beginPath();
      ctx.ellipse(0, -30, 18, 30, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- backpack

  _drawBackpack(ctx, t, moving, walk) {
    const sway = moving ? Math.sin(walk) * 0.6 : Math.sin(t * 1.1) * 0.3;
    ctx.save();
    ctx.translate(-4 + sway * 0.2, 0);
    // Main pack body, slung left so it reads beside the hood.
    const g = ctx.createLinearGradient(-17, -42, 2, -18);
    g.addColorStop(0, '#6e4c32');
    g.addColorStop(0.45, '#503724');
    g.addColorStop(1, '#2a1c12');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-16, -38);
    ctx.quadraticCurveTo(-19, -34, -18, -26);
    ctx.quadraticCurveTo(-17, -19, -12, -17);
    ctx.lineTo(0, -17);
    ctx.quadraticCurveTo(3, -19, 3, -26);
    ctx.quadraticCurveTo(3, -34, 0, -38);
    ctx.closePath();
    ctx.fill();

    // Flap with a strap and buckle.
    const fg = ctx.createLinearGradient(0, -45, 0, -33);
    fg.addColorStop(0, '#8a6440');
    fg.addColorStop(1, '#503624');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-17, -42);
    ctx.quadraticCurveTo(-8, -46, 0, -41);
    ctx.quadraticCurveTo(-1, -34, -8, -33);
    ctx.quadraticCurveTo(-15, -34, -17, -42);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,18,10,0.6)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = P.metalDark;
    ctx.fillRect(-9.5, -39.5, 3.8, 2.4);
    ctx.fillStyle = P.metal;
    ctx.fillRect(-8.9, -39.1, 2.6, 1.4);

    // Bedroll across the top.
    ctx.save();
    ctx.translate(-8, -45.5);
    ctx.rotate(-0.06);
    const bg = ctx.createLinearGradient(0, -3.2, 0, 3.2);
    bg.addColorStop(0, '#7a684c');
    bg.addColorStop(0.5, '#54452f');
    bg.addColorStop(1, '#30251a');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-12, -3.2, 23, 6.4, 3.2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,14,9,0.6)';
    ctx.lineWidth = 0.7;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4.2, -3.2);
      ctx.lineTo(i * 4.2 + 0.6, 3.2);
      ctx.stroke();
    }
    ctx.restore();

    // Side pocket.
    ctx.save();
    ctx.translate(-17, -28);
    ctx.fillStyle = '#3a2618';
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.8, 5.8, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,7,0.6)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.fillStyle = '#7a5638';
    ctx.beginPath();
    ctx.ellipse(0, -2.9, 3.4, 1.7, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Shoulder straps.
    ctx.strokeStyle = '#3a2618';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-13, -41);
    ctx.quadraticCurveTo(-11, -32, -7, -23);
    ctx.stroke();
    ctx.strokeStyle = '#5a3d26';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-12.2, -41);
    ctx.quadraticCurveTo(-10.2, -32, -6.2, -23);
    ctx.stroke();
    // A second strap over the right shoulder, mostly hidden.
    ctx.strokeStyle = '#3a2618';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-1, -40);
    ctx.quadraticCurveTo(1, -32, 2, -24);
    ctx.stroke();
    // Chest buckle.
    ctx.fillStyle = P.metalDark;
    ctx.fillRect(-8.2, -29.6, 2.8, 1.8);
    ctx.fillStyle = P.metal;
    ctx.fillRect(-7.8, -29.2, 2.0, 1.1);

    // Stitching.
    ctx.strokeStyle = 'rgba(220,180,120,0.24)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(-13 + i * 3.2, -20);
      ctx.lineTo(-13 + i * 3.2, -17.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- legs

  _drawLegs(ctx, moving, walk) {
    const swing = moving ? Math.sin(walk) * 3.4 : 0;
    const liftL = moving ? Math.max(0, Math.sin(walk)) * 1.6 : 0;
    const liftR = moving ? Math.max(0, -Math.sin(walk)) * 1.6 : 0;
    for (const side of [-1, 1]) {
      const s = side;
      const sw = s < 0 ? swing : -swing;
      const lift = s < 0 ? liftL : liftR;
      ctx.save();
      ctx.translate(s * 5.6, 0);
      // Thigh.
      ctx.fillStyle = '#3a2c22';
      ctx.beginPath();
      ctx.moveTo(-2.6, -22);
      ctx.quadraticCurveTo(-3.4, -15, -2.2 + sw * 0.3, -10);
      ctx.lineTo(2.2 + sw * 0.3, -10);
      ctx.quadraticCurveTo(3.4, -15, 2.6, -22);
      ctx.closePath();
      ctx.fill();
      // Lower leg.
      const bootX = sw * 0.9;
      ctx.fillStyle = '#4a3828';
      ctx.beginPath();
      ctx.moveTo(-2.0 + sw * 0.3, -10);
      ctx.quadraticCurveTo(-2.2 + bootX * 0.5, -5, -2.0 + bootX, -1.2 - lift);
      ctx.lineTo(2.0 + bootX, -1.2 - lift);
      ctx.quadraticCurveTo(2.2 + bootX * 0.5, -5, 2.0 + sw * 0.3, -10);
      ctx.closePath();
      ctx.fill();
      // Boot.
      const bx = bootX;
      const by = -lift;
      // Small contact shadow under the sole.
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(bx, 0.9 + by, 3.8, 1.3, 0, 0, TAU);
      ctx.fill();
      const bg = ctx.createLinearGradient(0, -6, 0, 0);
      bg.addColorStop(0, '#5e4530');
      bg.addColorStop(0.55, '#40301f');
      bg.addColorStop(1, '#2a1e14');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-3.2 + bx, -5.2 + by);
      ctx.quadraticCurveTo(-4.2 + bx, -1.5 + by, -3.4 + bx, 0 + by);
      ctx.lineTo(4.0 + bx, 0 + by);
      ctx.quadraticCurveTo(4.8 + bx, -2.2 + by, 3.6 + bx, -5.2 + by);
      ctx.closePath();
      ctx.fill();
      // Sole.
      ctx.fillStyle = '#130e0a';
      ctx.fillRect(-3.2 + bx, -0.8 + by, 7.6, 1.5);
      // Toe cap and lace.
      ctx.fillStyle = '#5f452f';
      ctx.beginPath();
      ctx.ellipse(2.6 + bx, -1.6 + by, 2.1, 1.5, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(210,180,130,0.35)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(0.2 + bx, -4.4 + by);
      ctx.lineTo(0.6 + bx, -2.2 + by);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- cloak

  _drawCloakBack(ctx, sway) {
    const g = ctx.createLinearGradient(-16, -40, 14, 0);
    g.addColorStop(0, '#1a3028');
    g.addColorStop(0.55, '#28483f');
    g.addColorStop(1, '#13241d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-11.5, -39);
    ctx.quadraticCurveTo(-16, -30, -15.5 - sway * 0.4, -10);
    ctx.quadraticCurveTo(-12, -7.4, -4, -8.4);
    ctx.lineTo(4, -8.4);
    ctx.quadraticCurveTo(12, -7.4, 15.5 + sway * 0.4, -10);
    ctx.quadraticCurveTo(16, -30, 11.5, -39);
    ctx.closePath();
    ctx.fill();
    // Back folds.
    ctx.strokeStyle = 'rgba(70,110,86,0.20)';
    ctx.lineWidth = 0.9;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5, -36);
      ctx.quadraticCurveTo(i * 7 + sway, -22, i * 8, -10);
      ctx.stroke();
    }
  }

  _drawCloakFront(ctx, sway, t) {
    // Left and right panels, leaving the tunic visible down the centre.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const g = ctx.createLinearGradient(-14, -38, 6, -4);
      g.addColorStop(0, '#1e3a30');
      g.addColorStop(0.45, '#2f5548');
      g.addColorStop(1, '#24463a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-11, -38.5);
      ctx.quadraticCurveTo(-15.5, -28, -15 - sway * 0.35, -9.6);
      ctx.quadraticCurveTo(-12, -7.8, -5.2, -9.2);
      ctx.quadraticCurveTo(-4.6, -24, -3.2, -36.5);
      ctx.closePath();
      ctx.fill();
      // Front edge trim.
      ctx.strokeStyle = 'rgba(86,128,100,0.65)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-3.2, -36.5);
      ctx.quadraticCurveTo(-4.6, -24, -5.2, -9.2);
      ctx.stroke();
      // Fold highlight.
      ctx.strokeStyle = 'rgba(70,110,86,0.28)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-10, -34);
      ctx.quadraticCurveTo(-12.5, -20, -11.5, -11);
      ctx.stroke();
      // Tattered hem.
      ctx.fillStyle = '#0f231e';
      for (let i = 0; i < 3; i++) {
        const x = -13 + i * 3.2 + Math.sin(t * 0.7 + i) * 0.3;
        ctx.beginPath();
        ctx.moveTo(x, -9.4);
        ctx.lineTo(x + 1.2, -6.4 - (i % 2) * 1.2);
        ctx.lineTo(x + 2.4, -9.2);
        ctx.fill();
      }
      ctx.restore();
    }
    // Hem edge: a soft light line.
    ctx.strokeStyle = 'rgba(96,140,110,0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-14.5, -10.2);
    ctx.quadraticCurveTo(-9, -8.2, -5.2, -9.2);
    ctx.moveTo(5.2, -9.2);
    ctx.quadraticCurveTo(9, -8.2, 14.5, -10.2);
    ctx.stroke();
  }

  _drawTorso(ctx, t) {
    // Inner tunic.
    const g = ctx.createLinearGradient(-7, -38, 7, -22);
    g.addColorStop(0, '#4a3a28');
    g.addColorStop(0.5, '#6e5638');
    g.addColorStop(1, '#382c1f');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-8, -37);
    ctx.quadraticCurveTo(-9, -30, -7.5, -23);
    ctx.lineTo(7.5, -23);
    ctx.quadraticCurveTo(9, -30, 8, -37);
    ctx.quadraticCurveTo(0, -40, -8, -37);
    ctx.fill();
    // V-neck and shirt folds.
    ctx.strokeStyle = 'rgba(20,14,9,0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-4.2, -37.5);
    ctx.lineTo(0, -32.5);
    ctx.lineTo(4.2, -37.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,160,110,0.18)';
    ctx.lineWidth = 0.7;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 3.2, -31);
      ctx.lineTo(i * 3.6, -24);
      ctx.stroke();
    }
    // Leather chest straps.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.strokeStyle = '#4a3120';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-7.5, -38);
      ctx.quadraticCurveTo(-6, -30, -4, -24);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(190,150,100,0.3)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-8.1, -37);
      ctx.quadraticCurveTo(-6.6, -30, -4.6, -24);
      ctx.stroke();
      // Buckle.
      ctx.fillStyle = P.metalDark;
      ctx.fillRect(-5.4, -28.5, 2.4, 1.6);
      ctx.fillStyle = P.metal;
      ctx.fillRect(-5.0, -28.2, 1.6, 1.0);
      ctx.restore();
    }
  }

  _drawBelt(ctx) {
    ctx.fillStyle = '#2c1c12';
    ctx.beginPath();
    ctx.roundRect(-8, -25, 16, 4.2, 1.5);
    ctx.fill();
    ctx.fillStyle = '#6a4528';
    ctx.beginPath();
    ctx.roundRect(-8, -25, 16, 1.4, 0.7);
    ctx.fill();
    // Buckle.
    ctx.fillStyle = P.metalDark;
    ctx.fillRect(-2.2, -25.6, 4.4, 5.2);
    ctx.fillStyle = P.metal;
    ctx.fillRect(-1.5, -24.9, 3.0, 3.8);
    ctx.fillStyle = '#1a120c';
    ctx.fillRect(-0.5, -24.1, 1.0, 2.2);
    // Pouch on the left hip.
    ctx.save();
    ctx.translate(-9.5, -21.5);
    ctx.fillStyle = '#4a3120';
    ctx.beginPath();
    ctx.roundRect(-3.2, -2.2, 6.4, 6.4, 1.4);
    ctx.fill();
    ctx.fillStyle = '#6a4a30';
    ctx.beginPath();
    ctx.roundRect(-3.4, -2.6, 6.8, 2.0, 1.0);
    ctx.fill();
    ctx.fillStyle = P.metal;
    ctx.fillRect(-0.7, -1.2, 1.4, 1.2);
    ctx.restore();
  }

  // ---------------------------------------------------------------- mantle & hood

  _drawMantle(ctx, t) {
    const g = ctx.createLinearGradient(0, -42, 0, -28);
    g.addColorStop(0, '#305448');
    g.addColorStop(1, '#1a332a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-13, -38);
    ctx.quadraticCurveTo(-15, -33, -13.5, -30);
    ctx.quadraticCurveTo(-9, -28.5, -5, -30.5);
    ctx.quadraticCurveTo(0, -32.5, 5, -30.5);
    ctx.quadraticCurveTo(9, -28.5, 13.5, -30);
    ctx.quadraticCurveTo(15, -33, 13, -38);
    ctx.quadraticCurveTo(0, -43, -13, -38);
    ctx.fill();
    ctx.strokeStyle = 'rgba(96,140,110,0.35)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-13.5, -30);
    ctx.quadraticCurveTo(-9, -28.5, -5, -30.5);
    ctx.quadraticCurveTo(0, -32.5, 5, -30.5);
    ctx.quadraticCurveTo(9, -28.5, 13.5, -30);
    ctx.stroke();
    // Shoulder folds.
    ctx.strokeStyle = 'rgba(80,120,92,0.22)';
    ctx.lineWidth = 0.8;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 7, -39);
      ctx.quadraticCurveTo(side * 10, -34, side * 9, -30);
      ctx.stroke();
    }
  }

  _drawHood(ctx, t) {
    const g = ctx.createLinearGradient(-12, -60, 12, -38);
    g.addColorStop(0, '#204038');
    g.addColorStop(0.45, '#325a4c');
    g.addColorStop(0.75, '#264a3e');
    g.addColorStop(1, '#142a24');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-11.5, -38);
    ctx.quadraticCurveTo(-12.5, -48, -9.5, -54.5);
    ctx.quadraticCurveTo(-6, -61, 0.2, -62.5);
    ctx.quadraticCurveTo(6.5, -60.5, 10, -54);
    ctx.quadraticCurveTo(12.5, -47, 11.5, -38);
    ctx.quadraticCurveTo(0, -42, -11.5, -38);
    ctx.fill();
    // Hood folds.
    ctx.strokeStyle = 'rgba(90,132,104,0.25)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-2, -60.5);
    ctx.quadraticCurveTo(-6, -53, -7.5, -43);
    ctx.moveTo(2, -60.5);
    ctx.quadraticCurveTo(6.5, -53, 7.8, -43);
    ctx.stroke();
    // Inner opening.
    ctx.fillStyle = '#081210';
    ctx.beginPath();
    ctx.ellipse(0, -48.5, 8.0, 10.0, 0, 0, TAU);
    ctx.fill();
    // Inner rim.
    ctx.strokeStyle = 'rgba(96,140,112,0.60)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, -48.5, 8.0, 10.0, 0, 0, TAU);
    ctx.stroke();
    // Peak fold.
    ctx.strokeStyle = 'rgba(10,22,18,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0.2, -62.2);
    ctx.quadraticCurveTo(1.5, -56, 0.8, -51);
    ctx.stroke();
  }

  _drawFace(ctx, t) {
    const blink = this.blink > 0 ? 0.15 : 1;
    ctx.save();
    ctx.translate(0, -48.4);
    // Skin field, lit from the lantern side.
    const g = ctx.createLinearGradient(-6, -7.5, 6, 6);
    g.addColorStop(0, '#9a6a4c');
    g.addColorStop(0.42, '#c98f68');
    g.addColorStop(0.75, '#e8b98d');
    g.addColorStop(1, '#f6d6ad');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.6, 8.4, 0, 0, TAU);
    ctx.fill();
    // Jaw shadow.
    ctx.fillStyle = 'rgba(80,48,32,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 5.6, 5.2, 2.9, 0, 0, TAU);
    ctx.fill();
    // Cheek warm light.
    ctx.fillStyle = 'rgba(255,215,160,0.20)';
    ctx.beginPath();
    ctx.ellipse(3.4, 1.9, 2.6, 3.3, 0.18, 0, TAU);
    ctx.fill();
    // Eyes.
    for (const side of [-1, 1]) {
      const ex = side * 2.95;
      ctx.fillStyle = '#241713';
      ctx.beginPath();
      ctx.ellipse(ex, -1.2, 1.9, 1.35 * blink, 0.04, 0, TAU);
      ctx.fill();
      if (blink > 0.5) {
        ctx.fillStyle = '#f0e4cc';
        ctx.beginPath();
        ctx.ellipse(ex - 0.2, -1.4, 1.1, 0.78, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#3a2516';
        ctx.beginPath();
        ctx.arc(ex + 0.15, -1.25, 0.64, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff8e2';
        ctx.beginPath();
        ctx.arc(ex + 0.42, -1.58, 0.28, 0, TAU);
        ctx.fill();
        // Upper lid keeps the gaze focused rather than vacant.
        ctx.strokeStyle = 'rgba(72,44,28,0.65)';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(ex - 1.75, -1.85);
        ctx.quadraticCurveTo(ex, -2.75, ex + 1.75, -1.85);
        ctx.stroke();
      }
      // Eyebrow: angled inward, focused.
      ctx.strokeStyle = '#3a2418';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      if (side < 0) {
        ctx.moveTo(ex - 1.55, -3.15);
        ctx.quadraticCurveTo(ex - 0.2, -3.95, ex + 1.4, -3.62);
      } else {
        ctx.moveTo(ex - 1.4, -3.62);
        ctx.quadraticCurveTo(ex + 0.2, -3.95, ex + 1.55, -3.15);
      }
      ctx.stroke();
    }
    // Nose.
    ctx.strokeStyle = 'rgba(90,54,36,0.6)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -0.8);
    ctx.quadraticCurveTo(0.7, 1.4, 0, 2.0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,225,180,0.30)';
    ctx.beginPath();
    ctx.ellipse(0.8, 0.5, 0.6, 1.35, 0.12, 0, TAU);
    ctx.fill();
    // Mouth: a tired, set line.
    ctx.strokeStyle = '#623a28';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-1.8, 4.2);
    ctx.quadraticCurveTo(0, 3.7, 1.9, 4.3);
    ctx.stroke();
    // A small old scar on the left cheek.
    ctx.strokeStyle = 'rgba(130,76,54,0.5)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(-4.2, 1.2);
    ctx.lineTo(-2.9, 2.6);
    ctx.stroke();
    // Forehead hair strands under the hood.
    ctx.strokeStyle = 'rgba(44,28,18,0.8)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-3.9, -6.9);
    ctx.quadraticCurveTo(-1.7, -5.4, -0.5, -6.7);
    ctx.moveTo(1.3, -6.9);
    ctx.quadraticCurveTo(3.0, -5.2, 4.3, -6.2);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- arms

  _drawLeftArm(ctx, moving, walk, t) {
    const swing = moving ? Math.sin(walk + Math.PI) * 2.1 : Math.sin(t * 1.2) * 0.5;
    ctx.save();
    ctx.translate(-9.5, -36);
    ctx.rotate(0.18 + swing * 0.02);
    const g = ctx.createLinearGradient(-4, 0, 4, 16);
    g.addColorStop(0, '#26463b');
    g.addColorStop(0.55, '#1a332b');
    g.addColorStop(1, '#10241e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-3.2, 0);
    ctx.quadraticCurveTo(-5.2, 7, -4.4, 14);
    ctx.lineTo(-2.2, 19);
    ctx.quadraticCurveTo(0.6, 19.5, 2.6, 18);
    ctx.quadraticCurveTo(4.0, 10, 3.0, 0);
    ctx.closePath();
    ctx.fill();
    // Elbow fold.
    ctx.strokeStyle = 'rgba(90,130,102,0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-3.6, 10);
    ctx.quadraticCurveTo(0, 12.5, 3.2, 10);
    ctx.stroke();
    // Cuff.
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath();
    ctx.roundRect(-3.4, 15.4, 6.0, 2.4, 1.0);
    ctx.fill();
    ctx.restore();
  }

  _drawLeftHand(ctx) {
    ctx.save();
    ctx.translate(-10.5, -18.5);
    ctx.rotate(0.12);
    const g = ctx.createLinearGradient(-3, -2, 3, 4);
    g.addColorStop(0, '#6a4a32');
    g.addColorStop(1, '#3a2618');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.9, 3.4, 0.1, 0, TAU);
    ctx.fill();
    // Fingers.
    ctx.strokeStyle = 'rgba(25,14,8,0.6)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-1.6 + i * 1.5, 1.0);
      ctx.quadraticCurveTo(-1.4 + i * 1.5, 3.0, -1.0 + i * 1.5, 3.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawRightArm(ctx, moving, walk, t, lanternSwing) {
    const swing = moving ? Math.sin(walk) * 1.2 : Math.sin(t * 1.1) * 0.3;
    ctx.save();
    ctx.translate(10, -36);
    ctx.rotate(-0.34 + swing * 0.015);
    const g = ctx.createLinearGradient(-4, 0, 5, 18);
    g.addColorStop(0, '#2b4d40');
    g.addColorStop(0.55, '#1c382e');
    g.addColorStop(1, '#10241e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-2.8, 0);
    ctx.quadraticCurveTo(-4.8, 8, -3.2, 15);
    ctx.lineTo(-1.8, 18);
    ctx.quadraticCurveTo(1.0, 19, 3.0, 17.5);
    ctx.quadraticCurveTo(4.8, 9, 3.2, 0);
    ctx.closePath();
    ctx.fill();
    // Sleeve fold and cuff.
    ctx.strokeStyle = 'rgba(100,145,112,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-3.2, 9);
    ctx.quadraticCurveTo(0.4, 11.5, 3.4, 9);
    ctx.stroke();
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath();
    ctx.roundRect(-3.0, 14.4, 6.2, 2.4, 1.0);
    ctx.fill();
    // Gloved hand at the lantern handle.
    ctx.translate(1.0, 19.4);
    ctx.rotate(0.08 - lanternSwing);
    const hg = ctx.createLinearGradient(-3, -2, 3, 4);
    hg.addColorStop(0, '#70503a');
    hg.addColorStop(1, '#3a2618');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.0, 3.2, 0.1, 0, TAU);
    ctx.fill();
    // Fingers wrapping the ring.
    ctx.strokeStyle = 'rgba(22,12,7,0.65)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-1.8 + i * 1.7, -1.0);
      ctx.quadraticCurveTo(-1.5 + i * 1.7, 1.8, -1.1 + i * 1.7, 2.8);
      ctx.stroke();
    }
    // Lantern handle ring.
    ctx.strokeStyle = '#8a7d64';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(0, 3.2, 2.1, 0.1, Math.PI - 0.1);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- lantern

  _drawLantern(ctx, t, swing) {
    const energy = clamp(this.lantern / this.maxLantern, 0, 1);
    const flicker = 0.82 + 0.14 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.7) + 0.04 * Math.sin(t * 13.7 + 0.5);
    const flame = (0.55 + energy * 0.65) * flicker;
    ctx.save();
    // Hand anchor, matching the right hand.
    ctx.translate(11.0, -16.6);
    ctx.rotate(swing);
    // Local halo.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, 0, 3, 30 + energy * 8, '255,170,70', 0.26 * flame, '255,240,190');
    ctx.restore();

    // Handle.
    ctx.strokeStyle = '#9a8d72';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-3.2, 0);
    ctx.quadraticCurveTo(0, -5.2, 3.2, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,235,190,0.3)';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(-2.6, -0.4);
    ctx.quadraticCurveTo(0, -4.4, 2.6, -0.4);
    ctx.stroke();

    // Top cap.
    const capG = ctx.createLinearGradient(-4, -2, 4, 1);
    capG.addColorStop(0, '#b9a98a');
    capG.addColorStop(0.45, '#756a56');
    capG.addColorStop(1, '#3c352b');
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.moveTo(-4.2, 0.8);
    ctx.lineTo(-2.6, -2.6);
    ctx.lineTo(0, -3.6);
    ctx.lineTo(2.6, -2.6);
    ctx.lineTo(4.2, 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,12,0.6)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Glass body.
    const glassG = ctx.createLinearGradient(-3, 0, 3, 9);
    glassG.addColorStop(0, `rgba(255,235,170,${0.55 + 0.35 * flame})`);
    glassG.addColorStop(0.45, `rgba(255,170,70,${0.55 + 0.3 * flame})`);
    glassG.addColorStop(1, 'rgba(120,50,14,0.65)');
    ctx.fillStyle = glassG;
    ctx.beginPath();
    ctx.moveTo(-3.2, 1.0);
    ctx.lineTo(3.2, 1.0);
    ctx.lineTo(2.7, 8.4);
    ctx.lineTo(-2.7, 8.4);
    ctx.closePath();
    ctx.fill();

    // Flame, behind the bars.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fx = Math.sin(t * 7.1) * 0.35;
    const fy = 5.0 - energy * 0.5;
    ctx.fillStyle = `rgba(255,150,50,${0.45 * flame})`;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 2.7 * flame, 4.0 * flame, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(255,240,190,${0.85 * flame})`;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 3.4 * flame);
    ctx.quadraticCurveTo(fx + 1.2 * flame, fy - 0.2, fx, fy + 2.0 * flame);
    ctx.quadraticCurveTo(fx - 1.2 * flame, fy - 0.2, fx, fy - 3.4 * flame);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,240,${0.9 * flame})`;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 0.4, 0.7 * flame, 1.3 * flame, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Bars.
    ctx.strokeStyle = '#4a4236';
    ctx.lineWidth = 0.8;
    for (const bx of [-3.2, -1.1, 1.1, 3.2]) {
      ctx.beginPath();
      ctx.moveTo(bx, 0.8);
      ctx.lineTo(bx * 0.86, 8.6);
      ctx.stroke();
    }
    // Horizontal bands.
    ctx.strokeStyle = '#5a5042';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-3.2, 1.2);
    ctx.lineTo(3.2, 1.2);
    ctx.moveTo(-2.9, 8.0);
    ctx.lineTo(2.9, 8.0);
    ctx.stroke();
    // Base.
    const baseG = ctx.createLinearGradient(0, 8, 0, 10.6);
    baseG.addColorStop(0, '#8a7a60');
    baseG.addColorStop(1, '#332c24');
    ctx.fillStyle = baseG;
    ctx.beginPath();
    ctx.roundRect(-3.4, 8.3, 6.8, 2.2, 0.8);
    ctx.fill();
    // Foot ring.
    ctx.strokeStyle = '#8a7a60';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.ellipse(0, 10.8, 1.4, 0.7, 0, 0, TAU);
    ctx.stroke();
    // Glass highlights.
    ctx.strokeStyle = `rgba(255,245,210,${0.55 * flame})`;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(-2.2, 2.0);
    ctx.lineTo(-1.9, 7.4);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,210,140,${0.35 * flame})`;
    ctx.beginPath();
    ctx.moveTo(2.2, 2.2);
    ctx.lineTo(2.0, 7.4);
    ctx.stroke();
    ctx.restore();
  }

  /** Three fingers and a thumb over the lantern ring, so the grip is explicit. */
  _drawLanternGrip(ctx, swing) {
    ctx.save();
    ctx.translate(11.0, -16.6);
    ctx.rotate(swing);
    ctx.fillStyle = '#6a4a32';
    for (let i = -1; i <= 1; i++) {
      ctx.save();
      ctx.translate(i * 1.15, -2.0);
      ctx.rotate(0.12 * i);
      ctx.beginPath();
      ctx.roundRect(-0.55, -1.5, 1.1, 3.0, 0.5);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#7a5638';
    ctx.beginPath();
    ctx.ellipse(-2.1, -0.9, 1.1, 1.6, -0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  _drawRimLight(ctx, t) {
    // Warm rim on the lantern side.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,190,110,0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(9.5, -58);
    ctx.quadraticCurveTo(13.5, -48, 12.0, -37);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,180,100,0.20)';
    ctx.beginPath();
    ctx.moveTo(13.0, -36);
    ctx.quadraticCurveTo(15.5, -22, 13.0, -10);
    ctx.stroke();
    // Cool rim on the dark side.
    ctx.strokeStyle = 'rgba(100,210,190,0.22)';
    ctx.beginPath();
    ctx.moveTo(-9.5, -58);
    ctx.quadraticCurveTo(-13.5, -47, -12.0, -37);
    ctx.stroke();
    ctx.restore();
  }
}
