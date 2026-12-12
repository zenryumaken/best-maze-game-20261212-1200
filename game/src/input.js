// input.js: keyboard and mouse, read once a frame. Arrows and WASD walk, Space or
// Enter confirms, P pauses, R restarts, M mutes, and a click walks the shortest route
// to the cell you point at.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyW: { dx: 0, dy: -1 },
  KeyS: { dx: 0, dy: 1 },
  KeyA: { dx: -1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

/** Attach listeners to `canvas`; `onCellClick(x, y)` receives maze-cell clicks. */
export function createInput(canvas, onCellClick) {
  const held = new Set();
  let actions = 0;
  let click = null;

  function keyDown(event) {
    if (event.code in KEY_DIRS) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    }
  }

  function keyUp(event) {
    held.delete(event.code);
  }

  function pointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);

  return {
    /** The held direction, arrows winning over WASD when both are down. */
    direction() {
      for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD']) {
        if (held.has(code)) return KEY_DIRS[code];
      }
      return null;
    },
    /** One-shot actions since the last call (confirm, pause, restart, mute). */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** The last click in canvas pixels, or null; consumed on read. */
    takeClick() {
      const out = click;
      click = null;
      return out;
    },
    /** Feed a canvas-pixel click straight to the cell handler (used by the loop). */
    handleClick: onCellClick,
  };
}
