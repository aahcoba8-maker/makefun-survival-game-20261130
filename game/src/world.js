// world.js — builds Emberfall Isle from a seed: beach ring, grass heart,
// volcanic rock field, a fishing lake, and every gatherable node placed
// so no two overlap and none sits in the lake or off the island.
import { CONFIG } from './config.js';
import { mulberry32, range, dist } from './random.js';

export function makeWorld(seed) {
  const rng = mulberry32(seed);
  const W = CONFIG.WORLD_W;
  const H = CONFIG.WORLD_H;
  const cx = W / 2;
  const cy = H / 2;
  // The lake: fishing spot, south-east of centre.
  const lake = { x: cx + 620, y: cy + 260, rx: 260, ry: 150 };
  // Volcanic rock field: north-west, dark basalt ground.
  const volcano = { x: cx - 640, y: cy - 330, r: 300 };
  const beachR = 980; // island edge: sand outside, grass inside

  function onLand(x, y) {
    return dist(x, y, cx, cy) < beachR - 30;
  }
  function inLake(x, y) {
    const dx = (x - lake.x) / lake.rx;
    const dy = (y - lake.y) / lake.ry;
    return dx * dx + dy * dy < 1.15;
  }
  function spot(minGap, taken) {
    for (let tries = 0; tries < 200; tries++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * (beachR - 140);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.62;
      if (!onLand(x, y) || inLake(x, y)) continue;
      if (taken.some((p) => dist(x, y, p.x, p.y) < minGap)) continue;
      taken.push({ x, y });
      return { x, y };
    }
    return { x: cx + 80, y: cy + 40 };
  }

  const taken = [];
  const trees = [];
  for (let i = 0; i < CONFIG.TREE_COUNT; i++) {
    const p = spot(90, taken);
    trees.push({ ...p, hp: CONFIG.TREE_HITS, maxHp: CONFIG.TREE_HITS, shake: 0, kind: rng() < 0.75 ? 'pine' : 'palm' });
  }
  const rocks = [];
  for (let i = 0; i < CONFIG.ROCK_COUNT; i++) {
    const p = spot(110, taken);
    const nearVolcano = dist(p.x, p.y, volcano.x, volcano.y) < volcano.r;
    rocks.push({ ...p, hp: CONFIG.ROCK_HITS, maxHp: CONFIG.ROCK_HITS, shake: 0, basalt: nearVolcano });
  }
  const bushes = [];
  for (let i = 0; i < CONFIG.BUSH_COUNT; i++) {
    const p = spot(120, taken);
    bushes.push({ ...p, hp: CONFIG.BUSH_HITS, maxHp: CONFIG.BUSH_HITS, shake: 0, berries: CONFIG.BERRY_PER_BUSH });
  }
  const rabbits = [];
  for (let i = 0; i < CONFIG.RABBIT_COUNT; i++) {
    const p = spot(140, taken);
    rabbits.push({ ...p, hp: 2, dir: rng() * Math.PI * 2, hop: range(rng, 0, 1), alive: true });
  }
  // Ember glow vents: decorative lava cracks near the volcano.
  const vents = [];
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2;
    const r = range(rng, 40, volcano.r - 40);
    vents.push({ x: volcano.x + Math.cos(a) * r, y: volcano.y + Math.sin(a) * r * 0.6, len: range(rng, 30, 70), a });
  }
  return { seed, rng, cx, cy, beachR, lake, volcano, vents, trees, rocks, bushes, rabbits };
}

// Is a point inside the lake (for fishing) or on the beach band (for the raft)?
export function inLakeAt(world, x, y) {
  const dx = (x - world.lake.x) / world.lake.rx;
  const dy = (y - world.lake.y) / world.lake.ry;
  return dx * dx + dy * dy < 1;
}
export function onBeachAt(world, x, y) {
  const d = dist(x, y, world.cx, world.cy);
  return d > world.beachR - 150 && d < world.beachR + 60;
}
