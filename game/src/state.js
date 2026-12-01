// The run: the clock that turns dusk into night, the Keeper's needs, the
// objective and the outcome. Numbers only — drawing, input and audio live
// elsewhere. Every value here is plain so the HUD can read it directly.

import { clamp } from './config.js';

export const DUSK_LENGTH = 252; // 4:12 of twilight, as promised by the HUD
export const NIGHT_LENGTH = 216;
export const SHRINE_TOTAL = 3;

export class Run {
  constructor() {
    this.inventory = { ember: 2, glowcap: 3, moonwood: 1, resin: 0 };
    this.health = 100;
    this.maxHealth = 100;
    this.hunger = 74;
    this.maxHunger = 100;
    this.lantern = 100;
    this.maxLantern = 100;
    this.elapsed = 0;
    this.phase = 'dusk';
    this.status = 'playing';
    this.shrinesLit = 0;
    this.ritual = 0; // 0..1 dawn-signal activation
    this.threat = false;
    this.invuln = 0;
    this.hurtFlash = 0;
    this.stats = { gathered: 0, built: 0, hitsTaken: 0, shrinesRaised: 0, used: 0 };
    this.events = [];
    this.flags = {
      warnedHunger: false,
      warnedLantern: false,
      nightBegan: false,
      dawnBroke: false,
      firstGather: false,
      firstBuild: false,
      firstSighting: false,
    };
  }

  get nightfall() {
    return Math.max(0, DUSK_LENGTH - this.elapsed);
  }

  /** 0 at bright twilight .. 1 in the deep of the long night. */
  get darkness() {
    if (this.phase === 'dusk') {
      const t = clamp((this.elapsed - (DUSK_LENGTH - 30)) / 30, 0, 1);
      return 0.16 + t * t * 0.5;
    }
    if (this.phase === 'night') return 0.86;
    return 0.26;
  }

  get isNight() {
    return this.phase === 'night';
  }

  get phaseLabel() {
    if (this.phase === 'dusk') return this.elapsed > DUSK_LENGTH - 60 ? 'Duskfall' : 'Twilight';
    if (this.phase === 'night') return 'The Long Night';
    return 'Dawn';
  }

  emit(text, tone = 'info') {
    this.events.push({ text, tone });
  }

  add(item, n = 1) {
    this.inventory[item] = Math.max(0, (this.inventory[item] || 0) + n);
  }

  canAfford(cost) {
    return Object.entries(cost).every(([item, n]) => (this.inventory[item] || 0) >= n);
  }

  spend(cost) {
    if (!this.canAfford(cost)) return false;
    for (const [item, n] of Object.entries(cost)) this.inventory[item] -= n;
    return true;
  }

  heal(n) {
    this.health = clamp(this.health + n, 0, this.maxHealth);
  }

  feed(n) {
    this.hunger = clamp(this.hunger + n, 0, this.maxHunger);
  }

  fuel(n) {
    this.lantern = clamp(this.lantern + n, 0, this.maxLantern);
  }

  /** Returns the damage actually taken (0 while invulnerable). */
  damage(amount) {
    if (this.status !== 'playing') return 0;
    if (this.invuln > 0) return 0;
    this.health = Math.max(0, this.health - amount);
    this.invuln = 0.85;
    this.hurtFlash = 1;
    this.stats.hitsTaken += 1;
    if (this.health <= 0) {
      this.health = 0;
      this.status = 'lost';
      this.emit('The lantern gutters out.', 'bad');
    }
    return amount;
  }

  update(dt) {
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.8);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.status !== 'playing') return;

    this.elapsed += dt;
    if (this.phase === 'dusk' && this.elapsed >= DUSK_LENGTH) {
      this.phase = 'night';
      this.flags.nightBegan = true;
      this.emit('Nightfall. The Hollow wakes.', 'bad');
    } else if (this.phase === 'night' && this.elapsed >= DUSK_LENGTH + NIGHT_LENGTH) {
      this.phase = 'dawn';
      this.flags.dawnBroke = true;
      this.emit('Dawn bleeds through the trees.', 'good');
    }

    const night = this.isNight ? 1.18 : 1;
    this.hunger = Math.max(0, this.hunger - dt * 0.34 * night);
    this.lantern = Math.max(0, this.lantern - dt * (this.isNight ? 0.62 : 0.36));
    if (this.hunger <= 0) this.health = Math.max(0, this.health - dt * 1.5);
    if (this.lantern <= 0) this.health = Math.max(0, this.health - dt * 0.8);

    if (this.health <= 0) {
      this.health = 0;
      this.status = 'lost';
      this.emit('The lantern gutters out.', 'bad');
    }

    if (!this.flags.warnedHunger && this.hunger < 26) {
      this.flags.warnedHunger = true;
      this.emit('Hunger gnaws. Eat a glowcap.', 'warn');
    }
    if (!this.flags.warnedLantern && this.lantern < 22) {
      this.flags.warnedLantern = true;
      this.emit('The lantern is failing.', 'warn');
    }
  }
}
