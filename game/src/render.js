// render.js — every pixel of Emberfall Isle is drawn here, procedurally:
// the island, the lake, the volcano, the campfire glow, the wolves in the
// dark, and a HUD drawn in the same art as the world. No image assets.
import { CONFIG } from './config.js';
import { dist, clamp } from './random.js';
import { phaseAt, phaseLabel, lightAt, darknessAt, skyColors } from './daynight.js';
import { recipeList, canAfford } from './craft.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  if (text) {
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
  }
}

export function drawWorld(ctx, state, cam) {
  const w = state.world;
  const L = lightAt(state.clock);
  const [skyTop, skyHor] = skyColors(state.clock, state.storm);
  // Sky + sea fill the whole canvas first (no letterbox, no black bars).
  const sky = ctx.createLinearGradient(0, 0, 0, CONFIG.VIEW_H);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyHor);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  // Sea around the island, drawn in screen space.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = L > 0.5 ? '#2f7fa8' : '#0e2a44';
  ctx.fillRect(cam.x - 40, cam.y - 40, CONFIG.VIEW_W + 80, CONFIG.VIEW_H + 80);
  // Island: sand ring, then grass.
  ctx.fillStyle = '#e0c078';
  ctx.beginPath();
  ctx.ellipse(w.cx, w.cy, w.beachR, w.beachR * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = L > 0.5 ? '#5da24a' : '#2e5c33';
  ctx.beginPath();
  ctx.ellipse(w.cx, w.cy, w.beachR - 70, (w.beachR - 70) * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Volcanic basalt field.
  ctx.fillStyle = '#3a3a42';
  ctx.beginPath();
  ctx.ellipse(w.volcano.x, w.volcano.y, w.volcano.r, w.volcano.r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Lava vents glow.
  for (const v of w.vents) {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.a);
    ctx.fillStyle = '#ff7a2a';
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(state.animT * 3 + v.x);
    roundRect(ctx, -v.len / 2, -3, v.len, 6, 3);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // Lake.
  ctx.fillStyle = L > 0.5 ? '#3f9fd8' : '#123a5c';
  ctx.beginPath();
  ctx.ellipse(w.lake.x, w.lake.y, w.lake.rx, w.lake.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(w.lake.x, w.lake.y, w.lake.rx - 12, w.lake.ry - 9, 0, 0.2, 2.2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🎣 FISHING LAKE — hold E', w.lake.x, w.lake.y - w.lake.ry + 34);
  // Builds.
  for (const b of state.builds) drawBuild(ctx, state, b, L);
  // Nodes.
  for (const t of w.trees) drawTree(ctx, t);
  for (const r of w.rocks) drawRock(ctx, r);
  for (const b of w.bushes) drawBush(ctx, b);
  // Rabbits.
  for (const r of w.rabbits) {
    if (!r.alive) continue;
    const hop = Math.abs(Math.sin(state.animT * 6 + r.hop * 9)) * 5;
    ctx.fillStyle = '#e8e0d0';
    ctx.beginPath();
    ctx.ellipse(r.x, r.y - hop, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8e0d0';
    ctx.beginPath();
    ctx.ellipse(r.x - 4, r.y - hop - 10, 3, 7, -0.2, 0, Math.PI * 2);
    ctx.ellipse(r.x + 3, r.y - hop - 10, 3, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.fillRect(r.x + 2, r.y - hop - 2, 2, 2);
  }
  // Wolves.
  for (const wolf of state.wolves) drawWolf(ctx, wolf, state);
  // Player.
  drawPlayer(ctx, state);
  // Particles.
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.t * 1.6);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  // Floating +1 texts: rise is capped so staged (long-lived) floaters
  // sit still instead of flying off-screen.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = clamp(f.t, 0, 1);
    ctx.fillStyle = f.color;
    const rise = Math.min(30, Math.max(0, 1.2 - Math.min(f.t, 1.2)) * 26);
    ctx.fillText(f.text, f.x, f.y - rise);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Storm rain + lightning, screen space.
  if (state.storm) {
    ctx.strokeStyle = 'rgba(180,200,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const rx = (i * 173 + state.animT * 900) % 1320 - 20;
      const ry = (i * 97 + state.animT * 1400) % 520 - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
    }
    ctx.stroke();
    if (state.flashT > 0) {
      ctx.fillStyle = `rgba(255,255,220,${state.flashT * 0.25})`;
      ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
    }
  }
}

function drawTree(ctx, t) {
  const s = Math.sin(t.shake * 40) * t.shake * 6;
  ctx.save();
  ctx.translate(t.x + s, t.y);
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(-4, -8, 8, 22);
  if (t.kind === 'palm') {
    ctx.fillStyle = '#2f8f4e';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.5;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 16, -12 + Math.sin(a) * 10, 16, 5, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#1f6b33';
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.lineTo(20, -8);
    ctx.lineTo(-20, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a7d3d';
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(14, -26);
    ctx.lineTo(-14, -26);
    ctx.closePath();
    ctx.fill();
  }
  // HP pips while being chopped.
  if (t.hp < t.maxHp) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${t.hp}/${t.maxHp}`, 0, -64);
  }
  ctx.restore();
}

function drawRock(ctx, r) {
  const s = Math.sin(r.shake * 40) * r.shake * 5;
  ctx.save();
  ctx.translate(r.x + s, r.y);
  ctx.fillStyle = r.basalt ? '#2c2c33' : '#8d97a3';
  ctx.beginPath();
  ctx.moveTo(-18, 8);
  ctx.lineTo(-12, -14);
  ctx.lineTo(6, -18);
  ctx.lineTo(18, 0);
  ctx.lineTo(12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = r.basalt ? '#ff7a2a' : '#c7cfd8';
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(4, -14);
  ctx.lineTo(10, -4);
  ctx.closePath();
  ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${r.hp}/${r.maxHp}`, 0, -26);
  }
  ctx.restore();
}

function drawBush(ctx, b) {
  const s = Math.sin(b.shake * 40) * b.shake * 5;
  ctx.save();
  ctx.translate(b.x + s, b.y);
  ctx.fillStyle = '#2a7d3d';
  ctx.beginPath();
  ctx.arc(-8, 0, 12, 0, Math.PI * 2);
  ctx.arc(8, -2, 12, 0, Math.PI * 2);
  ctx.arc(0, -8, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff4d6d';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 9, -4 + Math.sin(a) * 7, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBuild(ctx, state, b, L) {
  ctx.save();
  ctx.translate(b.x, b.y);
  if (b.type === 'campfire' || b.type === 'signal') {
    const big = b.type === 'signal';
    const fl = Math.sin(state.animT * 9 + b.x) * 3;
    ctx.fillStyle = '#5a4632';
    ctx.beginPath();
    ctx.ellipse(0, 6, big ? 30 : 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9a2a';
    ctx.beginPath();
    ctx.moveTo(0, -34 - fl - (big ? 14 : 0));
    ctx.quadraticCurveTo(14, -8, 8, 4);
    ctx.quadraticCurveTo(0, -4, -8, 4);
    ctx.quadraticCurveTo(-14, -8, 0, -34 - fl - (big ? 14 : 0));
    ctx.fill();
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.moveTo(0, -20 - fl);
    ctx.quadraticCurveTo(8, -4, 4, 4);
    ctx.quadraticCurveTo(-4, -2, -5, 4);
    ctx.quadraticCurveTo(-8, -6, 0, -20 - fl);
    ctx.fill();
    ctx.fillStyle = '#8a8f98';
    ctx.beginPath();
    ctx.arc(-14, 8, 4, 0, Math.PI * 2);
    ctx.arc(14, 8, 4, 0, Math.PI * 2);
    ctx.arc(0, 12, 4, 0, Math.PI * 2);
    ctx.fill();
    if (big) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SIGNAL FIRE', 0, -58);
    }
  } else if (b.type === 'shelter') {
    ctx.fillStyle = '#7a5a33';
    ctx.beginPath();
    ctx.moveTo(-30, 10);
    ctx.lineTo(0, -26);
    ctx.lineTo(30, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a3419';
    ctx.fillRect(-12, -2, 24, 12);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHELTER — H TO SLEEP', 0, -32);
  } else if (b.type === 'wall') {
    ctx.fillStyle = '#8a6a3d';
    ctx.fillRect(-22, -16, 44, 26);
    ctx.fillStyle = '#6b4f2a';
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * 9 - 2, -16, 4, 26);
  } else if (b.type === 'spikes') {
    ctx.fillStyle = '#c9c9c9';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 9 - 4, 8);
      ctx.lineTo(i * 9, -12);
      ctx.lineTo(i * 9 + 4, 8);
      ctx.closePath();
      ctx.fill();
    }
  } else if (b.type === 'raft') {
    ctx.fillStyle = '#a87c45';
    for (let i = -2; i <= 2; i++) {
      roundRect(ctx, -26, i * 9 - 3, 52, 7, 3);
      ctx.fill();
    }
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(16, 2);
    ctx.lineTo(-16, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RAFT — ESCAPE', 0, -34);
  }
  ctx.restore();
}

function drawWolf(ctx, w, state) {
  const facing = w.x < state.player.x ? 1 : -1;
  ctx.save();
  ctx.translate(w.x, w.y);
  const run = w.state === 'hunt' ? Math.sin(state.animT * 14) * 3 : 0;
  // Pale grey-blue body + glowing eyes: the threat must read in the dark.
  ctx.fillStyle = w.flash > 0 ? '#ff8a7a' : '#7a7a8c';
  ctx.beginPath();
  ctx.ellipse(0, -6 + run * 0.3, 20, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(facing * 18, -14 + run * 0.3, 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(facing * 12, -22);
  ctx.lineTo(facing * 16, -30);
  ctx.lineTo(facing * 20, -21);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffdd55';
  ctx.beginPath();
  ctx.arc(facing * 21, -15, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,60,40,0.35)';
  ctx.beginPath();
  ctx.arc(facing * 21, -15, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a7a8c';
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.lineTo(-30, -18 + run);
  ctx.lineTo(-26, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, state) {
  const p = state.player;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.hurtT > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(p.hurtT * 30);
  const bob = p.moving ? Math.sin(state.animT * 12) * 2 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: teal tunic, the castaway.
  ctx.fillStyle = '#2a9d8f';
  roundRect(ctx, -11, -14 + bob, 22, 24, 8);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(0, -20 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3a1a';
  ctx.beginPath();
  ctx.arc(0, -24 + bob, 10, Math.PI, 0);
  ctx.fill();
  // Axe / spear in hand, swings on attack.
  const swingA = p.swingT > 0 ? -1.2 * (p.swingT / 0.28) : -0.4;
  ctx.save();
  ctx.translate(p.facing * 12, -4 + bob);
  ctx.rotate(p.facing * swingA);
  if (state.inv.spear > 0) {
    ctx.strokeStyle = '#8a6a3d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -22);
    ctx.stroke();
    ctx.fillStyle = '#c9c9c9';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(5, -20);
    ctx.lineTo(-5, -20);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -10);
    ctx.stroke();
    ctx.fillStyle = '#c9c9c9';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(10, -10);
    ctx.lineTo(0, -4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (state.inv.torch > 0) {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(-p.facing * 14, -8 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fishing progress ring.
  if (p.fishT > 0) {
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -34, 12, -Math.PI / 2, -Math.PI / 2 + (p.fishT / 2) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FISHING…', 0, -50);
  }
  ctx.restore();
}

// Night lighting: a darkness layer with holes cut where fire burns.
export function drawLighting(ctx, state) {
  const dark = darknessAt(state.clock);
  if (dark <= 0.02 && !state.storm) return;
  const light = document.createElement('canvas');
  light.width = CONFIG.VIEW_W;
  light.height = CONFIG.VIEW_H;
  const lctx = light.getContext('2d');
  lctx.fillStyle = `rgba(4,8,22,${Math.min(0.88, dark + (state.storm ? 0.08 : 0))})`;
  lctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const cam = state.cam;
  const holes = [];
  for (const b of state.builds) {
    if (b.type === 'campfire' && b.lit) holes.push([b.x - cam.x, b.y - cam.y, CONFIG.CAMPFIRE_LIGHT + Math.sin(state.animT * 7) * 10]);
    if (b.type === 'signal' && b.lit) holes.push([b.x - cam.x, b.y - cam.y, CONFIG.CAMPFIRE_LIGHT + 70]);
  }
  for (const v of state.world.vents) holes.push([v.x - cam.x, v.y - cam.y, 60]);
  holes.push([state.player.x - cam.x, state.player.y - cam.y, state.inv.torch > 0 ? CONFIG.TORCH_LIGHT : CONFIG.PLAYER_LIGHT]);
  for (const [x, y, r] of holes) {
    const g = lctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.98)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, Math.PI * 2);
    lctx.fill();
  }
  ctx.drawImage(light, 0, 0);
  // Warm tint inside the firelight so the safe zone reads instantly.
  for (const b of state.builds) {
    if ((b.type === 'campfire' || b.type === 'signal') && b.lit) {
      const x = b.x - cam.x;
      const y = b.y - cam.y;
      const g = ctx.createRadialGradient(x, y, 10, x, y, CONFIG.CAMPFIRE_LIGHT * 0.8);
      g.addColorStop(0, 'rgba(255,150,40,0.20)');
      g.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, CONFIG.CAMPFIRE_LIGHT * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawHUD(ctx, state) {
  const p = state.player;
  const W = CONFIG.VIEW_W;
  // Top panel.
  ctx.fillStyle = 'rgba(8,12,20,0.66)';
  roundRect(ctx, 10, 8, 480, 66, 10);
  ctx.fill();
  bar(ctx, 22, 18, 220, 20, p.hp / 100, '#e5484d', '♥ HEALTH', `${Math.ceil(p.hp)}`);
  bar(ctx, 22, 44, 220, 20, p.hunger / 100, '#f5a524', '🍖 HUNGER', `${Math.ceil(p.hunger)}`);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`DAY ${state.day} — ${phaseLabel(state.clock)}`, 260, 28);
  ctx.font = '13px system-ui, sans-serif';
  const tp = phaseAt(state.clock);
  ctx.fillText(tp === 'night' ? '🌙 Wolves hunt in the dark' : tp === 'dusk' ? '🌇 Night is coming — light a fire' : tp === 'dawn' ? '🌅 A new day dawns' : '☀️ Gather while it is safe', 260, 50);
  // Resources, top right.
  const res = [
    ['🪵', state.inv.wood], ['🪨', state.inv.stone], ['🫐', state.inv.berry],
    ['🐟', state.inv.fish], ['🍖', state.inv.meat], ['🍲', state.inv.cookedFish + state.inv.cookedMeat],
  ];
  ctx.fillStyle = 'rgba(8,12,20,0.66)';
  roundRect(ctx, W - 330, 8, 320, 40, 10);
  ctx.fill();
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  res.forEach(([icon, n], i) => {
    ctx.fillText(`${icon}${n}`, W - 318 + i * 53, 34);
  });
  // Hotbar, bottom centre.
  const slots = [
    ['🪓 AXE', 1], ['🔥 TORCH ' + state.inv.torch, 0], ['🔱 SPEAR ' + state.inv.spear, 0],
    ['🫐 EAT [1]', state.inv.berry], ['🐟 COOKED [2]', state.inv.cookedFish],
    ['🍖 COOKED [3]', state.inv.cookedMeat], ['🐟 RAW [4]', state.inv.fish], ['🥩 RAW [5]', state.inv.meat],
  ];
  const bw = 106;
  const bx = (W - slots.length * (bw + 6)) / 2;
  slots.forEach(([label, n], i) => {
    const x = bx + i * (bw + 6);
    ctx.fillStyle = 'rgba(8,12,20,0.72)';
    roundRect(ctx, x, CONFIG.VIEW_H - 44, bw, 34, 8);
    ctx.fill();
    ctx.strokeStyle = n > 0 || i === 0 ? '#ffb347' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = i === 0 ? 2 : 1;
    roundRect(ctx, x, CONFIG.VIEW_H - 44, bw, 34, 8);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2, CONFIG.VIEW_H - 26);
  });
  // Controls hint, top right under the resources.
  ctx.fillStyle = 'rgba(8,12,20,0.55)';
  roundRect(ctx, W - 330, 56, 320, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#dfe6ee';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · E / click gather · F cook · C craft', W - 170, 73);
  // Day banner.
  if (state.bannerT > 0) {
    ctx.globalAlpha = clamp(state.bannerT, 0, 1);
    ctx.fillStyle = 'rgba(8,12,20,0.8)';
    const tw = ctx.measureText(state.banner).width + 60;
    roundRect(ctx, (W - 620) / 2, 96, 620, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.banner, W / 2, 130);
    ctx.globalAlpha = 1;
  }
  // Wolf proximity warning, screen edge.
  if (phaseAt(state.clock) === 'night' && state.wolves.length > 0) {
    const near = state.wolves.some((w) => dist(w.x, w.y, p.x, p.y) < 260);
    if (near) {
      ctx.fillStyle = '#ff3b30';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ WOLVES CLOSE — STAY IN THE FIRELIGHT ⚠', W / 2, 172);
    }
  }
}

export function drawCraftMenu(ctx, state) {
  if (!state.craftOpen) return;
  const W = CONFIG.VIEW_W;
  const recipes = recipeList();
  const panelW = 640;
  const panelH = 60 + recipes.length * 34;
  const x0 = (W - panelW) / 2;
  const y0 = 84;
  ctx.fillStyle = 'rgba(8,12,20,0.88)';
  roundRect(ctx, x0, y0, panelW, panelH, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 2;
  roundRect(ctx, x0, y0, panelW, panelH, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔨 CRAFTING — fire answers the wolves', W / 2, y0 + 34);
  ctx.textAlign = 'left';
  recipes.forEach((r, i) => {
    const y = y0 + 52 + i * 34;
    const ok = canAfford(state.inv, r.cost);
    ctx.fillStyle = ok ? '#fff' : '#8a93a3';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${r.name}`, x0 + 22, y);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(r.desc, x0 + 200, y);
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.textAlign = 'right';
    ctx.fillStyle = ok ? '#9fe08a' : '#ff7a6e';
    ctx.fillText(cost, x0 + panelW - 22, y);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#dfe6ee';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press 1–8 to craft · C to close · cook at a lit fire with F', W / 2, y0 + panelH - 12);
}

export function drawScreens(ctx, state) {
  const W = CONFIG.VIEW_W;
  const H = CONFIG.VIEW_H;
  ctx.textAlign = 'center';
  if (state.phase === 'title') {
    ctx.fillStyle = 'rgba(6,10,24,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText('EMBERFALL ISLE', W / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Shipwrecked on a volcanic isle. Gather by day. Survive the wolves by night.', W / 2, 192);
    ctx.fillText('Fire is life. Build a signal fire + raft and escape on Day 5.', W / 2, 222);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#dfe6ee';
    ctx.fillText('WASD move · E / click gather · F cook at fire · C craft · 1–5 eat · H sleep in shelter', W / 2, 268);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('— PRESS ENTER TO BEGIN —', W / 2, 330);
    ctx.fillStyle = '#9fe08a';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Chop wood · Mine stone · Pick berries · Fish the lake · Hunt rabbits · Craft fire, shelter, walls, traps', W / 2, 368);
  } else if (state.phase === 'dead') {
    ctx.fillStyle = 'rgba(20,4,6,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('THE ISLE CLAIMS YOU', W / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} · ${state.kills} wolves slain · ${state.gathered.wood} wood gathered`, W / 2, 240);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO TRY AGAIN', W / 2, 300);
  } else if (state.phase === 'win') {
    ctx.fillStyle = 'rgba(6,18,10,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#9fe08a';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('🏝️ YOU ESCAPED EMBERFALL!', W / 2, 180);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`Day ${state.day} · ${state.kills} wolves slain · signal fire seen at dawn`, W / 2, 232);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO PLAY AGAIN', W / 2, 292);
  } else if (state.phase === 'paused') {
    ctx.fillStyle = 'rgba(6,10,24,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, 220);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('ESC to resume', W / 2, 260);
  }
}
