// Keyboard and pointer input. One-shot presses (cast, hook, pause, shop, spot) are queued as
// bit flags and taken once by the loop, so a press between two frames is never lost and never
// counted twice. Holding Space or the mouse reels during a fight; the pointer's logical
// position is the cast aim, so the game plays with mouse alone or keyboard alone.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOP = 4;
export const ACTION_SPOT1 = 8;
export const ACTION_SPOT2 = 16;
export const ACTION_SPOT3 = 32;
export const ACTION_MUTE = 64;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SHOP = new Set(['KeyB']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let actions = 0;
  let reelHeld = false;
  let spaceHeld = false;
  let mouseHeld = false;
  let aim = { x: 560, y: 380 };

  function toLogical(event) {
    const rect = target.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 800 / rect.height;
    const scale = Math.max(scaleX, scaleY);
    const offsetX = (rect.width - 1280 / scale) / 2;
    const offsetY = (rect.height - 800 / scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) * scale,
      y: (event.clientY - rect.top - offsetY) * scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      spaceHeld = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (SHOP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOP;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_SPOT1;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_SPOT2;
    } else if (event.code === 'Digit3') {
      if (!event.repeat) actions |= ACTION_SPOT3;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (CONFIRM.has(event.code)) spaceHeld = false;
  });
  window.addEventListener('blur', () => {
    spaceHeld = false;
    mouseHeld = false;
  });
  target.addEventListener('pointermove', (event) => {
    aim = toLogical(event);
  });
  target.addEventListener('pointerdown', (event) => {
    aim = toLogical(event);
    mouseHeld = true;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', () => {
    mouseHeld = false;
  });

  return {
    /** Where the pointer is, in logical playfield coordinates. */
    getAim() {
      return aim;
    },
    /** Whether the reel is held down (Space or mouse button). */
    reeling() {
      reelHeld = spaceHeld || mouseHeld;
      return reelHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
