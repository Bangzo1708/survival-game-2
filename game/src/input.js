// Input: the keyboard and the mouse, read as one plain object the game
// loop consumes. Clicks are edges (pressed this frame); keys are held.

/** A fresh input state: nothing held, nothing pressed. */
export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    gather: false,
    attack: false,
    attackPressed: false,
    eat: false,
    eatPressed: false,
    craftToggle: false,
    craftTogglePressed: false,
    pause: false,
    pausePressed: false,
    mute: false,
    mutePressed: false,
    restart: false,
    restartPressed: false,
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    mousePressed: false,
  };
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyE: 'gather',
  KeyQ: 'eat',
  KeyC: 'craftToggle',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  Space: 'attack',
};

/** Wire the keyboard and mouse to an input state. */
export function bindInput(input, canvas) {
  const press = (field) => {
    if (!input[field]) input[`${field}Pressed`] = true;
    input[field] = true;
  };
  const release = (field) => {
    input[field] = false;
  };
  window.addEventListener('keydown', (event) => {
    const field = KEYMAP[event.code];
    if (field === undefined) return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (field === 'attack' || field === 'eat' || field === 'craftToggle' || field === 'pause' || field === 'mute' || field === 'restart') press(field);
    else input[field] = true;
  });
  window.addEventListener('keyup', (event) => {
    const field = KEYMAP[event.code];
    if (field !== undefined) release(field);
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * 720;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    input.mouseDown = true;
    input.mousePressed = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** Clear this frame's edge flags, after the loop has read them. */
export function clearEdges(input) {
  input.attackPressed = false;
  input.eatPressed = false;
  input.craftTogglePressed = false;
  input.pausePressed = false;
  input.mutePressed = false;
  input.restartPressed = false;
  input.mousePressed = false;
}
