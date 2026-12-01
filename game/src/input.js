// Keyboard and pointer input. Movement keys give a steering vector;
// one-shot presses (interact, attack, build, eat, pause) are queued as
// flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. The mouse aims the axe: clicking
// swings toward the cursor.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_INTERACT = 4;
export const ACTION_ATTACK = 8;
export const ACTION_BUILD_FIRE = 16;
export const ACTION_BUILD_SHELTER = 32;
export const ACTION_EAT = 64;
export const ACTION_MUTE = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  // Mouse position in screen pixels; the loop converts it to world aim.
  const mouse = { x: 0, y: 0, seen: false };

  function onKeyDown(event) {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM | ACTION_ATTACK;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyE') {
      if (!event.repeat) actions |= ACTION_INTERACT;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_BUILD_FIRE;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_BUILD_SHELTER;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  }

  function onKeyUp(event) {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  }

  function onBlur() {
    up = false;
    down = false;
    left = false;
    right = false;
  }

  function onPointerMove(event) {
    const rect = target.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.seen = true;
  }

  function onPointerDown(event) {
    onPointerMove(event);
    actions |= ACTION_ATTACK;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  target.addEventListener('pointermove', onPointerMove);
  target.addEventListener('pointerdown', onPointerDown);

  return {
    /** Movement vector, each component -1, 0 or 1. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Return unconsumed one-shot presses to the queue. */
    putBack(bits) {
      actions |= bits;
    },
    mouse,
    /** Used by the staged screenshot scenes to steer without a keyboard. */
    inject(actionsBits, mx, my) {
      actions |= actionsBits;
      // Directly set held movement for the autopilot.
      up = my < 0;
      down = my > 0;
      left = mx < 0;
      right = mx > 0;
    },
  };
}
