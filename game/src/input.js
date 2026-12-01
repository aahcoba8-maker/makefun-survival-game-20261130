// input.js — keyboard + mouse state, edge-triggered presses included.
// The game reads keys here; the render loop never touches the DOM directly.
export function makeInput() {
  return {
    keys: new Set(),
    pressed: new Set(), // consumed once per frame by the game loop
    mouse: { x: 0, y: 0, down: false, clicked: false },
  };
}

export function bindInput(input, canvas) {
  const keymap = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'gather', KeyF: 'interact', KeyC: 'craft', Tab: 'craft',
    Space: 'attack', Enter: 'start', Escape: 'pause',
    Digit1: 'eat1', Digit2: 'eat2', Digit3: 'eat3', Digit4: 'eat4', Digit5: 'eat5',
    Digit6: 'eat6', Digit7: 'eat7', Digit8: 'eat8',
    KeyB: 'buildFire', KeyH: 'sleep',
  };
  window.addEventListener('keydown', (e) => {
    const k = keymap[e.code];
    if (!k) return;
    if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    if (!e.repeat) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    const k = keymap[e.code];
    if (k) input.keys.delete(k);
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouse.down = true;
    input.mouse.clicked = true;
    const r = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
