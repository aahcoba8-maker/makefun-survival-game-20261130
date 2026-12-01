// craft.js — every recipe in CONFIG, checked against the inventory and
// placed into the world. Crafting is the answer to danger: fire holds the
// wolves off, walls hold them back, a spear lets you fight back, and the
// signal fire + raft are the way home.
import { CONFIG } from './config.js';
import { dist } from './random.js';
import { onBeachAt } from './world.js';

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}

export function pay(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

export function recipeList() {
  return Object.entries(CONFIG.RECIPES).map(([id, r]) => ({ id, ...r }));
}

// Place a build at the player's feet (signal fire + raft want the beach).
export function craft(state, id) {
  const recipe = CONFIG.RECIPES[id];
  if (!recipe) return false;
  if (!canAfford(state.inv, recipe.cost)) {
    state.banner = 'NOT ENOUGH RESOURCES';
    state.bannerT = 1.6;
    state.audio('deny');
    return false;
  }
  const p = state.player;
  if (id === 'torch') {
    pay(state.inv, recipe.cost);
    state.inv.torch += 1;
    state.floaters.push({ x: p.x, y: p.y - 30, text: 'TORCH LIT', color: '#ffb347', t: 1.2 });
    state.audio('craft');
    return true;
  }
  if (id === 'spear') {
    pay(state.inv, recipe.cost);
    state.inv.spear += 1;
    state.floaters.push({ x: p.x, y: p.y - 30, text: 'SPEAR CRAFTED', color: '#ffd27a', t: 1.2 });
    state.audio('craft');
    return true;
  }
  // World builds go down where the player stands.
  if (id === 'signal' && !onBeachAt(state.world, p.x, p.y)) {
    state.banner = 'SIGNAL FIRE NEEDS THE BEACH';
    state.bannerT = 1.8;
    state.audio('deny');
    return false;
  }
  if (id === 'raft' && !onBeachAt(state.world, p.x, p.y)) {
    state.banner = 'THE RAFT NEEDS THE BEACH';
    state.bannerT = 1.8;
    state.audio('deny');
    return false;
  }
  pay(state.inv, recipe.cost);
  const build = { type: id, x: p.x + 34, y: p.y + 10, lit: id === 'campfire' || id === 'signal', hp: id === 'wall' ? 60 : 100 };
  state.builds.push(build);
  if (id === 'campfire') state.floaters.push({ x: build.x, y: build.y - 30, text: 'CAMPFIRE LIT — SAFE LIGHT', color: '#ffb347', t: 1.6 });
  if (id === 'shelter') state.floaters.push({ x: build.x, y: build.y - 30, text: 'SHELTER BUILT — PRESS H TO SLEEP', color: '#9fe08a', t: 1.8 });
  if (id === 'signal') { state.signalBuilt = true; state.floaters.push({ x: build.x, y: build.y - 30, text: 'SIGNAL FIRE BURNING', color: '#ffb347', t: 1.6 }); }
  if (id === 'raft') { state.raftBuilt = true; state.floaters.push({ x: build.x, y: build.y - 30, text: 'RAFT READY', color: '#9fe08a', t: 1.6 }); }
  state.audio('craft');
  return true;
}

// Cooking: raw fish / raw meat become a real meal at a lit campfire.
export function cookAtFire(state) {
  const fire = state.builds.find((b) => b.type === 'campfire' && b.lit && dist(state.player.x, state.player.y, b.x, b.y) < 110);
  if (!fire) return false;
  if (state.inv.fish > 0) {
    state.inv.fish -= 1;
    state.inv.cookedFish += 1;
    state.floaters.push({ x: fire.x, y: fire.y - 40, text: 'COOKED FISH +1', color: '#ffd27a', t: 1.4 });
    state.audio('cook');
    return true;
  }
  if (state.inv.meat > 0) {
    state.inv.meat -= 1;
    state.inv.cookedMeat += 1;
    state.floaters.push({ x: fire.x, y: fire.y - 40, text: 'COOKED MEAT +1', color: '#ffd27a', t: 1.4 });
    state.audio('cook');
    return true;
  }
  state.banner = 'NOTHING RAW TO COOK — FISH OR HUNT FIRST';
  state.bannerT = 1.6;
  return false;
}
