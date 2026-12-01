// The Hollow: a spectral stag of the deep forest. Its identity is a long deer
// torso on four jointed legs, a wedge-shaped head and a crown of fractured amber
// antlers. The body is layered charcoal-violet, never a flat black blob.

import { PALETTE, TAU, clamp, lerp, groundShadow, radialGlow } from './config.js';

const P = PALETTE;

export class Hollow {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.home = { x, y };
    this.dir = -1;
    this.state = 'patrol';
    this.stateTime = 0;
    this.phase = 0;
    this.time = 0;
    this.scale = 1.02;
    this.breathe = 0;
    this.headTurn = 0;
    this.gait = 0;
    this.alert = 0;
    this.recoil = 0;
    this.fade = 1;
    this.antlerPulse = 0;
    this.hp = 130;
    this.maxHp = 130;
    this.attackGlow = 0;
    this.staggerTime = 0;
    this.hitFlash = 0;
    this.waypoint = 0;
    this.waypoints = [
      { x: x - 260, y: y + 60 },
      { x: x - 90, y: y - 220 },
      { x: x + 190, y: y - 150 },
      { x: x + 250, y: y + 120 },
      { x: x - 40, y: y + 250 },
    ];
    this.lastKnown = { x, y };
    this.noticed = false;
    this.smashTimer = 0;
    this.attackDone = false;
  }

  stagger(seconds) {
    this.state = 'stagger';
    this.stateTime = 0;
    this.staggerTime = seconds;
    this.alert = 1;
    this.attackGlow = 0;
  }

  damage(amount) {
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 1;
  }

  /** Push it away from a point (flare, shrine light). */
  repel(x, y, distance) {
    const a = Math.atan2(this.y - y, this.x - x);
    const step = Math.min(distance, 260);
    this.x += Math.cos(a) * step;
    this.y += Math.sin(a) * step;
    this.state = 'flee';
    this.stateTime = 0;
    this.noticed = false;
  }

  _setState(state) {
    if (this.state === state) return;
    this.state = state;
    this.stateTime = 0;
  }

  _moveToward(tx, ty, speed, dt, world, structures) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 4) return 0;
    const step = Math.min(speed * dt, d);
    const nx = this.x + (dx / d) * step;
    const ny = this.y + (dy / d) * step;
    // Barricades are solid; the Hollow has to break them.
    if (structures && structures.blockAt(nx, ny, 14)) {
      this.blockedBy = structures.blockAt(nx, ny, 14);
      return 0;
    }
    this.blockedBy = null;
    if (!world.collides(nx, this.y, 12)) this.x = nx;
    if (!world.collides(this.x, ny, 12)) this.y = ny;
    return step;
  }

  update(dt, player, world, game = {}) {
    const { run, structures, particles, camera } = game;
    this.time += dt;
    this.stateTime += dt;
    this.phase += dt * 1.15;
    this.breathe = Math.sin(this.phase * 1.3) * 0.5;
    this.antlerPulse = 0.5 + 0.5 * Math.sin(this.phase * 1.7 + 0.8);
    this.attackGlow = Math.max(0, this.attackGlow - dt * 1.6);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.2);
    this.recoil = Math.max(0, this.recoil - dt);

    if (!player) return;
    const night = run ? run.isNight : false;
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > 6) this.dir = dx < 0 ? -1 : 1;
    this.headTurn = lerp(this.headTurn, clamp(Math.atan2(dy, Math.abs(dx)) * 0.35, -0.2, 0.2), 1 - Math.pow(0.02, dt));

    // A lit beacon is a wall the Hollow will not cross.
    let inLight = false;
    for (const s of world.shrineSites || []) {
      if (!s.lit) continue;
      if (Math.hypot(this.x - s.x, this.y - s.y) < 190) inLight = true;
    }
    if (inLight && this.state !== 'stagger') {
      const near = (world.shrineSites || []).find((s) => s.lit && Math.hypot(this.x - s.x, this.y - s.y) < 190);
      if (near) this.repel(near.x, near.y, 30 * dt * 26);
      this.alert = Math.max(0.4, this.alert);
      return this._animate(dt);
    }

    const lanternEnergy = run ? run.lantern / run.maxLantern : 1;
    const sense = night ? 430 + (1 - lanternEnergy) * 240 : 250;
    const sees = dist < sense && !player.hidden;
    if (sees) this.lastKnown = { x: player.x, y: player.y };

    switch (this.state) {
      case 'patrol': {
        const wp = this.waypoints[this.waypoint];
        const moved = this._moveToward(wp.x, wp.y, night ? 42 : 30, dt, world, structures);
        if (!moved) this.waypoint = (this.waypoint + 1) % this.waypoints.length;
        if (night && dist < 900) {
          // Drift toward the Keeper's side of the wood.
          this._moveToward(player.x, player.y, 34, dt, world, structures);
        }
        if (sees) {
          this._setState(night ? 'chase' : 'stalk');
          if (!this.noticed) {
            this.noticed = true;
            if (run) run.emit('The Hollow has your scent.', 'bad');
          }
        }
        break;
      }
      case 'stalk': {
        const moved = this._moveToward(player.x, player.y, 46, dt, world, structures);
        if (!moved && this.stateTime > 1.2) this._setState('patrol');
        if (!sees && dist > sense * 1.4) this._setState('patrol');
        if (night) this._setState('chase');
        this.alert = lerp(this.alert, 0.7, 1 - Math.pow(0.2, dt));
        break;
      }
      case 'chase': {
        this.alert = lerp(this.alert, 1, 1 - Math.pow(0.05, dt));
        const target = sees ? player : this.lastKnown;
        const moved = this._moveToward(target.x, target.y, night ? 138 : 96, dt, world, structures);
        if (this.blockedBy) {
          this._setState('smash');
          this.smashTimer = 0;
        } else if (!moved && Math.hypot(target.x - this.x, target.y - this.y) < 20) {
          this._setState('patrol');
        }
        if (!night && dist > sense * 1.25 && this.stateTime > 2) this._setState('patrol');
        if (dist < 74) {
          this._setState('windup');
          this.attackDone = false;
          this.attackGlow = 1;
          if (camera) camera.addTrauma(0.12);
        }
        break;
      }
      case 'smash': {
        this.alert = 1;
        this.smashTimer -= dt;
        this.attackGlow = Math.max(this.attackGlow, 0.5);
        const target = this.blockedBy;
        if (!target || target.hp <= 0 || !structures) {
          this._setState('chase');
          break;
        }
        if (this.smashTimer <= 0) {
          this.smashTimer = 1.15;
          structures.damage(target, 19);
          if (camera) camera.addTrauma(0.16);
          if (particles) particles.burst('dust', target.x, target.y - 20, 6, { speed: 40, size: 2, life: 0.6 });
          if (run) run.emit('The barricade splinters.', 'warn');
        }
        break;
      }
      case 'windup': {
        this.alert = 1;
        this.attackGlow = 1;
        if (this.stateTime > 0.55) {
          this._setState('lunge');
          this.attackDone = false;
        }
        break;
      }
      case 'lunge': {
        this.alert = 1;
        const speed = 430;
        const before = Math.hypot(player.x - this.x, player.y - this.y);
        this._moveToward(player.x, player.y, speed, dt, world, structures);
        const after = Math.hypot(player.x - this.x, player.y - this.y);
        if (!this.attackDone && after < 54) {
          this.attackDone = true;
          if (run) run.damage(17);
          if (camera) camera.addTrauma(0.55);
          if (particles) {
            particles.burst('wisp', this.x, this.y - 40, 10, { speed: 60, size: 3, life: 1.1 });
            particles.burst('ember', player.x, player.y - 20, 8, { speed: 70, size: 1.4, life: 0.5 });
          }
          if (run) run.emit('Antlers rake through you.', 'bad');
          player.knockback = { x: (player.x - this.x) / (after || 1), y: (player.y - this.y) / (after || 1), t: 0.25 };
        }
        if (this.stateTime > 0.34 || (before < 20 && after < 20)) {
          this._setState('recover');
        }
        break;
      }
      case 'recover': {
        if (this.stateTime > 0.95) this._setState('chase');
        break;
      }
      case 'stagger': {
        this.staggerTime -= dt;
        this.alert = 0.6;
        if (particles && Math.random() < dt * 8) {
          particles.spawn('wisp', this.x + (Math.random() - 0.5) * 50, this.y - 60 - Math.random() * 40, {
            life: 1.2,
            vx: (Math.random() - 0.5) * 20,
            vy: -20 - Math.random() * 20,
            size: 3,
          });
        }
        if (this.staggerTime <= 0) {
          this._setState('flee');
          this.noticed = false;
        }
        break;
      }
      case 'flee': {
        this.alert = 0.35;
        const awayX = this.x + (this.x - player.x);
        const awayY = this.y + (this.y - player.y);
        this._moveToward(awayX, awayY, 170, dt, world, structures);
        if (this.stateTime > 1.6) this._setState('patrol');
        break;
      }
      default:
        this._setState('patrol');
    }

    // It never truly dies, but enough fire sends it back into the trees.
    if (this.hp <= 0 && this.state !== 'flee') {
      this.stagger(0.1);
      if (run) run.emit('The Hollow dissolves into the dark.', 'good');
    }

    return this._animate(dt);
  }

  _animate(dt) {
    const movingStates = ['patrol', 'stalk', 'chase', 'flee'];
    if (movingStates.includes(this.state)) this.gait += dt * (this.state === 'chase' ? 5.4 : 2.6);
    else if (this.state === 'idle') this.gait += dt * 0.8;
    else this.gait += dt * 0.9;
    if (this.state === 'windup' || this.state === 'lunge') {
      this.recoil = Math.max(this.recoil, 0.4);
    }
  }

  draw(ctx, t) {
    const s = this.scale;
    groundShadow(ctx, this.x, this.y + 2, 70 * s, 18 * s, 0.75, '14,8,24');

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.dir * s, s);
    const b = this.breathe;
    const sway = Math.sin(this.phase * 0.8) * 0.6;

    this._drawAura(ctx, t);

    // Far legs first, then the torso, then the near legs.
    this._drawLeg(ctx, 42, -4, -2, 0.72, t, 2.1, true);
    this._drawLeg(ctx, -44, -4, -2, 0.72, t, 3.4, true);
    this._drawTail(ctx, t);
    this._drawBody(ctx, t, b, sway);
    this._drawNeck(ctx, t, b);

    // Antlers sit behind the skull so their roots disappear into the crown.
    this._drawAntlers(ctx, t, true);
    this._drawHead(ctx, t, b);
    this._drawAntlers(ctx, t, false);

    this._drawLeg(ctx, 34, 0, 0, 1, t, 0.2);
    this._drawLeg(ctx, -36, 0, 0, 1, t, Math.PI + 0.2);

    this._drawEyes(ctx, t);
    this._drawWisps(ctx, t);

    ctx.restore();

    this._drawNameplate(ctx, t);
  }

  /** A small world-space threat marker so the stag is unmistakable in play. */
  _drawNameplate(ctx, t) {
    if (this.alert < 0.55) return;
    const a = clamp((this.alert - 0.55) / 0.45, 0, 1);
    const x = this.x;
    const y = this.y - 158 * this.scale;
    ctx.save();
    ctx.globalAlpha = a * 0.95;
    ctx.font = '600 12px "Emberfall Sans", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = 'THE HOLLOW';
    const w = ctx.measureText(label).width + 36;
    const h = 22;
    ctx.fillStyle = 'rgba(8,14,20,0.80)';
    ctx.strokeStyle = 'rgba(214,184,122,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffbf5e';
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + 11, y - 4);
    ctx.lineTo(x - w / 2 + 15, y);
    ctx.lineTo(x - w / 2 + 11, y + 4);
    ctx.lineTo(x - w / 2 + 7, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6dfa8';
    ctx.fillText(label, x + 4, y + 0.5);
    ctx.strokeStyle = 'rgba(214,184,122,0.35)';
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x, y + h / 2 + 8);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- aura

  _drawAura(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, -32, 4, 0, -32, 58);
    g.addColorStop(0, 'rgba(80,52,120,0.18)');
    g.addColorStop(0.55, 'rgba(46,28,76,0.09)');
    g.addColorStop(1, 'rgba(18,8,28,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -32, 62, 36, -0.05, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- body

  _drawBody(ctx, t, b, sway) {
    const g = ctx.createLinearGradient(0, -62, 0, -18);
    g.addColorStop(0, '#403052');
    g.addColorStop(0.36, '#2e2142');
    g.addColorStop(0.72, '#1d142b');
    g.addColorStop(1, '#120c1a');
    ctx.fillStyle = g;
    ctx.beginPath();
    // A long deer torso: rump, back, withers, chest, belly, haunch.
    ctx.moveTo(-50, -34);
    ctx.quadraticCurveTo(-53, -47, -40, -54 + b);
    ctx.quadraticCurveTo(-29, -59 + b, -10, -58 + b);
    ctx.quadraticCurveTo(10, -58 + b, 24, -54 + b);
    ctx.quadraticCurveTo(38, -49 + b, 41, -38);
    ctx.quadraticCurveTo(42, -31, 32, -27);
    ctx.quadraticCurveTo(22, -23, 8, -23);
    ctx.quadraticCurveTo(-8, -23, -22, -26);
    ctx.quadraticCurveTo(-38, -28, -46, -25);
    ctx.quadraticCurveTo(-53, -27, -50, -34);
    ctx.closePath();
    ctx.fill();
    // A pale violet rim reads the silhouette against the dark.
    ctx.strokeStyle = 'rgba(168,128,224,0.52)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Shoulder and haunch masses.
    ctx.fillStyle = '#38294f';
    ctx.beginPath();
    ctx.ellipse(28, -42, 14, 16, -0.18, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-34, -40, 17, 16, 0.12, 0, TAU);
    ctx.fill();

    // Ribs.
    ctx.strokeStyle = 'rgba(128,88,178,0.30)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const x = 16 - i * 9;
      ctx.beginPath();
      ctx.moveTo(x, -52 + b * 0.4 + Math.abs(i - 2) * 0.6);
      ctx.quadraticCurveTo(x - 3, -41, x - 1, -29);
      ctx.stroke();
    }
    // Spine highlight.
    ctx.strokeStyle = 'rgba(160,115,220,0.36)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-42, -53 + b);
    ctx.quadraticCurveTo(-10, -60 + b, 34, -52 + b);
    ctx.stroke();

    // Deep chest shadow.
    const cg = ctx.createRadialGradient(33, -38, 2, 33, -38, 22);
    cg.addColorStop(0, 'rgba(0,0,0,0.5)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(33, -38, 16, 15, 0, 0, TAU);
    ctx.fill();

    // Spectral fur along the belly.
    ctx.strokeStyle = 'rgba(112,76,164,0.42)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const x = -36 + i * 8;
      const y = -24 + Math.sin(i * 1.7 + t * 0.8) * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 2, y + 4, x + 4 + Math.sin(t + i) * 1.5, y + 7);
      ctx.stroke();
    }

    // Rump highlight.
    ctx.strokeStyle = 'rgba(168,122,226,0.28)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(-36, -42, 18, Math.PI * 0.85, Math.PI * 1.7);
    ctx.stroke();
  }

  _drawNeck(ctx, t, b) {
    const g = ctx.createLinearGradient(30, -50, 62, -82);
    g.addColorStop(0, '#2e2142');
    g.addColorStop(0.55, '#3e2e58');
    g.addColorStop(1, '#4c3a6c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(30, -50 + b);
    ctx.quadraticCurveTo(40, -64, 48, -74);
    ctx.quadraticCurveTo(54, -82, 62, -82);
    ctx.quadraticCurveTo(68, -79, 65, -72);
    ctx.quadraticCurveTo(58, -64, 50, -57);
    ctx.quadraticCurveTo(43, -48, 37, -44);
    ctx.closePath();
    ctx.fill();
    // Neck mane wisps.
    ctx.strokeStyle = 'rgba(150,105,205,0.45)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) {
      const y = -54 - i * 4.5;
      ctx.beginPath();
      ctx.moveTo(36 + i * 0.7, y);
      ctx.quadraticCurveTo(31 + Math.sin(t * 1.2 + i) * 2, y - 1, 27 + Math.sin(t + i) * 2, y - 5);
      ctx.stroke();
    }
  }

  _drawHead(ctx, t, b) {
    ctx.save();
    ctx.translate(0, this.headTurn * 10);
    // Skull and muzzle, a long wedge rather than a sphere.
    const g = ctx.createLinearGradient(44, -84, 86, -64);
    g.addColorStop(0, '#4e3a6e');
    g.addColorStop(0.45, '#38264e');
    g.addColorStop(1, '#1c1328');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(44, -82);
    ctx.quadraticCurveTo(58, -87, 68, -82);
    ctx.quadraticCurveTo(78, -80, 86, -72);
    ctx.quadraticCurveTo(88, -67, 82, -63);
    ctx.quadraticCurveTo(72, -60, 62, -63);
    ctx.quadraticCurveTo(52, -66, 48, -72);
    ctx.quadraticCurveTo(42, -77, 44, -82);
    ctx.closePath();
    ctx.fill();
    // Jaw.
    ctx.fillStyle = '#251a34';
    ctx.beginPath();
    ctx.moveTo(52, -68);
    ctx.quadraticCurveTo(64, -59, 76, -63);
    ctx.quadraticCurveTo(68, -56, 56, -57);
    ctx.quadraticCurveTo(50, -59, 52, -68);
    ctx.fill();
    // Muzzle highlight.
    ctx.strokeStyle = 'rgba(196,155,240,0.50)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(54, -83);
    ctx.quadraticCurveTo(72, -79, 84, -70);
    ctx.stroke();
    // Nostril.
    ctx.fillStyle = 'rgba(5,3,8,0.85)';
    ctx.beginPath();
    ctx.ellipse(82, -69, 1.4, 0.95, 0.3, 0, TAU);
    ctx.fill();
    // Ears: long, leaf-shaped, swept back.
    for (const side of [0, 1]) {
      ctx.save();
      ctx.translate(52 - side * 6, -82 + side * 2);
      ctx.rotate(-0.6 - side * 0.16);
      const eg = ctx.createLinearGradient(0, 0, 0, -26);
      eg.addColorStop(0, '#3a2a52');
      eg.addColorStop(1, '#1e142c');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-5.5, -14, 0, -26);
      ctx.quadraticCurveTo(6.5, -15, 5.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,118,210,0.50)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.quadraticCurveTo(0.5, -14, 0, -23);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- antlers

  _drawAntlers(ctx, t, far) {
    const pulse = 0.7 + this.antlerPulse * 0.3;
    const scale = far ? 0.86 : 1;
    const alpha = far ? 0.5 : 1;
    const offsetX = far ? -6 : 0;
    const offsetY = far ? -2 : 0;

    if (!far) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(40, -108, 4, 40, -108, 56);
      g.addColorStop(0, `rgba(255,150,60,${0.30 * pulse})`);
      g.addColorStop(0.5, `rgba(180,80,30,${0.14 * pulse})`);
      g.addColorStop(1, 'rgba(80,20,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(40, -108, 66, 46, -0.35, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;

    const beams = far
      ? [
          { pts: [[54, -84], [50, -98], [42, -112], [30, -124], [20, -132]], r: [3.2, 2.6, 1.9, 1.0, 0.6] },
          { pts: [[48, -102], [58, -112], [64, -116]], r: [1.9, 1.1, 0.6] },
          { pts: [[40, -114], [34, -124], [30, -130]], r: [1.5, 0.9, 0.5] },
        ]
      : [
          // Main beam sweeps up and back: the big stag silhouette.
          { pts: [[58, -82], [56, -96], [48, -110], [36, -122], [24, -130]], r: [4.4, 3.5, 2.4, 1.4, 0.8] },
          // Brow tine, forward.
          { pts: [[59, -88], [70, -94], [78, -96]], r: [2.6, 1.6, 0.7] },
          // Front tine.
          { pts: [[54, -100], [66, -110], [74, -114]], r: [2.7, 1.8, 0.8] },
          // Mid tine.
          { pts: [[48, -110], [60, -122], [66, -128]], r: [2.1, 1.3, 0.7] },
          // Rear tine.
          { pts: [[38, -120], [32, -130], [28, -136]], r: [1.7, 1.0, 0.6] },
          // Crown fork.
          { pts: [[36, -122], [44, -132], [48, -138]], r: [1.5, 0.9, 0.5] },
        ];

    for (const beam of beams) this._drawBeam(ctx, beam.pts, beam.r, pulse, t);

    // Fractured notches across the main beam.
    ctx.strokeStyle = 'rgba(30,10,4,0.78)';
    ctx.lineWidth = 1.7;
    for (const [x, y, a] of [[50, -102, 0.5], [36, -122, -0.4], [60, -110, 1.0]]) {
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * 4.2, y - Math.sin(a) * 4.2);
      ctx.lineTo(x + Math.cos(a) * 4.2, y + Math.sin(a) * 4.2);
      ctx.stroke();
    }
    // Rejoined bone knots.
    ctx.fillStyle = 'rgba(255,205,130,0.8)';
    for (const [x, y] of [[56, -96], [48, -110], [66, -110], [32, -126]]) {
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, TAU);
      ctx.fill();
    }
    // Bright rims.
    ctx.strokeStyle = `rgba(255,235,190,${0.8 * pulse})`;
    ctx.lineWidth = 1.0;
    for (const beam of beams) {
      const pts = beam.pts;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] - 1, pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] - 1, pts[i][1]);
      ctx.stroke();
    }
    // Ember motes.
    if (!far) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const tip = beams[i % beams.length].pts[beams[i % beams.length].pts.length - 1];
        const a = t * 1.7 + i * 1.3;
        const x = tip[0] + Math.sin(a) * 3;
        const y = tip[1] + Math.cos(a * 1.4) * 3;
        ctx.fillStyle = `rgba(255,200,110,${0.35 + 0.35 * Math.sin(a * 2)})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawBeam(ctx, pts, radii, pulse, t) {
    const samples = 14;
    const total = pts.length - 1;
    for (let i = 0; i <= samples; i++) {
      const u = (i / samples) * total;
      const seg = Math.min(total - 1, Math.floor(u));
      const f = u - seg;
      const p0 = pts[seg];
      const p1 = pts[seg + 1];
      const x = p0[0] + (p1[0] - p0[0]) * f;
      const y = p0[1] + (p1[1] - p0[1]) * f;
      const k = i / samples;
      let r = radii[0];
      if (radii.length > 2) {
        const ri = k * (radii.length - 1);
        const si = Math.min(radii.length - 2, Math.floor(ri));
        const rf = ri - si;
        r = radii[si] + (radii[si + 1] - radii[si]) * rf;
      }
      const c = k < 0.5 ? '#9a4418' : k < 0.8 ? '#ec8434' : '#ffdfa0';
      // A dark outline separates overlapping branches so the antler shape reads.
      ctx.fillStyle = 'rgba(18,8,4,0.55)';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.7, r + 0.9), 0, TAU);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.45, r), 0, TAU);
      ctx.fill();
      if (k > 0.4) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.10 * pulse;
        ctx.fillStyle = '#ffc25e';
        ctx.beginPath();
        ctx.arc(x, y, r * 2.2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------- legs

  _drawLeg(ctx, x, dx, dy, scale, t, phase, far = false) {
    const gait = Math.sin(this.gait + phase) * (this.state === 'idle' ? 1.4 : 3.5);
    const lift = Math.max(0, Math.sin(this.gait + phase)) * (this.state === 'idle' ? 1.5 : 4);
    const baseY = -4 + dy;
    const hx = x + dx;
    const hy = baseY - 46 * scale + this.breathe * 0.4;
    const front = x > 20;
    const kneeX = hx + (front ? 2 : -4) * scale + gait * 0.4;
    const kneeY = baseY - 30 * scale;
    const fetX = kneeX + (front ? 3 : -4) * scale + gait * 0.7;
    const fetY = baseY - 9 * scale - lift;
    const hoofX = fetX + gait * 0.3;
    const hoofY = baseY - lift;

    const alpha = far ? this.fade * 0.5 : this.fade;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    const ug = ctx.createLinearGradient(hx, hy, kneeX, kneeY);
    ug.addColorStop(0, far ? '#2a1e3a' : '#44305e');
    ug.addColorStop(1, '#1c1328');
    ctx.strokeStyle = ug;
    ctx.lineWidth = 10.5 * scale;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo((hx + kneeX) / 2 + 1, (hy + kneeY) / 2, kneeX, kneeY);
    ctx.stroke();

    ctx.strokeStyle = far ? '#241a32' : '#33234a';
    ctx.lineWidth = 6.2 * scale;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.quadraticCurveTo(kneeX + (fetX - kneeX) * 0.4, kneeY + 9, fetX, fetY);
    ctx.stroke();

    // Hoof, cloven.
    ctx.fillStyle = far ? '#0d0912' : '#0a070e';
    ctx.beginPath();
    ctx.moveTo(fetX - 2.8 * scale, fetY);
    ctx.quadraticCurveTo(hoofX - 2.2 * scale, hoofY + 1, hoofX - 1.1 * scale, hoofY + 3.6);
    ctx.lineTo(hoofX + 2.0 * scale, hoofY + 3.6);
    ctx.quadraticCurveTo(hoofX + 2.8 * scale, hoofY + 1, fetX + 2.8 * scale, fetY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(100,66,132,0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(hoofX, hoofY + 0.4);
    ctx.lineTo(hoofX, hoofY + 3.4);
    ctx.stroke();
    // A faint ember glint at the hoof.
    ctx.fillStyle = 'rgba(220,150,90,0.35)';
    ctx.beginPath();
    ctx.arc(hoofX + 1.0, hoofY + 1.2, 0.7, 0, TAU);
    ctx.fill();

    // Spectral fade at the hoof.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fg = ctx.createRadialGradient(hoofX, hoofY + 1, 0, hoofX, hoofY + 1, 8);
    fg.addColorStop(0, `rgba(110,70,170,${0.16 * this.fade})`);
    fg.addColorStop(1, 'rgba(60,30,100,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(hoofX, hoofY + 1, 8, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Knee highlight.
    ctx.fillStyle = 'rgba(168,122,226,0.26)';
    ctx.beginPath();
    ctx.arc(kneeX, kneeY, 3.8 * scale, 0, TAU);
    ctx.fill();

    // Front rim on the near legs.
    if (!far) {
      ctx.strokeStyle = 'rgba(180,136,240,0.36)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(kneeX + 2.4, kneeY + 2);
      ctx.quadraticCurveTo(kneeX + 2.2, kneeY + 12, fetX + 1.8, fetY);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- tail & wisps

  _drawTail(ctx, t) {
    // A short solid tail, then the spectral strands.
    ctx.save();
    ctx.fillStyle = '#2e2142';
    ctx.beginPath();
    ctx.moveTo(-48, -42);
    ctx.quadraticCurveTo(-58, -48, -61, -58);
    ctx.quadraticCurveTo(-54, -54, -46, -46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(130,88,190,${0.32 * this.fade})`;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-48, -38 + i * 2);
      ctx.quadraticCurveTo(-64 + Math.sin(t * 1.3 + i) * 4, -44 - i * 4, -76 + Math.sin(t + i) * 3, -56 - i * 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawWisps(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const bx = -36 + i * 11;
      const by = -54 + Math.sin(i * 0.9) * 4;
      const a = t * 0.9 + i * 1.2;
      const h = 14 + (i % 3) * 7;
      const g = ctx.createLinearGradient(bx, by, bx + Math.sin(a) * 10, by - h);
      g.addColorStop(0, 'rgba(130,88,190,0.30)');
      g.addColorStop(0.5, 'rgba(96,64,150,0.16)');
      g.addColorStop(1, 'rgba(64,42,110,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + Math.sin(a) * 6, by - h * 0.5, bx + Math.sin(a + 1) * 10, by - h);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(0, -36, 2, 0, -36, 34);
    g.addColorStop(0, `rgba(150,100,220,${0.08 * this.fade})`);
    g.addColorStop(1, 'rgba(80,40,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -36, 38, 24, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- eyes

  _drawEyes(ctx, t) {
    const pulse = 0.72 + 0.28 * Math.sin(t * 2.3);
    const eyes = [
      { x: 66, y: -76, rx: 3.0, ry: 1.85, near: true },
      { x: 59, y: -75, rx: 2.2, ry: 1.35, near: false },
    ];
    for (const e of eyes) {
      ctx.fillStyle = 'rgba(4,2,7,0.9)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, e.rx * 1.5, e.ry * 1.6, -0.15, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, 15);
      g.addColorStop(0, `rgba(255,242,200,${0.95 * pulse})`);
      g.addColorStop(0.3, `rgba(255,160,70,${0.7 * pulse})`);
      g.addColorStop(1, 'rgba(180,60,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 15, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = e.near ? '#ffd078' : '#e6903c';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, e.rx, e.ry, -0.15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2a0d04';
      ctx.beginPath();
      ctx.ellipse(e.x + 0.2, e.y, e.rx * 0.28, e.ry * 0.75, -0.15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,225,0.95)';
      ctx.beginPath();
      ctx.arc(e.x - e.rx * 0.35, e.y - e.ry * 0.3, 0.55, 0, TAU);
      ctx.fill();
    }
  }
}
