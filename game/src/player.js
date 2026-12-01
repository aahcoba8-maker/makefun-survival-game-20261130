// player.js — movement, gathering, hunting, fishing and eating.
// Every resource in the HUD comes from here: chop wood, mine stone, pick
// berries, fish the lake, hunt rabbits. Hunger always falls; food is survival.
import { CONFIG } from './config.js';
import { dist, clamp } from './random.js';
import { inLakeAt } from './world.js';

export function makePlayer(x, y) {
  return { x, y, hp: 100, hunger: 100, facing: 1, swing: 0, swingT: 0, hurtT: 0, fishT: 0, moving: false };
}

function nearestNode(state, list, range) {
  let best = null;
  let bd = range;
  for (const n of list) {
    const d = dist(state.player.x, state.player.y, n.x, n.y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

export function nearestTarget(state) {
  const p = state.player;
  const tree = nearestNode(state, state.world.trees, CONFIG.GATHER_RANGE);
  const rock = nearestNode(state, state.world.rocks, CONFIG.GATHER_RANGE);
  const bush = nearestNode(state, state.world.bushes, CONFIG.GATHER_RANGE);
  const rabbit = state.world.rabbits.find((r) => r.alive && dist(p.x, p.y, r.x, r.y) < CONFIG.GATHER_RANGE + 10);
  const wolf = state.wolves.find((w) => dist(p.x, p.y, w.x, w.y) < CONFIG.GATHER_RANGE + 10);
  const cands = [
    tree && { kind: 'tree', node: tree, d: dist(p.x, p.y, tree.x, tree.y) },
    rock && { kind: 'rock', node: rock, d: dist(p.x, p.y, rock.x, rock.y) },
    bush && { kind: 'bush', node: bush, d: dist(p.x, p.y, bush.x, bush.y) },
    rabbit && { kind: 'rabbit', node: rabbit, d: dist(p.x, p.y, rabbit.x, rabbit.y) },
    wolf && { kind: 'wolf', node: wolf, d: dist(p.x, p.y, wolf.x, wolf.y) },
  ].filter(Boolean).sort((a, b) => a.d - b.d);
  return cands[0] || null;
}

export function swingAt(state) {
  const p = state.player;
  const t = nearestTarget(state);
  p.swing = 1;
  p.swingT = 0.28;
  if (!t) { state.audio('swing'); return; }
  const dmg = state.inv.spear > 0 ? 2 : 1;
  if (t.kind === 'tree' || t.kind === 'rock' || t.kind === 'bush') {
    const n = t.node;
    n.hp -= dmg;
    n.shake = 0.25;
    state.audio('chop');
    burst(state, n.x, n.y - 10, t.kind === 'tree' ? '#8a5a2b' : t.kind === 'rock' ? '#9aa3ad' : '#e05252', 6);
    if (n.hp <= 0) {
      if (t.kind === 'tree') {
        state.inv.wood += CONFIG.WOOD_PER_TREE;
        state.gathered.wood += CONFIG.WOOD_PER_TREE;
        state.floaters.push({ x: n.x, y: n.y - 34, text: `+${CONFIG.WOOD_PER_TREE} WOOD`, color: '#ffd27a', t: 1.2 });
        state.world.trees = state.world.trees.filter((x) => x !== n);
      } else if (t.kind === 'rock') {
        state.inv.stone += CONFIG.STONE_PER_ROCK;
        state.gathered.stone += CONFIG.STONE_PER_ROCK;
        state.floaters.push({ x: n.x, y: n.y - 34, text: `+${CONFIG.STONE_PER_ROCK} STONE`, color: '#cfd8e3', t: 1.2 });
        state.world.rocks = state.world.rocks.filter((x) => x !== n);
      } else {
        state.inv.berry += CONFIG.BERRY_PER_BUSH;
        state.gathered.berry += CONFIG.BERRY_PER_BUSH;
        state.floaters.push({ x: n.x, y: n.y - 30, text: `+${CONFIG.BERRY_PER_BUSH} BERRY`, color: '#ff7a9e', t: 1.2 });
        state.world.bushes = state.world.bushes.filter((x) => x !== n);
      }
      state.audio('pickup');
    }
    return;
  }
  if (t.kind === 'rabbit') {
    const r = t.node;
    r.hp -= dmg;
    r.hop = 0;
    state.audio('chop');
    if (r.hp <= 0) {
      r.alive = false;
      state.inv.meat += 2;
      state.gathered.meat += 2;
      state.floaters.push({ x: r.x, y: r.y - 24, text: '+2 MEAT', color: '#ffd27a', t: 1.2 });
      state.audio('pickup');
    }
    return;
  }
  if (t.kind === 'wolf') {
    const w = t.node;
    w.hp -= 8 * dmg;
    w.flash = 0.2;
    state.audio('chop');
    state.shake = 3;
    if (w.hp <= 0) state.audio('kill');
  }
}

export function burst(state, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = state.rng() * Math.PI * 2;
    const sp = 40 + state.rng() * 90;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0.5 + state.rng() * 0.4, color, size: 2 + state.rng() * 3 });
  }
}

export function updatePlayer(state, dt, input) {
  const p = state.player;
  let mx = (input.keys.has('right') ? 1 : 0) - (input.keys.has('left') ? 1 : 0);
  let my = (input.keys.has('down') ? 1 : 0) - (input.keys.has('up') ? 1 : 0);
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  if (len > 0) {
    mx /= len; my /= len;
    p.facing = mx !== 0 ? Math.sign(mx) : p.facing;
    p.x = clamp(p.x + mx * CONFIG.PLAYER_SPEED * dt, 60, CONFIG.WORLD_W - 60);
    p.y = clamp(p.y + my * CONFIG.PLAYER_SPEED * dt, 60, CONFIG.WORLD_H - 60);
  }
  p.swingT = Math.max(0, p.swingT - dt);
  if (p.swingT === 0) p.swing = 0;
  p.hurtT = Math.max(0, p.hurtT - dt);
  // Hunger always falls; starving hurts. Fire and shelter heal.
  p.hunger = Math.max(0, p.hunger - CONFIG.HUNGER_DRAIN_PER_SEC * dt);
  if (p.hunger <= 0) p.hp -= CONFIG.HUNGER_STARVE_DPS * dt;
  const nearFire = state.builds.some((b) => b.type === 'campfire' && b.lit && dist(p.x, p.y, b.x, b.y) < 120);
  const nearShelter = state.builds.some((b) => b.type === 'shelter' && dist(p.x, p.y, b.x, b.y) < 110);
  if (nearFire && p.hunger > 0) p.hp = Math.min(100, p.hp + CONFIG.HP_REGEN_FIRE_PER_SEC * dt);
  if (nearShelter && p.hunger > 20) p.hp = Math.min(100, p.hp + CONFIG.HP_REGEN_SHELTER_PER_SEC * dt);
  // Fishing: stand at the lake shore and hold E.
  const atLake = inLakeAt(state.world, p.x + 40, p.y + 30) || inLakeAt(state.world, p.x - 40, p.y) || dist(p.x, p.y, state.world.lake.x, state.world.lake.y) < state.world.lake.rx + 60;
  if (atLake && input.keys.has('gather')) {
    p.fishT += dt;
    if (p.fishT >= CONFIG.FISH_TIME) {
      p.fishT = 0;
      state.inv.fish += 1;
      state.gathered.fish += 1;
      state.floaters.push({ x: p.x, y: p.y - 30, text: '+1 FISH', color: '#7fd4ff', t: 1.2 });
      state.audio('pickup');
      burst(state, p.x, p.y - 10, '#7fd4ff', 5);
    }
  } else {
    p.fishT = 0;
  }
  if (p.hp <= 0) {
    p.hp = 0;
    state.phase = 'dead';
  }
}

export function eat(state, key) {
  const map = { eat1: 'berry', eat2: 'cookedFish', eat3: 'cookedMeat', eat4: 'fish', eat5: 'meat' };
  const id = map[key];
  if (!id) return;
  if ((state.inv[id] || 0) <= 0) return;
  const f = CONFIG.FOOD[id];
  state.inv[id] -= 1;
  state.player.hunger = Math.min(100, state.player.hunger + f.hunger);
  state.player.hp = Math.min(100, state.player.hp + f.hp);
  state.floaters.push({ x: state.player.x, y: state.player.y - 30, text: `ATE ${f.label} +${f.hunger}`, color: '#9fe08a', t: 1.2 });
  state.audio('eat');
}
