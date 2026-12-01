// shots.js — deterministic screenshot staging.
// A shot does not play the game: it builds the seeded world, then places
// the player, the builds, the wolves and the clock exactly where the brief
// wants them, and paints one frame. Same seed => same pixels, every run.
import { CONFIG } from './config.js';
import { dist } from './random.js';

function camp(state) {
  // A lived-in camp near the lake, used by the day / craft shots.
  const w = state.world;
  const cx = w.cx - 120;
  const cy = w.cy + 60;
  state.player.x = cx;
  state.player.y = cy;
  state.builds = [
    { type: 'campfire', x: cx + 90, y: cy - 20, lit: true, hp: 100 },
    { type: 'shelter', x: cx - 130, y: cy - 60, lit: false, hp: 100 },
    { type: 'wall', x: cx + 40, y: cy + 70, lit: false, hp: 60 },
    { type: 'wall', x: cx + 110, y: cy + 70, lit: false, hp: 60 },
    { type: 'wall', x: cx + 180, y: cy + 70, lit: false, hp: 60 },
  ];
  state.inv.wood = 14;
  state.inv.stone = 9;
  state.inv.berry = 6;
  state.inv.fish = 2;
  state.inv.meat = 1;
  state.inv.cookedFish = 1;
  state.inv.spear = 1;
  return { cx, cy };
}

export function applyShot(state, name) {
  const w = state.world;
  state.phase = 'play';
  state.craftOpen = false;
  state.storm = false;
  state.flashT = 0;
  state.wolves = [];
  state.particles = [];
  state.floaters = [];
  state.animT = 1.7; // fixed flame flicker so the fire reads the same each run

  if (name === 'night') {
    // COVER: night 3, campfire blazing, the player inside the safe light,
    // three wolves circling its rim in the dark.
    state.day = 3;
    state.clock = 0.82;
    state.player.x = w.cx - 60;
    state.player.y = w.cy + 40;
    state.player.hp = 82;
    state.player.hunger = 64;
    state.builds = [{ type: 'campfire', x: w.cx + 30, y: w.cy + 20, lit: true, hp: 100 }];
    state.inv.wood = 11;
    state.inv.stone = 7;
    state.inv.berry = 4;
    state.inv.fish = 1;
    state.inv.meat = 2;
    state.inv.cookedFish = 2;
    state.inv.torch = 1;
    state.inv.spear = 1;
    state.banner = 'NIGHT 3 — THE WOLVES ARE OUT';
    state.bannerT = 99;
    const fire = state.builds[0];
    const angles = [0.7, 2.0, 3.0];
    state.wolves = angles.map((a) => ({
      x: fire.x + Math.cos(a) * (CONFIG.CAMPFIRE_LIGHT - 50),
      y: fire.y + Math.sin(a) * (CONFIG.CAMPFIRE_LIGHT - 50) * 0.7,
      hp: CONFIG.WOLF_HP, biteCd: 0, state: 'circle', circling: a, flash: 0,
    }));
    state.floaters.push({ x: state.player.x, y: state.player.y - 40, text: 'SAFE IN THE FIRELIGHT', color: '#ffb347', t: 99 });
    return;
  }

  if (name === 'day') {
    // Midday, day 2: chopping a tree, camp + shelter + walls already built.
    state.day = 2;
    state.clock = 0.3;
    const { cx, cy } = camp(state);
    const tree = w.trees[0];
    state.player.x = tree.x - 46;
    state.player.y = tree.y + 8;
    state.player.swing = 1;
    state.player.swingT = 0.2;
    tree.hp = 1;
    tree.shake = 0.2;
    state.inv.wood = 9;
    state.floaters.push({ x: tree.x, y: tree.y - 60, text: '+4 WOOD', color: '#ffd27a', t: 99 });
    state.floaters.push({ x: tree.x, y: tree.y - 84, text: 'CHOP! CHOP!', color: '#fff', t: 99 });
    for (let i = 0; i < 8; i++) {
      const a = state.rng() * Math.PI * 2;
      state.particles.push({ x: tree.x, y: tree.y - 20, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 30, t: 0.8, color: '#8a5a2b', size: 3 });
    }
    state.banner = 'DAY 2 — GATHER WHILE IT IS SAFE';
    state.bannerT = 99;
    return;
  }

  if (name === 'craft') {
    // Crafting menu open over a camp where fish is cooking on the fire.
    state.day = 2;
    state.clock = 0.42;
    const { cx, cy } = camp(state);
    state.player.x = cx + 30;
    state.player.y = cy + 30;
    state.craftOpen = true;
    state.inv.wood = 16;
    state.inv.stone = 11;
    state.inv.fish = 3;
    state.inv.meat = 2;
    state.floaters.push({ x: cx + 90, y: cy - 70, text: 'COOKING FISH… 🐟🔥', color: '#ffd27a', t: 99 });
    state.banner = 'CRAFT TO SURVIVE THE NIGHT';
    state.bannerT = 99;
    return;
  }

  if (name === 'dawn') {
    // Dawn of day 5: signal fire burning on the EAST BEACH (island edge,
    // clear of the lake), raft ready, the last wolf slinking away.
    state.day = 5;
    state.clock = 0.03;
    state.player.x = w.cx + 780;
    state.player.y = w.cy + 60;
    state.player.hp = 100;
    state.player.hunger = 78;
    state.signalBuilt = true;
    state.raftBuilt = true;
    state.builds = [
      { type: 'signal', x: w.cx + 900, y: w.cy + 160, lit: true, hp: 100 },
      { type: 'raft', x: w.cx + 880, y: w.cy + 250, lit: false, hp: 100 },
      { type: 'campfire', x: w.cx + 660, y: w.cy + 130, lit: true, hp: 100 },
    ];
    state.inv.wood = 6;
    state.inv.stone = 4;
    state.inv.berry = 5;
    state.inv.cookedFish = 3;
    state.inv.spear = 1;
    state.wolves = [{
      x: w.cx + 380, y: w.cy + 200, hp: CONFIG.WOLF_HP, biteCd: 0,
      state: 'flee', circling: 0, flash: 0,
    }];
    state.banner = 'DAY 5 — ESCAPE READY: REACH THE RAFT!';
    state.bannerT = 99;
    return;
  }

  // Fallback: a plain midday frame.
  state.day = 1;
  state.clock = 0.3;
  state.player.x = w.cx;
  state.player.y = w.cy;
}

export const SHOT_NAMES = ['night', 'day', 'craft', 'dawn'];
