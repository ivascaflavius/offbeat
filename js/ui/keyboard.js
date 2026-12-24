// Keyboard shortcuts for computers. Everything they do also has a button.
export const SHORTCUTS = [
  ['Space', 'Play or stop'], ['Ctrl Z', 'Undo'], ['Ctrl Shift Z', 'Redo'],
  ['Ctrl C, V, D', 'Copy, paste, duplicate'], ['Delete', 'Delete what is selected'],
  ['+ and −', 'Zoom'], ['1 to 5', 'Song, Notes, Sound, Curves, Mixer'],
];

/** What a key press means, or null. Pure, so it can be tested. */
export function actionFor({ key, ctrl, shift }) {
  if (ctrl) {
    return { z: shift ? 'redo' : 'undo', y: 'redo', c: 'copy', v: 'paste', d: 'duplicate' }[key.toLowerCase()] ?? null;
  }
  if (/^[1-5]$/.test(key)) return `tab-${key}`;
  return { ' ': 'play', Delete: 'delete', Backspace: 'delete', '+': 'zoom-in', '=': 'zoom-in', '-': 'zoom-out' }[key] ?? null;
}

export function setUpKeyboard({ isOpen, act }) {
  addEventListener('keydown', (e) => {
    if (!isOpen() || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.target.closest?.('input:not([type=range]), select, textarea')) return;
    const action = actionFor({ key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
    if (!action) return;
    // Space presses a focused button. Playing is what it's for here, except on the pads.
    if (action === 'play' && e.target.closest?.('#pads, #rhythm')) return;
    if (act(action) !== false) {
      e.preventDefault();
      if (action === 'play') document.activeElement?.blur?.();
    }
  });
}
