export const $ = (id) => document.getElementById(id);
export const press = (button, on) => button.setAttribute('aria-pressed', on);

/** make('button', { className: 'x', textContent: 'y' }, child, ...) */
export function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), tag === 'button' ? { type: 'button', ...props } : props);
  node.append(...children);
  return node;
}

let timer = 0;
/** A short message, with an optional { label, run } button. */
export function toast(message, action) {
  const box = $('toast');
  const [text, button] = box.children;
  text.textContent = message;
  button.hidden = !action;
  if (action) {
    button.textContent = action.label;
    button.onclick = () => {
      box.classList.remove('show');
      action.run();
    };
  }
  box.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => box.classList.remove('show'), action ? 8000 : 3500);
}

/** A row of choices. values: [[value, label], ...]. Returns a function that marks one. */
export function segments(root, values, onPick) {
  for (const [value, label] of values) {
    const button = make('button', { textContent: label, onclick: () => onPick(value) });
    button.dataset.value = value;
    root.append(button);
  }
  return (current) => [...root.children].forEach((b, i) => press(b, values[i][0] === current));
}

for (const dialog of document.querySelectorAll('dialog')) {
  let pressed = null;
  dialog.addEventListener('pointerdown', (e) => { pressed = e.target; });
  dialog.addEventListener('click', (e) => {
    // Only a press that began on the backdrop closes it.
    if ((e.target === dialog && pressed === dialog) || e.target.closest('[data-close]')) dialog.close();
  });
}
