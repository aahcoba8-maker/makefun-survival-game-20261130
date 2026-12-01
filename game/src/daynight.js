// daynight.js — the day/night cycle is the game's heartbeat.
// t in [0,1): dawn 0–.08, day .08–.55, dusk .55–.70, night .70–1.
// Light level drives the sky, the darkness overlay and the wolves.
import { CONFIG } from './config.js';

export function phaseAt(t) {
  if (t < 0.08) return 'dawn';
  if (t < 0.55) return 'day';
  if (t < 0.7) return 'dusk';
  return 'night';
}

export function phaseLabel(t) {
  const p = phaseAt(t);
  return p === 'dawn' ? 'DAWN' : p === 'day' ? 'DAY' : p === 'dusk' ? 'DUSK' : 'NIGHT';
}

// 1 = full daylight, 0 = deep night. Smooth at the edges so the sky breathes.
export function lightAt(t) {
  if (t < 0.08) return 0.25 + (t / 0.08) * 0.75; // dawn brightens
  if (t < 0.55) return 1;
  if (t < 0.7) return 1 - ((t - 0.55) / 0.15) * 0.9; // dusk falls
  if (t < 0.92) return 0.1; // deep night
  return 0.1 + ((t - 0.92) / 0.08) * 0.15; // last breath before dawn
}

export function darknessAt(t) {
  return CONFIG.NIGHT_DARKNESS * (1 - lightAt(t));
}

// Sky gradient stops for the current light: [top, horizon] as rgb strings.
export function skyColors(t, storm) {
  const L = lightAt(t);
  if (storm) return ['#1c2436', '#3a4a63'];
  if (L > 0.9) return ['#7ec8f2', '#cfeefb'];
  if (L > 0.5) return ['#e8935a', '#f7c98b']; // dusk orange
  if (L > 0.2) return ['#5a4a7a', '#c96f4a']; // sunset purple
  return ['#060a18', '#131c33']; // night
}

export function advanceDay(state, dt) {
  state.clock += dt / CONFIG.DAY_SECONDS;
  if (state.clock >= 1) {
    state.clock -= 1;
    state.day += 1;
    state.banner = state.day >= CONFIG.WIN_DAY ? `DAY ${state.day} — ESCAPE READY` : `DAY ${state.day} — DAWN BREAKS`;
    state.bannerT = 3.5;
    // A storm may roll in with the new night.
    state.stormNext = state.rng() < CONFIG.STORM_CHANCE_PER_NIGHT;
    if (state.day >= CONFIG.WIN_DAY && state.signalBuilt && state.raftBuilt) {
      state.banner = `DAY ${state.day} — ESCAPE READY: REACH THE RAFT!`;
    }
  }
}
