// What the Keeper can do right now: the nearest thing worth pressing E on, how
// far the hold has got, and what happens when it finishes. Pure simulation —
// the HUD only reads `target` and `progress`.

import { SHRINE_COST, costText } from './crafting.js';

const RESOURCE_NAMES = {
  ember: 'Ember Shard',
  glowcap: 'Glowcap',
  moonwood: 'Moonwood',
  resin: 'Resin',
};

export class Interaction {
  constructor(world, structures, run) {
    this.world = world;
    this.structures = structures;
    this.run = run;
    this.target = null;
    this.progress = 0;
    this.holdTime = 0;
    this.events = [];
    this.cooldown = 0;
  }

  scan(player) {
    let best = null;
    let bestD = Infinity;
    const consider = (t) => {
      if (!t) return;
      if (t.dist < bestD) { bestD = t.dist; best = t; }
    };

    for (const r of this.world.resources) {
      if (r.taken) continue;
      const d = Math.hypot(player.x - r.x, player.y - r.y);
      if (d < 62) {
        consider({
          kind: 'resource',
          ref: r,
          dist: d,
          verb: 'Gather',
          label: RESOURCE_NAMES[r.kind] || r.kind,
          hold: 0.55,
          enabled: true,
          tone: r.kind,
        });
      }
    }

    for (const site of this.world.shrineSites || []) {
      if (site.lit) continue;
      const d = Math.hypot(player.x - site.x, player.y - site.y);
      if (d < 104) {
        const affordable = this.run.canAfford(SHRINE_COST);
        consider({
          kind: 'shrine',
          ref: site,
          dist: d,
          verb: 'Raise',
          label: site.name,
          hold: 2.0,
          enabled: affordable,
          costText: costText(SHRINE_COST),
          tone: 'shrine',
        });
      }
    }

    const ruins = this.world.ruins;
    if (ruins && this.run.shrinesLit >= 3) {
      const d = Math.hypot(player.x - ruins.x, player.y - (ruins.y + 30));
      if (d < 130) {
        consider({
          kind: 'dawn',
          ref: ruins,
          dist: d,
          verb: 'Kindle',
          label: 'the Dawn Signal',
          hold: 4.0,
          enabled: true,
          tone: 'dawn',
        });
      }
    }

    // The nearest large object always wins, but a resource at your feet beats a
    // shrine two steps away.
    if (best && this.target && best.kind === this.target.kind && best.ref === this.target.ref) {
      this.target.dist = best.dist;
    } else {
      this.target = best;
      this.progress = 0;
    }
    return this.target;
  }

  update(dt, player, input) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const target = this.scan(player);
    if (!target) {
      this.progress = 0;
      return null;
    }
    if (!target.enabled) {
      if (input.pressed.has('e') && this.cooldown <= 0) {
        this.cooldown = 0.5;
        this.events.push({ type: 'blocked', target });
      }
      this.progress = 0;
      return target;
    }
    const holding = input.down.has('e');
    if (!holding || player.moving) {
      this.progress = Math.max(0, this.progress - dt * 2.4);
      return target;
    }
    this.progress = Math.min(1, this.progress + dt / target.hold);
    if (this.progress >= 1) {
      this.progress = 0;
      this.events.push({ type: 'complete', target });
      this.target = null;
      this.cooldown = 0.3;
    }
    return target;
  }

  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
