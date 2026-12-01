// Deterministic screenshot compositions. A shot is a real frame of the real game
// with the simulation frozen — no compositing, no borrowed art. `?shot=gateN`
// only arranges state that the game could reach on its own.

import { VIEW } from './config.js';
import { DUSK_LENGTH } from './state.js';

const RESET_INVENTORY = { ember: 2, glowcap: 3, moonwood: 1, resin: 0 };

function base(game) {
  const { run, player, hollow, camera, structures, world, hud } = game;
  run.phase = 'dusk';
  run.elapsed = 0;
  run.shrinesLit = 0;
  run.status = 'playing';
  run.inventory = { ...RESET_INVENTORY };
  run.health = 100;
  run.hunger = 74;
  run.lantern = 100;
  run.hurtFlash = 0;
  run.threat = false;
  for (const s of world.shrineSites) { s.lit = false; s.burn = 0; }
  structures.items.length = 0;
  world.colliders = world.colliders.filter((c) => !c.structure);
  for (const r of world.resources) r.taken = false;
  player.photoPose = false;
  player.gather = 0;
  player.dodge = 0;
  player.moving = false;
  player.hidden = false;
  hollow.attackGlow = 0;
  hollow.alert = 0.3;
  camera.zoom = VIEW.scale;
  hud.setRitual(0);
  hud.clearPrompt();
  hud.setThreat('The Hollow is near', false);
  return game;
}

function addNode(world, kind, x, y, scale = 1) {
  const node = { kind, x, y, amount: 1, scale, seed: 4242 + x, taken: false };
  world.resources.push(node);
  return node;
}

const SHOTS = {
  gate1(game) {
    const { run, player, hollow, camera, hud } = base(game);
    player.x = 1320; player.y = 1160; player.scale = 1.35;
    player.photoPose = true; player.walkPhase = 1.15; player.facing = 0.5;
    run.health = 82; run.hunger = 64; run.lantern = 76;
    run.elapsed = DUSK_LENGTH - 252;
    hollow.x = 1580; hollow.y = 1060; hollow.dir = -1;
    hollow.state = 'stalk'; hollow.gait = 0.6; hollow.alert = 1;
    camera.set(1420, 1105); camera.zoom = VIEW.scale;
    hud.setPrompt({ kind: 'resource', verb: 'Gather', label: 'Ember Shard', enabled: true }, 0);
  },

  gate2(game) {
    const { run, player, hollow, camera, hud } = base(game);
    player.x = 1952; player.y = 1392; player.scale = 1.3;
    player.photoPose = true; player.walkPhase = 2.4; player.facing = 0.4;
    run.health = 88; run.hunger = 70; run.lantern = 84;
    hollow.x = 2230; hollow.y = 1600; hollow.dir = -1; hollow.state = 'patrol'; hollow.gait = 1.1;
    camera.set(2000, 1330); camera.zoom = 1.02;
    hud.clearPrompt();
  },

  gate3(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    const site = world.shrineSites[0];
    site.lit = true; site.burn = 1;
    run.shrinesLit = 1;
    run.inventory = { ember: 5, glowcap: 4, moonwood: 6, resin: 3 };
    run.health = 90; run.hunger = 62; run.lantern = 71;
    structures.add('barricade', 622, 828);
    const snare = structures.add('snare', 704, 920);
    snare.armed = true;
    addNode(world, 'ember', 762, 864, 1.05);
    player.x = 720; player.y = 848; player.scale = 1.3;
    player.facing = 0.1; player.gather = 0.6;
    hollow.x = 1010; hollow.y = 660; hollow.dir = -1; hollow.state = 'stalk'; hollow.alert = 0.8;
    camera.set(742, 828); camera.zoom = 1.34;
    hud.setPrompt({ kind: 'resource', verb: 'Gather', label: 'Ember Shard', enabled: true }, 0.42);
  },

  gate4(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    const site = world.shrineSites[0];
    site.lit = true; site.burn = 1;
    run.shrinesLit = 1;
    run.inventory = { ember: 3, glowcap: 4, moonwood: 4, resin: 0 };
    run.health = 74; run.hunger = 51; run.lantern = 68;
    run.elapsed = DUSK_LENGTH - 44;
    structures.add('barricade', 828, 792);
    const snare = structures.add('snare', 626, 790);
    snare.armed = true;
    player.x = 716; player.y = 812; player.scale = 1.32; player.facing = -0.5;
    hollow.x = 1010; hollow.y = 700; hollow.dir = -1; hollow.state = 'stalk'; hollow.alert = 0.85;
    camera.set(748, 800); camera.zoom = 1.18;
    hud.setPrompt({ kind: 'shrine', verb: 'Raise', label: 'Moss Altar', enabled: false, costText: '2 Moonwood · 2 Ember · 1 Resin' }, 0);
    hud.toast('The Hollow is near', 'warn', 4000);
  },

  gate5(game) {
    const { run, player, hollow, camera, hud, structures, world } = base(game);
    const site = world.shrineSites[2];
    site.lit = true; site.burn = 1;
    run.shrinesLit = 1;
    run.inventory = { ember: 2, glowcap: 2, moonwood: 3, resin: 1 };
    run.health = 61; run.hunger = 48; run.lantern = 43;
    run.hurtFlash = 0.55;
    structures.add('snare', 704, 1580);
    player.x = 812; player.y = 1566; player.scale = 1.32;
    player.dodge = 0.12; player.dodgeDir = { x: 1, y: -0.2 }; player.facing = 0.2;
    hollow.x = 762; hollow.y = 1532; hollow.dir = 1;
    hollow.state = 'lunge'; hollow.stateTime = 0.16; hollow.attackGlow = 1; hollow.alert = 1;
    camera.set(776, 1548); camera.zoom = 1.3;
    hud.setPrompt({ kind: 'resource', verb: 'Gather', label: 'Resin', enabled: true }, 0);
  },

  gate6(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    run.phase = 'night';
    run.elapsed = DUSK_LENGTH + 52;
    run.shrinesLit = 2;
    for (const s of world.shrineSites) { s.lit = s.id !== 'ridge'; s.burn = s.lit ? 1 : 0; }
    run.inventory = { ember: 4, glowcap: 1, moonwood: 5, resin: 2 };
    run.health = 58; run.hunger = 39; run.lantern = 37;
    structures.add('barricade', 812, 822);
    const bar = structures.add('barricade', 640, 852);
    bar.hp = 44;
    const snare = structures.add('snare', 700, 880);
    snare.armed = true;
    player.x = 748; player.y = 872; player.scale = 1.3; player.facing = -0.3;
    hollow.x = 918; hollow.y = 742; hollow.dir = -1;
    hollow.state = 'chase'; hollow.stateTime = 1.4; hollow.alert = 1;
    camera.set(768, 838); camera.zoom = 1.2;
    hud.setPrompt({ kind: 'shrine', verb: 'Raise', label: 'Moss Altar', enabled: true, costText: '2 Moonwood · 2 Ember · 1 Resin' }, 0.3);
  },

  gate7(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    run.phase = 'night';
    run.elapsed = DUSK_LENGTH + 96;
    run.shrinesLit = 2;
    for (const s of world.shrineSites) { s.lit = s.id !== 'moss'; s.burn = s.lit ? 1 : 0; }
    run.inventory = { ember: 1, glowcap: 0, moonwood: 2, resin: 1 };
    run.health = 44; run.hunger = 24; run.lantern = 28;
    structures.add('barricade', 1880, 620);
    const bar = structures.add('barricade', 1770, 600);
    bar.hp = 22;
    player.x = 1806; player.y = 636; player.scale = 1.3; player.facing = 0.3;
    hollow.x = 1746; hollow.y = 566; hollow.dir = 1;
    hollow.state = 'smash'; hollow.stateTime = 0.6; hollow.alert = 1;
    hollow.blockedBy = bar; hollow.smashTimer = 0.4;
    camera.set(1800, 606); camera.zoom = 1.22;
    hud.setPrompt({ kind: 'shrine', verb: 'Raise', label: 'Ridge Stone', enabled: false, costText: '2 Moonwood · 2 Ember · 1 Resin' }, 0);
    hud.setThreat('It is breaking your barricade', true);
  },

  gate8(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    run.elapsed = DUSK_LENGTH - 250;
    run.shrinesLit = 1;
    const site = world.shrineSites[2];
    site.lit = true; site.burn = 0.9;
    run.inventory = { ember: 3, glowcap: 2, moonwood: 4, resin: 1 };
    run.health = 76; run.hunger = 58; run.lantern = 71;
    player.x = 1320; player.y = 1160; player.scale = 1.35;
    player.photoPose = true; player.walkPhase = 1.15; player.facing = 0.5;
    hollow.x = 1580; hollow.y = 1060; hollow.dir = -1;
    hollow.state = 'stalk'; hollow.gait = 0.6; hollow.alert = 1;
    const snare = structures.add('snare', 1462, 1216);
    snare.armed = true;
    structures.add('barricade', 1210, 1120);
    camera.set(1420, 1105); camera.zoom = VIEW.scale;
    hud.setPrompt({ kind: 'resource', verb: 'Gather', label: 'Ember Shard', enabled: true }, 0.35);
  },
};

export function applyShot(name, game) {
  const shot = SHOTS[name];
  if (!shot) return false;
  shot(game);
  return true;
}
