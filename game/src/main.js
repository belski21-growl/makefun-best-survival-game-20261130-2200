// EMBERFALL: The Last Lantern — entry point and game loop.
// Owns the run state machine (title -> play -> pause -> end), wires input to the
// simulation, and keeps the HUD in sync. Rendering is delegated to Scene.

import { VIEW, clamp, lerp } from './config.js';
import { Input } from './input.js';
import { World } from './world.js';
import { Keeper } from './player.js';
import { Hollow } from './hollow.js';
import { Camera } from './camera.js';
import { Particles } from './particles.js';
import { Lighting } from './lighting.js';
import { Hud } from './hud.js';
import { Scene } from './render.js';
import { PresenceAudio } from './audio.js';
import { Run, DUSK_LENGTH, NIGHT_LENGTH, SHRINE_TOTAL } from './state.js';
import { Structures } from './structures.js';
import { Interaction } from './interact.js';
import { RECIPES, SHRINE_COST } from './crafting.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 20261201;
const dpr = Math.min(2, window.devicePixelRatio || 1);

const input = new Input();
const run = new Run();
const world = new World(seed);
const structures = new Structures(world);
const player = new Keeper(1290, 1180);
const hollow = new Hollow(1960, 1390);
const camera = new Camera(world.w / 2, world.h / 2);
camera.zoom = VIEW.scale;
const particles = new Particles(680);
const lighting = new Lighting();
const hud = new Hud();
const audio = new PresenceAudio();
const scene = new Scene(ctx, canvas, world, player, hollow, camera, particles, lighting, structures, run);
const interaction = new Interaction(world, structures, run);

let w = 0;
let h = 0;
let mode = 'title'; // title | play | paused | ended
let buildId = null;
let elapsed = 0;
let hudTimer = 0;
let started = false;
let photo = false;

function resize() {
  w = window.innerWidth;
  h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  scene.resize(w, h, dpr);
}

/** Keep the view inside the world. The Ash Circle sits close to the south edge,
 *  and an unclamped follow camera shows the map boundary as a hard rectangle. */
function clampCamera() {
  const halfW = w / (2 * camera.zoom);
  const halfH = h / (2 * camera.zoom);
  const minX = Math.min(halfW, world.w / 2);
  const minY = Math.min(halfH, world.h / 2);
  camera.x = clamp(camera.x, minX, Math.max(minX, world.w - halfW));
  camera.y = clamp(camera.y, minY, Math.max(minY, world.h - halfH));
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ run flow

function startRun() {
  if (started) return;
  started = true;
  mode = 'play';
  hud.showTitle(false);
  hud.hideEnd();
  audio.start();
  hud.toast('Gather ember, moonwood and resin. Raise the three beacons.', 'info', 4200);
}

function restart() {
  const url = new URL(location.href);
  url.searchParams.delete('shot');
  location.replace(url.toString());
}

function finish(win) {
  if (mode === 'ended') return;
  mode = 'ended';
  run.status = win ? 'won' : 'lost';
  hud.setRitual(0);
  audio.duck();
  hud.showEnd(win, { ...run.stats, shrinesLit: run.shrinesLit });
  if (win) {
    particles.burst('ember', world.ruins.x, world.ruins.y + 10, 60, { speed: 200, size: 2.4, life: 2.2 });
    particles.burst('wisp', world.ruins.x, world.ruins.y, 30, { speed: 120, size: 4, life: 2.6 });
  }
}

// ------------------------------------------------------------------ actions

function eat() {
  if (run.inventory.glowcap <= 0) {
    hud.toast('No glowcaps left.', 'warn', 1600);
    return;
  }
  run.add('glowcap', -1);
  run.feed(23);
  run.fuel(6);
  run.stats.used += 1;
  hud.toast('Glowcap eaten. Warmth spreads.', 'good', 1700);
  scene.addFloater(player.x, player.y - 84, '+23 hunger', '180,255,225');
  particles.burst('spore', player.x, player.y - 40, 6, { speed: 26, size: 1.4, life: 1.1 });
}

function flare() {
  if (run.lantern < 20) {
    hud.toast('The lantern is too low to flare.', 'warn', 1800);
    return;
  }
  run.lantern -= 20;
  hollow.repel(player.x, player.y, 300);
  hollow.damage(8);
  camera.addTrauma(0.3);
  particles.burst('ember', player.x, player.y - 30, 26, { speed: 210, size: 2.2, life: 0.9 });
  particles.burst('wisp', player.x, player.y - 24, 12, { speed: 120, size: 3, life: 1.2 });
  hud.toast('You throw a fistful of fire. It recoils.', 'good', 1800);
}

function selectRecipe(id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return;
  if (!run.canAfford(recipe.cost)) {
    hud.toast(`Not enough materials for ${recipe.name}.`, 'warn', 1700);
    return;
  }
  if (recipe.kind === 'use') {
    run.spend(recipe.cost);
    run.fuel(55);
    run.stats.used += 1;
    hud.toast('You drink the draught. The lantern flares back to life.', 'good', 2100);
    scene.addFloater(player.x, player.y - 84, '+55 lantern', '255,224,150');
    particles.burst('ember', player.x + 11, player.y - 20, 14, { speed: 40, size: 1.2, life: 0.9 });
    return;
  }
  buildId = buildId === id ? null : id;
  hud.setBuildSelection(buildId);
  if (buildId) hud.toast(`${recipe.name}: click the ground to place. Esc to cancel, P to pause.`, 'info', 2200);
}

function ghostAt() {
  const recipe = RECIPES.find((r) => r.id === buildId);
  if (!recipe) return null;
  const p = camera.screenToWorld(input.mouse.x, input.mouse.y, w, h);
  let dx = p.x - player.x;
  let dy = p.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d > recipe.reach) {
    dx = (dx / d) * recipe.reach;
    dy = (dy / d) * recipe.reach;
  }
  const x = player.x + dx;
  const y = player.y + dy;
  return { recipe: recipe.id, x, y, valid: structures.canPlace(x, y) };
}

function tryPlace(ghost) {
  if (!ghost || !ghost.valid) {
    if (ghost) hud.toast('Not enough room here.', 'warn', 1200);
    return;
  }
  const recipe = RECIPES.find((r) => r.id === ghost.recipe);
  if (!recipe || !run.spend(recipe.cost)) {
    hud.toast('Materials ran short.', 'warn', 1400);
    buildId = null;
    hud.setBuildSelection(null);
    return;
  }
  const item = structures.add(recipe.id, ghost.x, ghost.y);
  run.stats.built += 1;
  if (!run.flags.firstBuild) {
    run.flags.firstBuild = true;
    hud.toast('Built. The wood answers with a small, stubborn light.', 'good', 2400);
  } else {
    hud.toast(`${recipe.name} raised.`, 'good', 1400);
  }
  particles.burst('dust', item.x, item.y, 10, { speed: 50, size: 2, life: 0.7 });
  // Keep the build armed for quick repeats while materials last.
  if (!run.canAfford(recipe.cost)) {
    buildId = null;
    hud.setBuildSelection(null);
  }
  scene.ghost = null;
}

function handleInteractionEvents() {
  for (const ev of interaction.takeEvents()) {
    const t = ev.target;
    if (ev.type === 'blocked') {
      if (t.kind === 'shrine') hud.toast(`${t.label} needs ${t.costText}.`, 'warn', 1900);
      continue;
    }
    if (ev.type !== 'complete') continue;
    if (t.kind === 'resource') {
      const r = t.ref;
      r.amount -= 1;
      run.add(r.kind, 1);
      run.stats.gathered += 1;
      if (r.kind === 'ember') run.fuel(7);
      if (r.amount <= 0) r.taken = true;
      const colors = { ember: '255,190,120', glowcap: '170,255,236', moonwood: '226,206,168', resin: '255,214,150' };
      scene.addFloater(r.x, r.y - 34, `+1 ${t.label}`, colors[r.kind] || '255,236,196');
      if (r.kind === 'glowcap') particles.burst('spore', r.x, r.y - 10, 5, { speed: 30, size: 1.3, life: 1.0 });
      if (r.kind === 'ember') particles.burst('ember', r.x, r.y - 12, 6, { speed: 50, size: 1.3, life: 0.7 });
      if (!run.flags.firstGather) {
        run.flags.firstGather = true;
        hud.toast('Gathered. Press 1-3 to build, C to eat.', 'info', 3000);
      }
    } else if (t.kind === 'shrine') {
      if (!run.spend(SHRINE_COST)) continue;
      t.ref.lit = true;
      t.ref.burn = 0.05;
      run.shrinesLit += 1;
      run.stats.shrinesRaised += 1;
      camera.addTrauma(0.22);
      particles.burst('ember', t.ref.x, t.ref.y - 30, 34, { speed: 130, size: 2, life: 1.6 });
      hud.toast(`Beacon lit: ${t.ref.name}. ${SHRINE_TOTAL - run.shrinesLit} to go.`, 'good', 2600);
      if (run.shrinesLit >= SHRINE_TOTAL) {
        run.emit('All three beacons burn. Carry the signal to the ruins.', 'good');
      }
    } else if (t.kind === 'dawn') {
      finish(true);
    }
  }
}

// ------------------------------------------------------------------ HUD

function objectiveText() {
  if (run.status === 'won') return 'Dawn has come to the Duskwood.';
  if (run.shrinesLit >= SHRINE_TOTAL) return 'Carry the fire to the ruins and kindle the Dawn Signal.';
  if (run.isNight) return 'The Hollow is awake. Raise the beacons and survive.';
  return 'Raise three shrines before nightfall.';
}

function threatState() {
  const st = hollow.state;
  const close = Math.hypot(hollow.x - player.x, hollow.y - player.y) < 620;
  if (st === 'windup' || st === 'lunge') return { on: true, text: 'The Hollow strikes' };
  if (st === 'smash') return { on: true, text: 'It is breaking your barricade' };
  if (st === 'chase' || (st === 'stalk' && close)) return { on: true, text: 'The Hollow is hunting you' };
  if (st === 'stagger') return { on: true, text: 'The Hollow reels' };
  return { on: false, text: 'The Hollow is near' };
}

function updateHud() {
  const threat = threatState();
  hud.update({
    health: run.health,
    maxHealth: run.maxHealth,
    hunger: run.hunger,
    maxHunger: run.maxHunger,
    lantern: run.lantern,
    maxLantern: run.maxLantern,
    shrines: run.shrinesLit,
    nightfall: formatTime(run.phase === 'dusk' ? run.nightfall : DUSK_LENGTH + NIGHT_LENGTH - run.elapsed),
    timeLabel: run.phase === 'night' ? 'Dawn in' : run.phase === 'dawn' ? 'Dawn breaks' : 'Nightfall in',
    phase: run.phaseLabel,
    threat: threat.on,
    inventory: run.inventory,
    objective: objectiveText(),
    title: 'Kindle the Dawn Signal',
    flash: run.hurtFlash,
  });
  hud.setThreat(threat.text, threat.on);
}

// ------------------------------------------------------------------ frame

resize();
window.addEventListener('resize', resize);

const game = { run, world, structures, player, hollow, camera, particles, lighting, hud, scene, interaction };

if (shot) {
  photo = true;
  mode = 'play';
  started = true;
  hud.showTitle(false);
  applyShot(shot, game);
  clampCamera();
  updateHud();
} else {
  hud.showTitle(true);
}

// One control scheme, no contradictions:
//   Esc  cancel  — drops a pending build, or leaves the pause screen
//   P    pause   — the only way in and out of the pause screen
//   R    restart — from the pause screen or the end screen
window.addEventListener('keydown', (e) => {
  const k = e.key;
  const lower = k.toLowerCase();
  if (mode === 'title' && (k === 'Enter' || k === ' ')) {
    e.preventDefault();
    startRun();
    return;
  }
  if (mode === 'ended' && lower === 'r') {
    restart();
    return;
  }
  if (mode === 'paused') {
    if (lower === 'p' || k === 'Escape') {
      mode = 'play';
      audio.start();
      hud.showPause(false);
    } else if (lower === 'r') {
      restart();
    }
    return;
  }
  if (mode !== 'play' || photo) return;
  if (k === 'Escape') {
    // The toast promises exactly this: Esc cancels the pending build.
    if (buildId) {
      buildId = null;
      hud.setBuildSelection(null);
      scene.ghost = null;
      hud.toast('Build cancelled.', 'info', 1200);
    }
    return;
  }
  if (lower === 'p') {
    mode = 'paused';
    audio.duck();
    hud.showPause(true);
    return;
  }
  if (k === '1' || k === '2' || k === '3') {
    const idx = Number(k) - 1;
    if (RECIPES[idx]) selectRecipe(RECIPES[idx].id);
  } else if (k === 'c' || k === 'C') {
    eat();
  } else if (k === 'f' || k === 'F') {
    flare();
  } else if (k === 'b' || k === 'B') {
    buildId = null;
    hud.setBuildSelection(null);
  }
});

document.getElementById('begin').addEventListener('click', startRun);
document.getElementById('restart').addEventListener('click', restart);

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  const active = mode === 'play' && !photo;
  if (active || photo) elapsed += dt;

  if (active) {
    run.update(dt);
    player.hidden = !player.moving && run.lantern < 18;
    player.update(dt, input, world, { structures, gathering: interaction.progress > 0.05 && !buildId });
    if (buildId) {
      scene.ghost = ghostAt();
      if (input.mouse.pressed || input.pressed.has('e')) tryPlace(scene.ghost);
      hud.clearPrompt();
    } else {
      scene.ghost = null;
      const target = interaction.update(dt, player, input);
      hud.setPrompt(target, interaction.progress);
      handleInteractionEvents();
    }
    structures.update(dt, { hollow, run, particles, camera });
    hollow.update(dt, player, world, { run, structures, particles, camera });

    // Simulation events (nightfall, a downed Hollow, hunger warnings) reach the
    // player through the same toast channel as direct actions.
    if (run.events.length) {
      for (const ev of run.events) {
        hud.toast(ev.text, ev.tone === 'bad' ? 'warn' : ev.tone, ev.tone === 'bad' ? 3200 : 2600);
      }
      run.events.length = 0;
    }

    // Shrine ignition eases in instead of snapping.
    for (const s of world.shrineSites) {
      if (s.lit && s.burn < 1) s.burn = Math.min(1, s.burn + dt * 1.6);
    }

    // Ritual progress on the Dawn Signal.
    if (interaction.target && interaction.target.kind === 'dawn') {
      run.ritual = interaction.progress;
    } else {
      run.ritual = Math.max(0, run.ritual - dt * 3);
    }
    hud.setRitual(run.ritual);

    if (run.status !== 'playing') finish(run.status === 'won');
  } else if (photo) {
    // Photo mode is frozen: no simulation may change the composed frame.
    elapsed += 0;
  }

  // Camera: gentle look-ahead toward the Hollow when it is close.
  if (!photo) {
    const d = Math.hypot(hollow.x - player.x, hollow.y - player.y);
    const pull = clamp(1 - d / 700, 0, 1);
    const lookX = clamp((hollow.x - player.x) * 0.08, -70, 70) * pull;
    const lookY = clamp((hollow.y - player.y) * 0.08, -50, 50) * pull;
    camera.follow(player, dt, { x: lookX, y: lookY });
    camera.zoom = lerp(camera.zoom, VIEW.scale * (1 + (1 - run.health / run.maxHealth) * 0.012), 0.05);
    clampCamera();
  }

  player.lantern = run.lantern;
  player.health = run.health;
  player.hunger = run.hunger;

  scene.update(dt, elapsed);
  particles.update(dt);
  if (active) audio.update(dt, scene.presence, hollow.state);
  scene.draw(elapsed);

  hudTimer -= dt;
  if (hudTimer <= 0 && mode !== 'ended') {
    hudTimer = 0.1;
    updateHud();
  }
  if (mode === 'ended') hud.setFlash(0);

  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

document.fonts.ready.then(() => {
  document.documentElement.classList.add('fonts-ready');
});

window.__emberfall = {
  ...game,
  audio,
  run,
  mode: () => mode,
  start: startRun,
  api: {
    start: startRun,
    restart,
    eat,
    flare,
    selectRecipe,
    place: (id, x, y) => {
      buildId = null;
      const ghost = { recipe: id, x, y, valid: structures.canPlace(x, y) };
      tryPlace(ghost);
    },
    teleport: (x, y) => { player.x = x; player.y = y; camera.set(x, y); },
    setTime: (t) => { run.elapsed = t; },
    gatherNode: (kind) => {
      const r = world.resources.find((n) => n.kind === kind && !n.taken);
      if (!r) return null;
      interaction.target = null;
      return r;
    },
    win: () => finish(true),
    lose: () => finish(false),
  },
  render: (t = elapsed) => scene.draw(t),
  ready: true,
};
