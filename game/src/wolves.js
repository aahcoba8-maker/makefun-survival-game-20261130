// wolves.js — the night threat. Wolves spawn at the island edge after dusk,
// stalk the player, and will not enter campfire light: they circle its rim
// and wait. A player caught in the dark gets bitten; a spear, a wall or a
// spike trap answers them. At dawn they flee and despawn.
import { CONFIG } from './config.js';
import { dist, clamp } from './random.js';
import { phaseAt } from './daynight.js';

export function spawnWolves(state) {
  const want = Math.min(CONFIG.WOLF_NIGHT_COUNT + state.day - 1, CONFIG.WOLF_MAX);
  const rng = state.rng;
  while (state.wolves.length < want) {
    const a = rng() * Math.PI * 2;
    const r = state.world.beachR - 120;
    state.wolves.push({
      x: state.world.cx + Math.cos(a) * r,
      y: state.world.cy + Math.sin(a) * r * 0.6,
      hp: CONFIG.WOLF_HP, biteCd: 0, state: 'stalk', circling: rng() * Math.PI * 2, flash: 0,
    });
  }
}

function nearestFireLight(state, x, y) {
  // Returns the radius of the closest lit fire the wolf is inside, else 0.
  let best = 0;
  for (const b of state.builds) {
    if (b.type === 'campfire' && b.lit) {
      const d = dist(x, y, b.x, b.y);
      if (d < CONFIG.CAMPFIRE_LIGHT) best = Math.max(best, CONFIG.CAMPFIRE_LIGHT);
    }
    if (b.type === 'signal' && b.lit) {
      const d = dist(x, y, b.x, b.y);
      if (d < CONFIG.CAMPFIRE_LIGHT + 60) best = Math.max(best, CONFIG.CAMPFIRE_LIGHT + 60);
    }
  }
  if (state.inv.torch > 0) {
    const d = dist(x, y, state.player.x, state.player.y);
    if (d < CONFIG.TORCH_LIGHT) best = Math.max(best, CONFIG.TORCH_LIGHT);
  }
  return best;
}

export function updateWolves(state, dt) {
  const p = state.player;
  for (const w of state.wolves) {
    w.biteCd = Math.max(0, w.biteCd - dt);
    w.flash = Math.max(0, w.flash - dt);
    const dPlayer = dist(w.x, w.y, p.x, p.y);
    const light = nearestFireLight(state, w.x, w.y);
    const timePhase = phaseAt(state.clock);
    if (timePhase === 'day' || timePhase === 'dawn') {
      // Daylight: flee to the treeline and vanish.
      const dx = w.x - state.world.cx;
      const dy = w.y - state.world.cy;
      const len = Math.hypot(dx, dy) || 1;
      w.x += (dx / len) * CONFIG.WOLF_SPEED * 1.3 * dt;
      w.y += (dy / len) * CONFIG.WOLF_SPEED * 1.3 * dt;
      w.state = 'flee';
      continue;
    }
    if (light > 0 && dPlayer > light * 0.55) {
      // Inside firelight but far from the player: circle the rim, waiting.
      w.state = 'circle';
      w.circling += dt * 0.7;
      const fire = state.builds.find((b) => b.type === 'campfire' && b.lit) || { x: p.x, y: p.y };
      const targetR = light - 24;
      const tx = fire.x + Math.cos(w.circling) * targetR;
      const ty = fire.y + Math.sin(w.circling) * targetR * 0.7;
      w.x += (tx - w.x) * Math.min(1, dt * 1.2);
      w.y += (ty - w.y) * Math.min(1, dt * 1.2);
      continue;
    }
    // Hunt the player.
    w.state = 'hunt';
    const dx = p.x - w.x;
    const dy = p.y - w.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = CONFIG.WOLF_SPEED * (state.storm ? 0.85 : 1);
    w.x += (dx / len) * speed * dt;
    w.y += (dy / len) * speed * dt;
    // Walls push wolves out; spikes wound them.
    for (const b of state.builds) {
      if (b.type === 'wall' && dist(w.x, w.y, b.x, b.y) < 34) {
        w.x -= (dx / len) * speed * dt * 2;
        w.y -= (dy / len) * speed * dt * 2;
      }
      if (b.type === 'spikes' && dist(w.x, w.y, b.x, b.y) < 30) {
        w.hp -= 14 * dt;
        if (w.hp <= 0) break;
      }
    }
    if (dPlayer < 34 && w.biteCd <= 0) {
      w.biteCd = CONFIG.WOLF_BITE_COOLDOWN;
      p.hp -= CONFIG.WOLF_BITE_DMG;
      p.hurtT = 0.5;
      state.shake = 7;
      state.floaters.push({ x: p.x, y: p.y - 26, text: `-${CONFIG.WOLF_BITE_DMG} HP`, color: '#ff5a4e', t: 1 });
      state.audio('hurt');
    }
  }
  state.wolves = state.wolves.filter((w) => {
    if (w.hp <= 0) {
      state.kills += 1;
      state.inv.meat += 2;
      state.floaters.push({ x: w.x, y: w.y - 20, text: '+2 MEAT', color: '#ffd27a', t: 1.2 });
      state.audio('kill');
      return false;
    }
    const tp = phaseAt(state.clock);
    if ((tp === 'day' || tp === 'dawn') && dist(w.x, w.y, state.world.cx, state.world.cy) > state.world.beachR) return false;
    return true;
  });
}
