// audio.js — all sound is synthesized with WebAudio, no audio files.
// A tiny synth: short oscillator blips and filtered noise, unlocked on the
// first user gesture so browsers never autoplay-block the game.
export function makeAudio() {
  let ctx = null;
  let master = null;
  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }
  function tone(freq, dur, type, slideTo) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  function noise(dur, filterFreq) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq || 800;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t);
  }
  const sounds = {
    chop() { noise(0.08, 500); tone(140, 0.09, 'triangle', 70); },
    swing() { noise(0.06, 1400); },
    pickup() { tone(660, 0.09, 'sine', 990); },
    eat() { tone(320, 0.12, 'sine', 520); tone(520, 0.1, 'sine', 780); },
    craft() { tone(392, 0.12, 'triangle'); setTimeout(() => tone(523, 0.16, 'triangle'), 90); },
    cook() { noise(0.25, 2400); tone(880, 0.2, 'sine', 660); },
    hurt() { tone(220, 0.25, 'sawtooth', 60); noise(0.15, 300); },
    kill() { tone(180, 0.3, 'square', 50); },
    deny() { tone(160, 0.18, 'square', 110); },
    howl() { tone(420, 0.9, 'sine', 720); setTimeout(() => tone(620, 0.7, 'sine', 380), 250); },
    thunder() { noise(0.7, 220); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle'), i * 130)); },
  };
  return function play(name) {
    if (sounds[name]) {
      try { sounds[name](); } catch { /* audio is decoration, never fatal */ }
    }
  };
}
