// Keyboard and mouse input, read once per frame. Movement keys give a direction
// vector; the mouse gives a world-space aim point; action keys are edge-triggered
// (taken once, then cleared) so a held key never double-fires.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_BUILD_CYCLE = 8;
export const ACTION_MUTE = 16;

const KEY_DIRECTION = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, down: false, clicked: false };
  let clickedAt = null;

  function keyAction(code) {
    if (code === 'Space' || code === 'Enter') return ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') return ACTION_PAUSE;
    if (code === 'KeyQ') return ACTION_EAT;
    if (code === 'KeyB') return ACTION_BUILD_CYCLE;
    if (code === 'KeyM') return ACTION_MUTE;
    return 0;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    actions |= keyAction(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { ...mouse, x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', (event) => {
    updateMouse(event);
    mouse.down = true;
    clickedAt = { x: mouse.x, y: mouse.y };
  });
  window.addEventListener('mouseup', (event) => {
    updateMouse(event);
    mouse.down = false;
  });
  // A click is a swing: the game reads it once, then it is gone.
  canvas.addEventListener('click', (event) => {
    updateMouse(event);
    clickedAt = { x: mouse.x, y: mouse.y };
  });

  return {
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const d = KEY_DIRECTION[code];
        if (d) {
          x += d[0];
          y += d[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    mouse() {
      return mouse;
    },
    takeClick() {
      const at = clickedAt;
      clickedAt = null;
      return at;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
