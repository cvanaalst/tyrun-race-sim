import { clear, el } from './dom.js';

const LAYOUTS = {
  time: ['1', '2', '3', '4', '5', '6', '7', '8', '9', ':', '0', '⌫'],
  clock: ['1', '2', '3', '4', '5', '6', '7', '8', '9', ':', '0', '⌫'],
  decimal: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'],
};

export function createKeypad(root, layout, onKey) {
  clear(root);
  const keys = LAYOUTS[layout] || LAYOUTS.time;
  for (const key of keys) {
    const isBack = key === '⌫';
    const button = el(
      'button',
      {
        class: 'key' + (isBack ? ' key-back' : ''),
        type: 'button',
        'aria-label': isBack ? 'Backspace' : key === ':' ? 'colon' : key === '.' ? 'decimal point' : key,
      },
      [key]
    );
    button.addEventListener('click', () => onKey(key));
    root.appendChild(button);
  }
}
