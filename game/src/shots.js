// Deterministic screenshot compositions. A shot is a real frame of the real game
// with the simulation frozen — no compositing, no borrowed art. `?shot=gateN`
// only arranges state the game could actually reach on its own:
//   * HUD shrine count == number of lit shrine sites
//   * a shrine prompt only ever points at an UNLIT shrine, inside its 104px reach
//   * a resource prompt only appears with a matching node inside 62px
//   * the Hollow never stands inside a lit shrine's 190px exclusion radius
// tools/verify-shots.mjs asserts all four from the live page state.

import { VIEW } from './config.js';
import { DUSK_LENGTH } from './state.js';
import { SHRINE_COST, costText } from './crafting.js';

const RESET_INVENTORY = { ember: 2, glowcap: 3, moonwood: 1, resin: 0 };
const RESOURCE_REACH = 62;
const SHRINE_REACH = 104;
const LIGHT_RADIUS = 190;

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
  hollow.hp = hollow.maxHp;
  hollow.downed = false;
  hollow.gait = 0.6;
  hollow.state = 'patrol';
  hollow.stateTime = 0;
  hollow.blockedBy = null;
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

/** Light a shrine and keep the HUD counter honest. */
function light(world, run, id) {
  for (const s of world.shrineSites) {
    if (s.id !== id) continue;
    s.lit = true;
    s.burn = 1;
    run.shrinesLit = world.shrineSites.filter((x) => x.lit).length;
  }
}

const shrinePrompt = (world, player, id, enabled) => {
  const site = world.shrineSites.find((s) => s.id === id);
  return {
    kind: 'shrine',
    ref: site,
    dist: Math.hypot(player.x - site.x, player.y - site.y),
    verb: 'Raise',
    label: site.name,
    enabled,
    costText: costText(SHRINE_COST),
  };
};

const SHOTS = {
  gate1(game) {
    const { run, player, hollow, camera, hud, world } = base(game);
    player.x = 1320; player.y = 1160; player.scale = 1.35;
    player.photoPose = true; player.walkPhase = 1.15; player.facing = 0.5;
    run.health = 82; run.hunger = 64; run.lantern = 76;
    addNode(world, 'ember', 1348, 1178, 1.05);
    hollow.x = 1580; hollow.y = 1060; hollow.dir = -1;
    hollow.state = 'stalk'; hollow.gait = 0.6; hollow.alert = 1;
    camera.set(1420, 1105); camera.zoom = VIEW.scale;
    hud.setPrompt({ kind: 'resource', verb: 'Gather', label: 'Ember Shard', enabled: true }, 0);
  },

  gate2(game) {
    const { run, player, hollow, camera, hud } = base(game);
    player.x = 1620; player.y = 1290; player.scale = 1.3;
    player.photoPose = true; player.walkPhase = 2.4; player.facing = 0.4;
    run.health = 88; run.hunger = 70; run.lantern = 84;
    hollow.x = 1980; hollow.y = 1120; hollow.dir = -1; hollow.state = 'patrol'; hollow.gait = 1.1;
    camera.set(1690, 1300); camera.zoom = 1.02;
    hud.clearPrompt();
  },

  gate3(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    light(world, run, 'moss');
    run.inventory = { ember: 5, glowcap: 4, moonwood: 6, resin: 3 };
    run.health = 90; run.hunger = 62; run.lantern = 71;
    structures.add('barricade', 622, 828);
    const snare = structures.add('snare', 704, 920);
    snare.armed = true;
    addNode(world, 'ember', 762, 864, 1.05);
    player.x = 720; player.y = 848; player.scale = 1.3;
    player.facing = 0.1; player.gather = 0.6;
    hollow.x = 1010; hollow.y = 700; hollow.dir = -1; hollow.state = 'stalk'; hollow.alert = 0.8;
    camera.set(742, 828); camera.zoom = 1.34;
    hud.setPrompt({ kind: 'resource', verb: 'Gather', label: 'Ember Shard', enabled: true }, 0.42);
  },

  gate4(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    light(world, run, 'ash'); // lit far off-camera: HUD reads 1/3, this Moss Altar is still dark
    run.inventory = { ember: 3, glowcap: 4, moonwood: 4, resin: 0 }; // no resin: prompt is disabled
    run.health = 74; run.hunger = 51; run.lantern = 68;
    run.elapsed = DUSK_LENGTH - 44;
    structures.add('barricade', 828, 792);
    const snare = structures.add('snare', 626, 790);
    snare.armed = true;
    player.x = 716; player.y = 812; player.scale = 1.32; player.facing = -0.5;
    hollow.x = 1030; hollow.y = 700; hollow.dir = -1; hollow.state = 'stalk'; hollow.alert = 0.85;
    camera.set(748, 800); camera.zoom = 1.18;
    hud.setPrompt(shrinePrompt(world, player, 'moss', false), 0);
    hud.toast('Not enough resin to raise the altar.', 'warn', 4000);
  },

  gate5(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    light(world, run, 'moss'); // the beacon burns far up the wood; this fight is at the Ash Circle
    run.inventory = { ember: 2, glowcap: 2, moonwood: 3, resin: 1 };
    run.health = 61; run.hunger = 48; run.lantern = 43;
    run.hurtFlash = 0.55;
    structures.add('snare', 700, 1600);
    addNode(world, 'resin', 846, 1600, 1.05);
    player.x = 818; player.y = 1572; player.scale = 1.32;
    player.dodge = 0.1; player.dodgeDir = { x: 1, y: -0.2 }; player.facing = 0.2;
    hollow.x = 778; hollow.y = 1540; hollow.dir = 1;
    hollow.state = 'lunge'; hollow.stateTime = 0.05; hollow.attackGlow = 1; hollow.alert = 1;
    camera.set(798, 1470); camera.zoom = 1.45;
    hud.setPrompt({ kind: 'resource', verb: 'Gather', label: 'Resin', enabled: true }, 0);
  },

  gate6(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    run.phase = 'night';
    run.elapsed = DUSK_LENGTH + 52;
    light(world, run, 'ridge');
    light(world, run, 'ash'); // Moss Altar is the last one left
    run.inventory = { ember: 4, glowcap: 1, moonwood: 5, resin: 2 };
    run.health = 58; run.hunger = 39; run.lantern = 37;
    structures.add('barricade', 800, 780);
    const bar = structures.add('barricade', 646, 838);
    bar.hp = 44;
    const snare = structures.add('snare', 690, 890);
    snare.armed = true;
    player.x = 740; player.y = 806; player.scale = 1.3; player.facing = -0.3;
    hollow.x = 960; hollow.y = 860; hollow.dir = -1;
    hollow.state = 'chase'; hollow.stateTime = 1.4; hollow.alert = 1;
    camera.set(770, 812); camera.zoom = 1.2;
    hud.setPrompt(shrinePrompt(world, player, 'moss', true), 0.3);
  },

  gate7(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    run.phase = 'night';
    run.elapsed = DUSK_LENGTH + 96;
    light(world, run, 'moss');
    light(world, run, 'ash'); // Ridge Stone is dark, and the Keeper is short of ember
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
    hud.setPrompt(shrinePrompt(world, player, 'ridge', false), 0);
    hud.setThreat('It is breaking your barricade', true);
  },

  /** Close-up: the Hollow stalking out of the fog, eyes first. */
  hollowclose(game) {
    const { run, player, hollow, camera, hud } = base(game);
    run.phase = 'night';
    run.elapsed = DUSK_LENGTH + 40;
    run.health = 52; run.hunger = 44; run.lantern = 27;
    player.x = 1240; player.y = 1150; player.scale = 1.32;
    player.photoPose = true; player.walkPhase = 0.2; player.facing = 0.45;
    hollow.x = 1495; hollow.y = 1075; hollow.dir = -1;
    hollow.state = 'stalk'; hollow.stateTime = 1.2; hollow.gait = 0.5;
    hollow.alert = 1; hollow.attackGlow = 0;
    camera.set(1360, 1090); camera.zoom = 1.5;
    hud.clearPrompt();
    hud.setThreat('The Hollow is hunting you', true);
  },

  gate8(game) {
    const { run, player, hollow, camera, hud, world, structures } = base(game);
    // The cover frame: all three beacons burning, the Keeper at the ruins with
    // the Dawn Signal half-kindled, and the Hollow closing in from the dark.
    run.elapsed = DUSK_LENGTH - 96;
    run.shrinesLit = 3;
    for (const s of world.shrineSites) { s.lit = true; s.burn = 1; }
    run.inventory = { ember: 3, glowcap: 2, moonwood: 4, resin: 1 };
    run.health = 76; run.hunger = 58; run.lantern = 71;
    const snare = structures.add('snare', 1975, 1615);
    snare.armed = true;
    structures.add('barricade', 1930, 1500);
    player.x = 2050; player.y = 1560; player.scale = 1.35;
    player.photoPose = true; player.walkPhase = 0.4; player.facing = 0.55;
    hollow.x = 1850; hollow.y = 1470; hollow.dir = 1;
    hollow.state = 'stalk'; hollow.gait = 1.2; hollow.alert = 1;
    camera.set(1860, 1400); camera.zoom = 1.12;
    hud.setPrompt({ kind: 'dawn', verb: 'Kindle', label: 'the Dawn Signal', enabled: true }, 0.62);
    hud.setRitual(0.62);
  },
};

export function applyShot(name, game) {
  const shot = SHOTS[name];
  if (!shot) return false;
  shot(game);
  // Seed presence instantly so a frozen frame shows the same dread the live
  // game builds over a second of approach.
  const { hollow, player, scene } = game;
  if (scene && hollow && player) {
    const d = Math.hypot(hollow.x - player.x, hollow.y - player.y);
    const near = Math.max(0, Math.min(1, 1 - d / 920));
    const hunt = ['chase', 'windup', 'lunge', 'smash'].includes(hollow.state) ? 0.16 : 0;
    scene.presence = Math.max(0, Math.min(1, Math.pow(near, 1.35) * 0.94 + hunt));
  }
  return true;
}

/** The invariants the verifier checks after applyShot(). Kept here so the rules
 *  and the presets live in one file. */
export const SHOT_RULES = { RESOURCE_REACH, SHRINE_REACH, LIGHT_RADIUS };
