// main.js — Emberfall Isle: wire the modules into a game loop.
// States: title -> play <-> paused -> dead / win. Shot mode (?shot=name)
// stages one deterministic frame and raises window.__shotReady.
import { CONFIG } from './config.js';
import { mulberry32, clamp, dist } from './random.js';
import { makeWorld } from './world.js';
import { makeInput, bindInput, endFrame } from './input.js';
import { makePlayer, updatePlayer, swingAt, eat } from './player.js';
import { craft, cookAtFire } from './craft.js';
import { spawnWolves, updateWolves } from './wolves.js';
import { phaseAt, advanceDay } from './daynight.js';
import { drawWorld, drawLighting, drawHUD, drawCraftMenu, drawScreens } from './render.js';
import { makeAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '20261201', 10);

export function newGame(seed) {
  const world = makeWorld(seed);
  const state = {
    seed,
    rng: mulberry32(seed ^ 0x9e3779b9),
    world,
    player: makePlayer(world.cx, world.cy),
    inv: { wood: 0, stone: 0, berry: 0, fish: 0, meat: 0, cookedFish: 0, cookedMeat: 0, torch: 0, spear: 0 },
    builds: [],
    wolves: [],
    particles: [],
    floaters: [],
    gathered: { wood: 0, stone: 0, berry: 0, fish: 0, meat: 0 },
    kills: 0,
    day: 1,
    clock: 0.12,
    phase: 'title',
    craftOpen: false,
    banner: 'WELCOME TO EMBERFALL ISLE',
    bannerT: 0,
    shake: 0,
    animT: 0,
    storm: false,
    stormNext: false,
    flashT: 0,
    signalBuilt: false,
    raftBuilt: false,
    cam: { x: 0, y: 0 },
    audio: makeAudio(),
    sleepT: 0,
  };
  return state;
}

const state = newGame(SEED);
const input = makeInput();
bindInput(input, canvas);

function updateCamera() {
  const p = state.player;
  state.cam.x = clamp(p.x - CONFIG.VIEW_W / 2, 0, CONFIG.WORLD_W - CONFIG.VIEW_W);
  state.cam.y = clamp(p.y - CONFIG.VIEW_H / 2, 0, CONFIG.WORLD_H - CONFIG.VIEW_H);
}

function updateRabbits(dt) {
  for (const r of state.world.rabbits) {
    if (!r.alive) continue;
    r.hop += dt;
    if (r.hop > 1.6) {
      r.hop = 0;
      r.dir = state.rng() * Math.PI * 2;
      const nx = clamp(r.x + Math.cos(r.dir) * 90, 80, CONFIG.WORLD_W - 80);
      const ny = clamp(r.y + Math.sin(r.dir) * 60, 80, CONFIG.WORLD_H - 80);
      if (dist(nx, ny, state.world.lake.x, state.world.lake.y) < 200) continue;
      r.x = nx;
      r.y = ny;
    }
  }
}

function step(dt) {
  state.animT += dt;
  state.bannerT = Math.max(0, state.bannerT - dt);
  state.shake = Math.max(0, state.shake - dt * 20);
  state.flashT = Math.max(0, state.flashT - dt);
  // Particles and floaters age out.
  for (const pt of state.particles) {
    pt.t -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 120 * dt;
  }
  state.particles = state.particles.filter((p) => p.t > 0);
  for (const f of state.floaters) f.t -= dt;
  state.floaters = state.floaters.filter((f) => f.t > 0);
  for (const list of [state.world.trees, state.world.rocks, state.world.bushes]) {
    for (const n of list) n.shake = Math.max(0, n.shake - dt);
  }
  if (state.phase === 'title') {
    if (input.pressed.has('start')) {
      state.phase = 'play';
      state.banner = 'DAY 1 — GATHER WOOD & STONE BEFORE DUSK';
      state.bannerT = 3.5;
      state.audio('craft');
    }
    return;
  }
  if (state.phase === 'dead' || state.phase === 'win') {
    if (input.pressed.has('start')) {
      const fresh = newGame(SEED);
      Object.keys(fresh).forEach((k) => { state[k] = fresh[k]; });
      state.phase = 'play';
    }
    return;
  }
  if (state.phase === 'paused') {
    if (input.pressed.has('pause') || input.pressed.has('start')) state.phase = 'play';
    return;
  }
  // --- play ---
  const beforePhase = phaseAt(state.clock);
  advanceDay(state, dt);
  const phase = phaseAt(state.clock);
  if (phase !== beforePhase) {
    if (phase === 'dusk') {
      state.banner = 'DUSK — LIGHT YOUR CAMPFIRE';
      state.bannerT = 3;
    }
    if (phase === 'night') {
      spawnWolves(state);
      state.storm = state.stormNext;
      if (state.storm) {
        state.banner = '⛈ STORM — RAIN AND LIGHTNING';
        state.bannerT = 3;
        state.flashT = 0.4;
        state.audio('thunder');
      } else {
        state.banner = 'NIGHT — WOLVES HUNT IN THE DARK';
        state.bannerT = 3;
      }
      state.audio('howl');
    }
    if (phase === 'day' && state.day >= CONFIG.WIN_DAY && state.signalBuilt && state.raftBuilt) {
      state.banner = `DAY ${state.day} — ESCAPE READY: REACH THE RAFT!`;
      state.bannerT = 4;
    }
  }
  if (state.storm && state.rng() < dt * 0.12) {
    state.flashT = 0.35;
    state.audio('thunder');
  }
  if (input.pressed.has('pause')) { state.phase = 'paused'; return; }
  if (input.pressed.has('craft')) state.craftOpen = !state.craftOpen;
  if (state.craftOpen) {
    const order = ['campfire', 'shelter', 'wall', 'spikes', 'torch', 'spear', 'signal', 'raft'];
    for (const key of input.pressed) {
      const n = { eat1: 0, eat2: 1, eat3: 2, eat4: 3, eat5: 4, eat6: 5, eat7: 6, eat8: 7 }[key];
      if (n !== undefined && order[n]) craft(state, order[n]);
    }
    if (input.pressed.has('buildFire')) craft(state, 'campfire');
  } else {
    if (input.pressed.has('gather') || input.mouse.clicked) swingAt(state);
    if (input.pressed.has('interact')) cookAtFire(state);
    if (input.pressed.has('buildFire')) craft(state, 'campfire');
    for (const key of ['eat1', 'eat2', 'eat3', 'eat4', 'eat5']) {
      if (input.pressed.has(key)) eat(state, key);
    }
    if (input.pressed.has('sleep')) {
      const shelter = state.builds.find((b) => b.type === 'shelter' && dist(state.player.x, state.player.y, b.x, b.y) < 110);
      if (shelter) {
        state.player.hp = Math.min(100, state.player.hp + 30);
        state.player.hunger = Math.max(0, state.player.hunger - 10);
        state.floaters.push({ x: state.player.x, y: state.player.y - 30, text: 'RESTED +30 HP', color: '#9fe08a', t: 1.6 });
        state.audio('eat');
      }
    }
  }
  updatePlayer(state, dt, input);
  updateWolves(state, dt);
  updateRabbits(dt);
  // Win: reach the raft once day 5 has dawned with signal + raft built.
  if (state.day >= CONFIG.WIN_DAY && state.signalBuilt && state.raftBuilt) {
    const raft = state.builds.find((b) => b.type === 'raft');
    if (raft && dist(state.player.x, state.player.y, raft.x, raft.y) < 46) {
      state.phase = 'win';
      state.audio('win');
    }
  }
  updateCamera();
}

function render() {
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  drawWorld(ctx, state, state.cam);
  drawLighting(ctx, state);
  ctx.restore();
  if (state.phase === 'play' || state.phase === 'paused') {
    drawHUD(ctx, state);
    drawCraftMenu(ctx, state);
  }
  drawScreens(ctx, state);
}

if (SHOT) {
  // Deterministic screenshot mode: stage, paint once, signal readiness.
  applyShot(state, SHOT);
  state.phase = 'play';
  updateCamera();
  render();
  window.__shotReady = true;
  // Keep painting (flame flicker is seeded by fixed animT) so the frame the
  // headless shell captures is the staged one.
  setInterval(render, 100);
} else {
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    render();
    endFrame(input);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
