// Lanternfall's input: keyboard + mouse, read every frame by main.js.
// Keys are polled (held keys keep moving); one-shot actions (eat, build,
// cook, pause, confirm) are queued and taken once by the loop.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_COOK = 8;
export const ACTION_STOKE = 16;
export const ACTION_BUILD_CAMPFIRE = 32;
export const ACTION_BUILD_WALL = 64;
export const ACTION_BUILD_TORCH = 128;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let mouse = { x: 0, y: 0, down: false };
  let swingHeld = false;
  let mouseSeen = false;

  function keyAction(code) {
    if (code === 'Space' || code === 'Enter') return ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') return ACTION_PAUSE;
    if (code === 'KeyQ') return ACTION_EAT;
    if (code === 'KeyC') return ACTION_COOK;
    if (code === 'KeyF') return ACTION_STOKE;
    if (code === 'Digit1') return ACTION_BUILD_CAMPFIRE;
    if (code === 'Digit2') return ACTION_BUILD_WALL;
    if (code === 'Digit3') return ACTION_BUILD_TORCH;
    return 0;
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code]) {
      held.add(event.code);
      event.preventDefault();
    }
    const action = keyAction(event.code);
    if (action) {
      queued |= action;
      if (event.code === 'Space') event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }
  canvas.addEventListener('pointerdown', (event) => {
    const pt = canvasPoint(event);
    mouse = { x: pt.x, y: pt.y, down: true };
    mouseSeen = true;
    swingHeld = true;
    queued |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointerup', () => {
    mouse.down = false;
    swingHeld = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const pt = canvasPoint(event);
    mouse.x = pt.x;
    mouse.y = pt.y;
    mouseSeen = true;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** The held movement direction, normalised, or {x:0,y:0}. */
  function direction() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const d = MOVE_KEYS[code];
      if (d) { x += d[0]; y += d[1]; }
    }
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  /** One-shot actions queued since the last call; clears the queue. */
  function takeActions() {
    const actions = queued;
    queued = 0;
    return actions;
  }

  /** Is the mouse button held (axe swing)? */
  function swinging() {
    return swingHeld;
  }

  /** Where the mouse is, in canvas pixels. */
  function mousePos() {
    return mouse;
  }

  /** Has the mouse moved or clicked yet this visit? */
  function hasMouse() {
    return mouseSeen;
  }

  return { direction, takeActions, swinging, mousePos, hasMouse };
}
